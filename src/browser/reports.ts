import type { Page } from "playwright";
import type { ReportConfig, StudentPoints, StudentInfractions } from "../types";
import { withRetry } from "../utils/retry";
import { captureError } from "../utils/screenshot";

type ReportType = "student-points" | "student-infractions";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const REPORT_LABELS: Record<ReportType, string> = {
  "student-points": "Student Points",
  "student-infractions": "Student Infractions",
};

async function selectReportType(page: Page, reportType: ReportType): Promise<void> {
  const label = REPORT_LABELS[reportType];
  console.log(`Selecting report type: ${label}...`);

  // Try clicking on a tab, dropdown option, or text that matches the report type
  const reportOption =
    page.getByRole("tab", { name: new RegExp(label, "i") }).or(
      page.getByRole("option", { name: new RegExp(label, "i") }).or(
        page.getByRole("button", { name: new RegExp(label, "i") }).or(
          page.getByText(new RegExp(`^${label}$`, "i"))
        )
      )
    );

  // If there's a dropdown/select for report type, click it first
  const reportDropdown = page.locator(
    'select:has(option:text-matches("Student Points", "i")), [role="combobox"]:near(:text("Report"))'
  );

  if (await reportDropdown.isVisible({ timeout: 2000 }).catch(() => false)) {
    await reportDropdown.first().click();
    await page.getByRole("option", { name: new RegExp(label, "i") }).click();
  } else {
    await reportOption.first().click();
  }

  await page.waitForTimeout(500);
}

async function setDateRange(
  page: Page,
  startDate: string,
  endDate: string
): Promise<void> {
  console.log(`Setting date range: ${startDate} to ${endDate}...`);

  // Look for date input fields - common patterns in date pickers
  const dateInputs = page.locator('input[type="date"], input[placeholder*="date" i], input[placeholder*="mm/dd" i], input[placeholder*="yyyy" i]');
  const dateInputCount = await dateInputs.count();

  if (dateInputCount >= 2) {
    // Two separate date inputs for start and end
    await dateInputs.nth(0).fill(startDate);
    await dateInputs.nth(1).fill(endDate);
  } else {
    // Try finding labeled inputs
    const startInput =
      page.getByLabel(/start|from|begin/i).or(
        page.locator('input[name*="start" i], input[name*="from" i]')
      );
    const endInput =
      page.getByLabel(/end|to|through/i).or(
        page.locator('input[name*="end" i], input[name*="to" i]')
      );

    if (await startInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await startInput.first().clear();
      await startInput.first().fill(startDate);
      await endInput.first().clear();
      await endInput.first().fill(endDate);
    } else {
      // Fallback: look for any visible date-related input
      const allInputs = page.locator("input").filter({ hasText: /date/i });
      console.warn("Could not find specific date inputs. Taking screenshot for debugging...");
      await captureError(page, "date-input-not-found");
      throw new Error("Could not locate date range inputs. Run with --headed to inspect the UI.");
    }
  }
}

async function setGradeFilter(page: Page, grade: string): Promise<void> {
  if (grade === "all") {
    console.log("Setting grade filter to: All Grades");
  } else {
    console.log(`Setting grade filter to: ${grade}`);
  }

  // Look for grade filter dropdown/select
  const gradeDropdown =
    page.getByLabel(/grade/i).or(
      page.locator('select:near(:text("Grade")), [role="combobox"]:near(:text("Grade"))')
    );

  if (await gradeDropdown.isVisible({ timeout: 3000 }).catch(() => false)) {
    await gradeDropdown.first().click();

    if (grade === "all") {
      const allOption = page.getByRole("option", { name: /all/i }).or(
        page.getByText(/all grades/i)
      );
      await allOption.first().click();
    } else {
      const escaped = escapeRegex(grade);
      const gradeOption = page.getByRole("option", { name: new RegExp(`^${escaped}$`) }).or(
        page.getByText(new RegExp(`^Grade\\s*${escaped}$`, "i")).or(
          page.getByText(new RegExp(`^${escaped}(st|nd|rd|th)?\\s*Grade$`, "i"))
        )
      );
      await gradeOption.first().click();
    }
  } else {
    console.warn("Grade filter not found, proceeding with default...");
  }
}

async function clickGenerateReport(page: Page): Promise<void> {
  console.log("Clicking Generate Report...");

  const generateButton =
    page.getByRole("button", { name: /generate/i }).or(
      page.locator('button:has-text("Generate"), input[type="submit"][value*="Generate" i]')
    );

  await generateButton.first().click();

  // Wait for report data to load
  // Strategy 1: Wait for a table to appear
  const tableOrGrid = page.locator("table, [role='grid'], [role='table']");

  try {
    await tableOrGrid.first().waitFor({ state: "visible", timeout: 30_000 });
    // Also wait for at least one data row
    await page.locator("table tbody tr, [role='row']").first().waitFor({
      state: "visible",
      timeout: 15_000,
    });
  } catch {
    // Strategy 2: Just wait for network idle
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);
  }

  console.log("Report generated.");
}

async function scrapeTable(page: Page): Promise<Record<string, string>[]> {
  console.log("Scraping report data...");

  // Extract headers
  const headers: string[] = await page.locator("table thead th, table thead td, [role='columnheader']").allTextContents();

  if (headers.length === 0) {
    // Try alternate header locations
    const firstRow = page.locator("table tr:first-child td, table tr:first-child th");
    const altHeaders = await firstRow.allTextContents();
    if (altHeaders.length > 0) {
      headers.push(...altHeaders);
    }
  }

  const cleanHeaders = headers.map((h) => h.trim());
  console.log(`Found columns: ${cleanHeaders.join(", ")}`);

  // Extract all data rows
  const rows: Record<string, string>[] = [];

  // Handle pagination - scrape all pages
  let hasMorePages = true;

  while (hasMorePages) {
    const tableRows = page.locator("table tbody tr, [role='row']:not([role='columnheader'])");
    const rowCount = await tableRows.count();

    for (let i = 0; i < rowCount; i++) {
      const cells = await tableRows.nth(i).locator("td, [role='cell'], [role='gridcell']").allTextContents();
      const row: Record<string, string> = {};

      for (let j = 0; j < Math.min(cells.length, cleanHeaders.length); j++) {
        row[cleanHeaders[j]!] = cells[j]!.trim();
      }

      if (Object.keys(row).length > 0) {
        rows.push(row);
      }
    }

    // Check for a "Next" page button
    const nextButton = page.getByRole("button", { name: /next/i }).or(
      page.locator('button:has-text("Next"), a:has-text("Next"), [aria-label="Next page"]')
    );

    if (
      await nextButton.isVisible({ timeout: 1000 }).catch(() => false) &&
      await nextButton.isEnabled()
    ) {
      await nextButton.click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1000);
    } else {
      hasMorePages = false;
    }
  }

  console.log(`Scraped ${rows.length} rows.`);
  return rows;
}

function mapPointsData(rawRows: Record<string, string>[]): StudentPoints[] {
  return rawRows.map((row) => {
    // Try to find columns by common naming patterns
    const studentId =
      row["Student Identifier"] ?? row["Student ID"] ?? row["ID"] ?? row["Identifier"] ?? "";
    const firstName =
      row["First Name"] ?? row["FirstName"] ?? row["First"] ?? "";
    const lastName =
      row["Last Name"] ?? row["LastName"] ?? row["Last"] ?? "";
    const homeroom =
      row["Homeroom"] ?? row["Home Room"] ?? row["HR"] ?? "";
    const house =
      row["House"] ?? "";
    const grade =
      row["Grade"] ?? row["Grade Level"] ?? "";
    const totalPoints =
      parseFloat(row["Total Points"] ?? row["Points"] ?? row["Total"] ?? "0") || 0;

    return { studentId, firstName, lastName, homeroom, house, grade, totalPoints };
  });
}

function mapInfractionsData(rawRows: Record<string, string>[]): StudentInfractions[] {
  return rawRows.map((row) => {
    const studentId =
      row["Student Identifier"] ?? row["Student ID"] ?? row["ID"] ?? row["Identifier"] ?? "";
    const firstName =
      row["First Name"] ?? row["FirstName"] ?? row["First"] ?? "";
    const lastName =
      row["Last Name"] ?? row["LastName"] ?? row["Last"] ?? "";
    const totalInfractions =
      parseFloat(row["Total Infractions"] ?? row["Infractions"] ?? row["Total"] ?? "0") || 0;

    return { studentId, firstName, lastName, totalInfractions };
  });
}

export async function generateAndScrapeReport(
  page: Page,
  reportType: ReportType,
  config: ReportConfig
): Promise<{ pointsData?: StudentPoints[]; infractionsData?: StudentInfractions[] }> {
  return await withRetry(
    async () => {
      await selectReportType(page, reportType);
      await setDateRange(page, config.startDate, config.endDate);
      await setGradeFilter(page, config.grade);
      await clickGenerateReport(page);

      const rawRows = await scrapeTable(page);

      if (reportType === "student-points") {
        return { pointsData: mapPointsData(rawRows) };
      } else {
        return { infractionsData: mapInfractionsData(rawRows) };
      }
    },
    { maxAttempts: 2, delayMs: 3000, label: `generate-${reportType}` }
  );
}

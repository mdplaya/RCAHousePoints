import type { Page } from "playwright";
import type { ReportConfig, StudentPoints, StudentInfractions } from "../types";
import { toISO } from "../config";
import { withRetry } from "../utils/retry";
import { captureError } from "../utils/screenshot";

type ReportType = "student-points" | "student-infractions";

const REPORT_HREFS: Record<ReportType, string> = {
  "student-points": "/admin/reports/student-points",
  "student-infractions": "/admin/reports/student-infractions",
};

// ===== Date Picker Helpers =====

function parseMonthYear(text: string): { month: number; year: number } | null {
  const months: Record<string, number> = {
    january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
    july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  };
  const match = text.trim().match(/^(\w+)\s+(\d{4})$/);
  if (!match) return null;
  const monthName = match[1]!.toLowerCase();
  const year = parseInt(match[2]!);
  if (months[monthName] === undefined) return null;
  return { month: months[monthName]!, year };
}

function monthDiff(
  from: { month: number; year: number },
  to: { month: number; year: number }
): number {
  return (to.year - from.year) * 12 + (to.month - from.month);
}

function formatDateForDisplay(dateStr: string): string {
  const date = new Date(toISO(dateStr) + "T00:00:00");
  const months = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  const day = date.getDate();
  const suffix = day === 1 || day === 21 || day === 31 ? "st"
    : day === 2 || day === 22 ? "nd"
    : day === 3 || day === 23 ? "rd" : "th";
  return `${months[date.getMonth()]} ${day}${suffix}, ${date.getFullYear()}`;
}

async function setDateInCalendar(
  page: Page,
  dateStr: string,
  label: "Start Date" | "End Date"
): Promise<void> {
  const isoDate = toISO(dateStr);
  const targetDate = new Date(isoDate + "T00:00:00");
  const targetMonth = targetDate.getMonth();
  const targetYear = targetDate.getFullYear();
  const targetDay = targetDate.getDate();
  const expectedDisplay = formatDateForDisplay(dateStr);

  console.log(`  Setting ${label} to ${dateStr} (${expectedDisplay})...`);

  // Find the date button inside the labeled container
  const container = page.locator(`div:has(> div > label:text("${label}"))`).first();
  const dateButton = container.locator("button").filter({ hasText: /\d{1,2}(st|nd|rd|th),\s*\d{4}/ });

  // Check if the date already matches - if so, skip
  const currentText = await dateButton.textContent().catch(() => "");
  if (currentText?.trim() === expectedDisplay) {
    console.log(`  ${label} already set correctly, skipping.`);
    return;
  }

  await dateButton.click();
  await page.waitForTimeout(800);

  // Wait for the calendar dialog to appear
  const calendar = page.locator('[role="dialog"]').filter({ hasText: /Su\s*Mo\s*Tu/ });
  await calendar.waitFor({ state: "visible", timeout: 5000 });

  // Read current month/year from the calendar header
  const headerEl = calendar.locator("div").filter({ hasText: /^\w+ \d{4}$/ }).first();
  const headerText = await headerEl.textContent();
  const current = headerText ? parseMonthYear(headerText.trim()) : null;

  if (!current) {
    throw new Error(`Could not parse calendar month from: "${headerText}"`);
  }

  // Navigate to the target month with verification
  const diff = monthDiff(current, { month: targetMonth, year: targetYear });
  const months = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  const targetMonthName = months[targetMonth]!;
  const targetHeader = `${targetMonthName} ${targetYear}`;

  if (diff !== 0) {
    const isBackward = diff < 0;
    const steps = Math.abs(diff);

    for (let i = 0; i < steps; i++) {
      if (isBackward) {
        await calendar.locator("button").first().click();
      } else {
        const navButtons = calendar.locator("button").filter({ hasNot: page.locator('[name="day"]') });
        await navButtons.last().click();
      }
      await page.waitForTimeout(500);
    }

    // Verify we landed on the correct month
    const verifyHeader = await headerEl.textContent();
    if (verifyHeader?.trim() !== targetHeader) {
      console.warn(`  Calendar shows "${verifyHeader}" but expected "${targetHeader}", adjusting...`);
      const verifiedCurrent = verifyHeader ? parseMonthYear(verifyHeader.trim()) : null;
      if (verifiedCurrent) {
        const extraDiff = monthDiff(verifiedCurrent, { month: targetMonth, year: targetYear });
        for (let i = 0; i < Math.abs(extraDiff); i++) {
          if (extraDiff < 0) {
            await calendar.locator("button").first().click();
          } else {
            const navButtons = calendar.locator("button").filter({ hasNot: page.locator('[name="day"]') });
            await navButtons.last().click();
          }
          await page.waitForTimeout(500);
        }
      }
    }
  }

  // Click the target day
  const dayButtons = calendar.locator('button[name="day"]');
  const dayCount = await dayButtons.count();
  const targetDayStr = String(targetDay);

  // Find all matching day numbers and pick the correct one for the current month
  const matchingIndices: number[] = [];
  for (let i = 0; i < dayCount; i++) {
    const text = await dayButtons.nth(i).textContent();
    if (text?.trim() === targetDayStr) {
      matchingIndices.push(i);
    }
  }

  if (matchingIndices.length === 1) {
    await dayButtons.nth(matchingIndices[0]!).click();
  } else if (matchingIndices.length > 1) {
    // Days 1-12 could appear as trailing days from the previous month
    // Days 20+ could appear as leading days for the next month
    // For ambiguous days, prefer the one deeper into the grid (current month)
    if (targetDay <= 12) {
      await dayButtons.nth(matchingIndices[matchingIndices.length - 1]!).click();
    } else {
      await dayButtons.nth(matchingIndices[0]!).click();
    }
  }

  // Wait for the calendar to close
  await page.waitForTimeout(800);

  // If calendar still open, press Escape
  const isStillOpen = await calendar.isVisible().catch(() => false);
  if (isStillOpen) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }

  console.log(`  ${label} set to ${dateStr}`);
}

// ===== Report Form Helpers =====

async function selectReportType(page: Page, reportType: ReportType): Promise<void> {
  const href = REPORT_HREFS[reportType];
  console.log(`Selecting report: ${reportType} (${href})...`);

  const reportCard = page.locator(`a[href="${href}"]`);
  await reportCard.waitFor({ state: "visible", timeout: 10000 });
  await reportCard.click();
  await page.waitForTimeout(3000);

  console.log(`  Report form loaded at: ${page.url()}`);
}

async function setDateRange(
  page: Page,
  startDate: string,
  endDate: string
): Promise<void> {
  console.log(`Setting date range: ${startDate} to ${endDate}...`);

  // Select "Date range" from the native <select>
  const dateSelect = page.locator("select:visible").first();
  await dateSelect.selectOption("dateRange");
  await page.waitForTimeout(2000);

  // Set the start and end dates using the calendar pickers
  await setDateInCalendar(page, startDate, "Start Date");
  await page.waitForTimeout(500);
  await setDateInCalendar(page, endDate, "End Date");
}

async function setGradeFilter(page: Page, grade: string): Promise<void> {
  if (grade === "all") {
    console.log("Grade filter: All Grades (default)");
    return;
  }

  console.log(`Setting grade filter to: ${grade}...`);

  // Click the grade combobox button
  const gradeCombobox = page.locator('button[role="combobox"]').filter({ hasText: /grades/i });
  await gradeCombobox.click();
  await page.waitForTimeout(1000);

  // Wait for the grade options dialog
  const dialog = page.locator('[role="dialog"]:visible').last();
  await dialog.waitFor({ state: "visible", timeout: 5000 });

  // Click the matching grade option
  const gradeOption = dialog.getByText(new RegExp(grade, "i")).first();
  await gradeOption.click();
  await page.waitForTimeout(500);

  console.log(`  Grade set to: ${grade}`);
}

async function clickGenerateReport(page: Page): Promise<void> {
  console.log("Clicking Generate Report...");

  const generateBtn = page.getByRole("button", { name: /generate report/i });
  await generateBtn.click();

  // Wait for the report to load - look for "Run new query" button which appears after generation
  // or for table rows with actual data
  try {
    await page.getByText(/run new query/i).waitFor({ state: "visible", timeout: 60000 });
  } catch {
    // Fallback: wait for table with data rows
    await page.locator("table tbody tr").first().waitFor({ state: "visible", timeout: 60000 });
  }

  await page.waitForTimeout(2000);
  console.log("  Report generated.");
}

// ===== Table Scraping =====

async function scrapeAllPages(page: Page): Promise<Record<string, string>[]> {
  console.log("Scraping report data...");

  // Get column headers - filter out empty/checkbox columns like "View"
  const headers = await page.locator("table thead th").allTextContents();
  const cleanHeaders = headers.map((h) => h.trim()).filter((h) => h.length > 0 && h !== "View");
  console.log(`  Columns: ${cleanHeaders.join(", ")}`);

  const allRows: Record<string, string>[] = [];

  // Get total pages from "Page X of Y"
  const pageInfoText = await page.locator("body").innerText();
  const pageMatch = pageInfoText.match(/Page\s+(\d+)\s+of\s+(\d+)/);
  const totalPages = pageMatch ? parseInt(pageMatch[2]!) : 1;
  console.log(`  Total pages: ${totalPages}`);

  for (let currentPage = 1; currentPage <= totalPages; currentPage++) {
    if (currentPage > 1) {
      // Click "Go to next page" button
      const nextBtn = page.locator('button[aria-label="Go to next page"], button:has-text("Go to next page")').first();
      if (await nextBtn.isEnabled()) {
        await nextBtn.click();
        await page.waitForTimeout(2000);
      } else {
        break;
      }
    }

    // Scrape current page rows
    const rows = page.locator("table tbody tr");
    const rowCount = await rows.count();

    for (let i = 0; i < rowCount; i++) {
      const allCells = await rows.nth(i).locator("td").allTextContents();
      // Skip the first cell if it's a checkbox/view column (empty or checkbox)
      const cells = allCells.length > cleanHeaders.length
        ? allCells.slice(allCells.length - cleanHeaders.length)
        : allCells;
      const row: Record<string, string> = {};

      for (let j = 0; j < Math.min(cells.length, cleanHeaders.length); j++) {
        row[cleanHeaders[j]!] = cells[j]!.trim();
      }

      if (Object.keys(row).length > 0) {
        allRows.push(row);
      }
    }

    if (currentPage % 10 === 0) {
      console.log(`  Scraped page ${currentPage}/${totalPages}...`);
    }
  }

  console.log(`  Total rows scraped: ${allRows.length}`);
  return allRows;
}

// ===== Data Mapping =====

function mapPointsData(rawRows: Record<string, string>[]): StudentPoints[] {
  return rawRows.map((row) => ({
    studentId: row["Student Identifier"] ?? row["Student ID"] ?? "",
    firstName: row["First Name"] ?? "",
    lastName: row["Last Name"] ?? "",
    homeroom: row["Homeroom"] ?? "",
    house: row["House"] ?? "",
    grade: row["Grade"] ?? "",
    totalPoints: parseFloat(row["Total Points"] ?? "0") || 0,
  }));
}

function mapInfractionsData(rawRows: Record<string, string>[]): StudentInfractions[] {
  return rawRows.map((row) => {
    const studentId =
      row["Student Identifier"] ?? row["Identifier"] ?? row["Student ID"] ?? row["ID"] ?? "";

    // Handle "Student Name" (single column) vs separate "First Name"/"Last Name"
    let firstName = row["First Name"] ?? "";
    let lastName = row["Last Name"] ?? "";
    if (!firstName && !lastName && row["Student Name"]) {
      const parts = row["Student Name"].trim().split(/\s+/);
      firstName = parts[0] ?? "";
      lastName = parts.slice(1).join(" ");
    }

    const totalInfractions =
      parseFloat(row["Total Infractions"] ?? row["Infractions"] ?? "0") || 0;

    return { studentId, firstName, lastName, totalInfractions };
  });
}

// ===== Main Export =====

export async function generateAndScrapeReport(
  page: Page,
  reportType: ReportType,
  config: ReportConfig
): Promise<{ pointsData?: StudentPoints[]; infractionsData?: StudentInfractions[] }> {
  return await withRetry(
    async () => {
      try {
        await selectReportType(page, reportType);
        await setDateRange(page, config.startDate, config.endDate);
        await setGradeFilter(page, config.grade);
        await clickGenerateReport(page);

        const rawRows = await scrapeAllPages(page);

        if (reportType === "student-points") {
          return { pointsData: mapPointsData(rawRows) };
        } else {
          return { infractionsData: mapInfractionsData(rawRows) };
        }
      } catch (error) {
        await captureError(page, reportType);
        throw error;
      }
    },
    { maxAttempts: 2, delayMs: 3000, label: `generate-${reportType}` }
  );
}

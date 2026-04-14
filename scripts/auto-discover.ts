/**
 * Discovery - Phase 4: Date picker + CSV download exploration
 */

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

async function discover(): Promise<void> {
  const username = process.env["RCA_USERNAME"];
  const password = process.env["RCA_PASSWORD"];
  const baseUrl = process.env["RCA_BASE_URL"] ?? "https://app.rcahousepoints.com";

  if (!username || !password) {
    console.error("Error: Set RCA_USERNAME and RCA_PASSWORD in .env");
    process.exit(1);
  }

  await mkdir("output/discovery", { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  try {
    // Login
    console.log("Logging in...");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.locator('a[href="/auth/staff"]').click();
    await page.locator('input[name="email"]:visible').waitFor({ state: "visible", timeout: 30000 });
    await page.locator('input[name="email"]:visible').fill(username);
    await page.locator('input[type="password"]:visible').fill(password);
    await page.locator('button[type="submit"]:visible').click();
    await page.waitForURL((url) => !url.pathname.includes("/auth") && !url.pathname.includes("/login"), { timeout: 15000 });
    console.log("  Logged in!");

    // Navigate to Reports > Student Points
    console.log("Navigating to Reports...");
    const reportsLink = page.locator('a[href="/admin/reports"]');
    await reportsLink.waitFor({ state: "visible", timeout: 15000 });
    await reportsLink.click();
    await page.getByText(/data reports/i).waitFor({ state: "visible", timeout: 15000 });

    console.log("Clicking Student Points report...");
    await page.locator('a[href="/admin/reports/student-points"]').click();
    await page.waitForTimeout(3000);

    // ===== DATE PICKER EXPLORATION =====
    console.log("\n=== Date Picker Exploration ===");

    // Select "Date range" from the select
    await page.locator("select:visible").first().selectOption("dateRange");
    await page.waitForTimeout(2000);
    await page.screenshot({ path: "output/discovery/10-date-range-form.png", fullPage: true });

    // Find the date picker elements
    console.log("Looking for date picker elements...");

    // Check all buttons on page
    const allButtons = await page.locator("button:visible").evaluateAll((els) =>
      els.map((el) => ({
        text: el.textContent?.trim().slice(0, 80),
        ariaLabel: el.getAttribute("aria-label"),
        classes: el.className?.slice(0, 100),
        role: el.getAttribute("role"),
      }))
    );
    console.log(`Visible buttons: ${JSON.stringify(allButtons, null, 2)}`);

    // Look for date-related elements
    const dateElements = await page.evaluate(() => {
      const results: any[] = [];
      document.querySelectorAll("*").forEach((el) => {
        const text = el.textContent?.trim() || "";
        const ariaLabel = el.getAttribute("aria-label") || "";
        const classes = el.className?.toString() || "";
        const htmlEl = el as HTMLElement;
        if (
          (text.match(/start date|end date|april|date/i) && htmlEl.offsetParent !== null) ||
          classes.includes("calendar") ||
          classes.includes("date") ||
          ariaLabel.includes("date")
        ) {
          if (el.children.length < 5) {
            results.push({
              tag: el.tagName,
              text: text.slice(0, 100),
              ariaLabel,
              classes: classes.slice(0, 100),
              role: el.getAttribute("role"),
              visible: htmlEl.offsetParent !== null,
            });
          }
        }
      });
      return results.slice(0, 30);
    });
    console.log(`\nDate-related elements: ${JSON.stringify(dateElements, null, 2)}`);

    // Try clicking on "Start Date" or "April 13th"
    console.log("\nTrying to click Start Date...");
    const startDateBtn = page.getByText(/start date/i).first();
    if (await startDateBtn.isVisible().catch(() => false)) {
      // Click on the date value near "Start Date"
      const startDateArea = page.locator(':text("Start Date") ~ *').first();
      const startDateText = page.getByText(/april 13/i).first();

      if (await startDateText.isVisible().catch(() => false)) {
        console.log("  Clicking on date text...");
        await startDateText.click();
        await page.waitForTimeout(2000);
        await page.screenshot({ path: "output/discovery/11-date-picker-open.png", fullPage: true });

        // Check what appeared
        const calendarEl = await page.locator('[role="dialog"]:visible, [class*="calendar"]:visible, [class*="popover"]:visible, [data-state="open"]').evaluateAll((els) =>
          els.map((el) => ({
            tag: el.tagName,
            role: el.getAttribute("role"),
            text: el.textContent?.trim().slice(0, 300),
            classes: el.className?.slice(0, 100),
          }))
        );
        console.log(`\nCalendar/popover elements: ${JSON.stringify(calendarEl, null, 2)}`);

        // Look for calendar day buttons
        const dayButtons = await page.locator('[role="gridcell"] button, [class*="calendar"] button, [role="grid"] button').evaluateAll((els) =>
          els.slice(0, 10).map((el) => ({
            text: el.textContent?.trim(),
            ariaLabel: el.getAttribute("aria-label"),
            name: el.getAttribute("name"),
            disabled: (el as HTMLButtonElement).disabled,
          }))
        );
        console.log(`\nCalendar day buttons (first 10): ${JSON.stringify(dayButtons, null, 2)}`);

        // Check for month/year navigation
        const navBtns = await page.locator('[class*="calendar"] [aria-label*="month" i], [class*="calendar"] [aria-label*="year" i], [class*="calendar"] [aria-label*="prev" i], [class*="calendar"] [aria-label*="next" i]').allTextContents();
        console.log(`Calendar navigation buttons: ${JSON.stringify(navBtns)}`);

        // Look for any input fields that might have appeared
        const newInputs = await page.locator("input:visible").evaluateAll((els) =>
          els.map((el) => ({
            type: el.getAttribute("type"),
            name: el.getAttribute("name"),
            value: (el as HTMLInputElement).value,
            placeholder: el.getAttribute("placeholder"),
          }))
        );
        console.log(`\nInputs visible: ${JSON.stringify(newInputs, null, 2)}`);
      }
    }

    // Close any open popover
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1000);

    // ===== CSV DOWNLOAD EXPLORATION =====
    console.log("\n=== CSV Download Exploration ===");

    // Reset to current school year and generate report
    await page.locator("select:visible").first().selectOption("thisYear");
    await page.waitForTimeout(1000);

    // Click Generate Report
    await page.getByText(/generate report/i).first().click();
    console.log("Generating report...");
    await page.locator("table").first().waitFor({ state: "visible", timeout: 30000 });
    await page.waitForTimeout(3000);

    // Set up download listener
    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });

    // Click Download CSV
    console.log("Clicking Download CSV...");
    const csvBtn = page.getByText(/download csv/i).first();
    if (await csvBtn.isVisible().catch(() => false)) {
      await csvBtn.click();

      try {
        const download = await downloadPromise;
        const filePath = "output/discovery/student-points.csv";
        await download.saveAs(filePath);
        console.log(`  CSV downloaded to: ${filePath}`);

        // Read the CSV to see its structure
        const csvContent = await Bun.file(filePath).text();
        const lines = csvContent.split("\n");
        console.log(`  CSV header: ${lines[0]}`);
        console.log(`  CSV row count: ${lines.length - 1}`);
        console.log(`  First 3 data rows:`);
        for (let i = 1; i <= Math.min(3, lines.length - 1); i++) {
          console.log(`    ${lines[i]}`);
        }
      } catch (e) {
        console.log(`  Download failed or timed out: ${e}`);
        // Check if it might be an API download instead
        console.log("  Checking for XHR download...");
      }
    } else {
      console.log("  Download CSV button not found");
    }

    // ===== Now explore Student Infractions =====
    console.log("\n=== Exploring Student Infractions ===");

    // Navigate back to reports
    await page.locator('a[href="/admin/reports"]').click();
    await page.getByText(/data reports/i).waitFor({ state: "visible", timeout: 15000 });

    // Click Student Infractions
    await page.locator('a[href="/admin/reports/student-infractions"]').click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: "output/discovery/12-student-infractions.png", fullPage: true });

    const siText = await page.locator("body").innerText();
    console.log(`Student Infractions page text:\n${siText.slice(0, 3000)}`);

    // Generate the report with current school year
    console.log("\nGenerating Student Infractions report...");
    await page.getByText(/generate report/i).first().click();
    try {
      await page.locator("table").first().waitFor({ state: "visible", timeout: 30000 });
      await page.waitForTimeout(3000);
      await page.screenshot({ path: "output/discovery/13-infractions-table.png", fullPage: true });

      // Get table headers
      const infHeaders = await page.locator("table thead th").allTextContents();
      console.log(`\nInfractions table headers: ${JSON.stringify(infHeaders)}`);

      // Get first few rows
      const infRows = await page.locator("table tbody tr").evaluateAll((rows) =>
        rows.slice(0, 3).map((row) =>
          Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent?.trim())
        )
      );
      console.log(`First 3 infraction rows: ${JSON.stringify(infRows, null, 2)}`);

      const infPageText = await page.locator("body").innerText();
      // Find pagination info
      const pageMatch = infPageText.match(/Page \d+ of \d+/);
      console.log(`Pagination: ${pageMatch ? pageMatch[0] : "not found"}`);

      // Try downloading CSV
      const infDownloadPromise = page.waitForEvent("download", { timeout: 15000 });
      const infCsvBtn = page.getByText(/download csv/i).first();
      if (await infCsvBtn.isVisible().catch(() => false)) {
        await infCsvBtn.click();
        try {
          const download = await infDownloadPromise;
          const filePath = "output/discovery/student-infractions.csv";
          await download.saveAs(filePath);
          const csvContent = await Bun.file(filePath).text();
          const lines = csvContent.split("\n");
          console.log(`\nInfractions CSV header: ${lines[0]}`);
          console.log(`Infractions CSV row count: ${lines.length - 1}`);
          console.log(`First 3 rows:`);
          for (let i = 1; i <= Math.min(3, lines.length - 1); i++) {
            console.log(`  ${lines[i]}`);
          }
        } catch {
          console.log("  Infractions CSV download failed");
        }
      }
    } catch {
      console.log("  No infractions table found - might be empty");
      const noDataText = await page.locator("body").innerText();
      console.log(`  Page text: ${noDataText.slice(0, 1000)}`);
    }

    console.log("\n=== Discovery complete ===");

  } catch (error) {
    console.error("Discovery error:", error);
    await page.screenshot({ path: "output/discovery/error.png", fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
  }
}

discover();

import { loadConfig } from "./config";
import { launchBrowser } from "./browser/launch";
import { login, ensureLoggedIn } from "./browser/login";
import { navigateToReports } from "./browser/navigate";
import { generateAndScrapeReport } from "./browser/reports";
import { mergeReports } from "./data/merge";
import { generateExcel } from "./output/excel";
import { captureError } from "./utils/screenshot";
import type { Browser } from "playwright";

async function main(): Promise<void> {
  console.log("=== RCA House Points Report Generator ===\n");

  const config = await loadConfig();

  console.log(`Date range: ${config.startDate} to ${config.endDate}`);
  console.log(`Grade filter: ${config.grade}`);
  console.log(`Output: ${config.outputPath}`);
  console.log(`Mode: ${config.headed ? "headed (visible browser)" : "headless"}\n`);

  let browser: Browser | null = null;

  try {
    // Launch browser
    const result = await launchBrowser(config.headed);
    browser = result.browser;
    const page = await result.context.newPage();

    // Login
    await login(page, config.baseUrl, config.username, config.password);

    // Navigate to Reports
    await navigateToReports(page);

    // Generate and scrape Student Points report
    console.log("\n--- Student Points Report ---");
    await ensureLoggedIn(page, config.baseUrl, config.username, config.password);
    const pointsResult = await generateAndScrapeReport(page, "student-points", config);

    if (!pointsResult.pointsData || pointsResult.pointsData.length === 0) {
      console.error("Error: No student points data was scraped.");
      await captureError(page, "no-points-data");
      process.exit(1);
    }

    console.log(`Found ${pointsResult.pointsData.length} students in points report.`);

    // Navigate back to reports list for the second report
    // Use the "Back" button if available, otherwise navigate via sidebar
    const backBtn = page.getByText(/back/i).first();
    if (await backBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await backBtn.click();
      await page.waitForTimeout(2000);
    }
    await navigateToReports(page);

    // Generate and scrape Student Infractions report
    console.log("\n--- Student Infractions Report ---");
    await ensureLoggedIn(page, config.baseUrl, config.username, config.password);
    const infractionsResult = await generateAndScrapeReport(
      page,
      "student-infractions",
      config
    );

    if (!infractionsResult.infractionsData) {
      console.warn("Warning: No infractions data found. Proceeding with 0 infractions for all students.");
    }

    const infractionsData = infractionsResult.infractionsData ?? [];
    console.log(`Found ${infractionsData.length} students in infractions report.`);

    // Close browser before processing data
    await browser.close();
    browser = null;

    // Merge data and generate Excel
    console.log("\n--- Generating Report ---");
    const merged = mergeReports(pointsResult.pointsData, infractionsData, config);
    console.log(`Merged ${merged.length} student records.`);

    const outputFile = await generateExcel(merged, config.outputPath);

    console.log(`\nDone! Report saved to: ${outputFile}`);
  } catch (error) {
    console.error("\nFatal error:", error);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

main();

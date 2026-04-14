/**
 * Discovery Script
 *
 * Launches Playwright in headed mode with the Inspector open.
 * Use this to manually explore the RCA House Points app DOM and
 * identify the correct selectors for login, navigation, and reports.
 *
 * Usage: bun run scripts/discover.ts
 *
 * Requires RCA_USERNAME and RCA_PASSWORD in .env
 */

import { chromium } from "playwright";

async function discover(): Promise<void> {
  const username = process.env["RCA_USERNAME"];
  const password = process.env["RCA_PASSWORD"];
  const baseUrl = process.env["RCA_BASE_URL"] ?? "https://app.rcahousepoints.com";

  if (!username || !password) {
    console.error("Error: Set RCA_USERNAME and RCA_PASSWORD in .env");
    process.exit(1);
  }

  console.log("Launching browser in headed mode for DOM inspection...");
  console.log("The Playwright Inspector will open. Use it to explore selectors.\n");
  console.log("Tips:");
  console.log("  - Use the Inspector's 'Pick locator' tool to find element selectors");
  console.log("  - Check the Console tab for any useful output");
  console.log("  - Navigate to Reports and generate both report types");
  console.log("  - Note the exact column headers in each report table\n");

  const browser = await chromium.launch({
    headless: false,
    slowMo: 100,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  const page = await context.newPage();

  await page.goto(baseUrl, { waitUntil: "networkidle" });

  console.log("Page loaded. Opening Playwright Inspector...");
  console.log("Close the browser window when done.\n");

  // Open the Playwright Inspector for interactive exploration
  await page.pause();

  await browser.close();
  console.log("Browser closed. Discovery complete.");
}

discover();

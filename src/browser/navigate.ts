import type { Page } from "playwright";

export async function navigateToReports(page: Page): Promise<void> {
  console.log("Navigating to Reports...");

  const reportsLink = page.locator('a[href="/admin/reports"]');
  await reportsLink.waitFor({ state: "visible", timeout: 15000 });
  await reportsLink.click();

  // Wait for the "Data Reports" tab to confirm the reports page loaded
  await page.getByText(/data reports/i).waitFor({ state: "visible", timeout: 15000 });

  console.log("Reports page loaded.");
}

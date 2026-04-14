import type { Page } from "playwright";

export async function navigateToReports(page: Page): Promise<void> {
  console.log("Navigating to Reports...");

  // Try to find "Reports" in the left sidebar navigation
  const reportsLink =
    page.getByRole("link", { name: /reports/i }).or(
      page.getByRole("menuitem", { name: /reports/i }).or(
        page.locator('a:has-text("Reports"), [role="menuitem"]:has-text("Reports")')
      )
    );

  await reportsLink.first().click();

  // Wait for reports page to load
  await page.waitForLoadState("networkidle");

  console.log("Reports page loaded.");
}

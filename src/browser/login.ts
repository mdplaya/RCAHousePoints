import type { Page } from "playwright";
import { withRetry } from "../utils/retry";
import { captureError } from "../utils/screenshot";

export async function login(
  page: Page,
  baseUrl: string,
  username: string,
  password: string
): Promise<void> {
  await withRetry(
    async () => {
      console.log("Navigating to login page...");
      await page.goto(baseUrl, { waitUntil: "networkidle" });

      // Wait for the page to fully hydrate - look for common login form elements
      // These selectors will be refined after running the discovery script
      await page.waitForLoadState("networkidle");

      // Try to find and select the "Staff" role if a role switcher exists
      const staffButton = page.getByRole("button", { name: /staff/i });
      const staffTab = page.getByRole("tab", { name: /staff/i });
      const staffText = page.getByText(/staff/i).first();

      if (await staffTab.isVisible({ timeout: 3000 }).catch(() => false)) {
        console.log("Selecting Staff role via tab...");
        await staffTab.click();
      } else if (await staffButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        console.log("Selecting Staff role via button...");
        await staffButton.click();
      } else if (await staffText.isVisible({ timeout: 2000 }).catch(() => false)) {
        console.log("Selecting Staff role via text...");
        await staffText.click();
      }

      // Fill in credentials - try common input selectors
      const usernameInput =
        page.getByRole("textbox", { name: /email|username/i }).or(
          page.locator('input[type="email"], input[name="email"], input[name="username"], input[placeholder*="email" i], input[placeholder*="username" i]')
        );

      const passwordInput =
        page.getByRole("textbox", { name: /password/i }).or(
          page.locator('input[type="password"]')
        );

      console.log("Filling credentials...");
      await usernameInput.first().fill(username);
      await passwordInput.first().fill(password);

      // Click the login/submit button
      const submitButton =
        page.getByRole("button", { name: /log\s*in|sign\s*in|submit/i }).or(
          page.locator('button[type="submit"]')
        );

      await submitButton.first().click();

      // Wait for navigation away from login page
      await page.waitForURL((url) => !url.pathname.includes("login"), {
        timeout: 15_000,
      });

      console.log("Login successful!");
    },
    { maxAttempts: 3, delayMs: 3000, label: "login" }
  );
}

export async function ensureLoggedIn(
  page: Page,
  baseUrl: string,
  username: string,
  password: string
): Promise<void> {
  const url = page.url();
  if (url.includes("login") || url === "about:blank") {
    console.warn("Session expired, re-logging in...");
    await login(page, baseUrl, username, password);
  }
}

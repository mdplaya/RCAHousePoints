import type { Page } from "playwright";
import { withRetry } from "../utils/retry";

export async function login(
  page: Page,
  baseUrl: string,
  username: string,
  password: string
): Promise<void> {
  await withRetry(
    async () => {
      // Step 1: Navigate to landing page
      console.log("Navigating to landing page...");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(3000);

      // Step 2: Click the Staff auth link
      console.log("Clicking Staff login link...");
      const staffLink = page.locator('a[href="/auth/staff"]');
      await staffLink.waitFor({ state: "visible", timeout: 15000 });
      await staffLink.click();

      // Step 3: Wait for login form to render
      console.log("Waiting for login form...");
      const emailInput = page.locator('input[name="email"]:visible');
      await emailInput.waitFor({ state: "visible", timeout: 30000 });

      // Step 4: Fill credentials
      console.log("Filling credentials...");
      await emailInput.fill(username);
      await page.locator('input[type="password"]:visible').fill(password);

      // Step 5: Click the "Log In" submit button
      console.log("Clicking Log In...");
      await page.locator('button[type="submit"]:visible').click();

      // Step 6: Wait for navigation to admin dashboard
      await page.waitForURL(
        (url) => url.pathname.startsWith("/admin"),
        { timeout: 15000 }
      );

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
  if (!url.includes("/admin")) {
    console.warn("Session expired, re-logging in...");
    await login(page, baseUrl, username, password);
  }
}

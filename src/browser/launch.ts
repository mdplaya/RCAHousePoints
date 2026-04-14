import { chromium, type Browser, type BrowserContext } from "playwright";

export async function launchBrowser(
  headed: boolean
): Promise<{ browser: Browser; context: BrowserContext }> {
  const browser = await chromium.launch({
    headless: !headed,
    slowMo: headed ? 100 : 0,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  context.setDefaultTimeout(30_000);

  return { browser, context };
}

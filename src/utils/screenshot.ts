import type { Page } from "playwright";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export async function captureError(
  page: Page,
  label: string
): Promise<void> {
  const timestamp = Date.now();
  const screenshotPath = `output/error-${label}-${timestamp}.png`;
  const htmlPath = `output/error-${label}-${timestamp}.html`;

  try {
    await mkdir(dirname(screenshotPath), { recursive: true });

    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.error(`Screenshot saved: ${screenshotPath}`);

    const html = await page.content();
    await Bun.write(htmlPath, html);
    console.error(`HTML saved: ${htmlPath}`);
  } catch (captureErr) {
    console.error("Failed to capture error state:", captureErr);
  }
}

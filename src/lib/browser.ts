import { chromium as pw } from "playwright-core";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function launch() {
  // Serverless Linux (Vercel): use the bundled Chromium build.
  if (process.platform === "linux") {
    const { default: sparticuz } = await import("@sparticuz/chromium");
    return pw.launch({ args: sparticuz.args, executablePath: await sparticuz.executablePath() });
  }
  // Local dev: CHROME_PATH, or the one from `npx playwright-core install chromium`.
  return pw.launch({ executablePath: process.env.CHROME_PATH || undefined });
}

export type Rendered = { status: number; html: string };

/** Loads the page in a real headless browser and returns the rendered HTML. */
export async function fetchRendered(url: string): Promise<Rendered> {
  const browser = await launch();
  try {
    const ctx = await browser.newContext({
      userAgent: UA,
      locale: "en-IN",
      viewport: { width: 1366, height: 900 },
    });
    const page = await ctx.newPage();
    // Skip heavy assets; we only need the DOM and scripts.
    await page.route("**/*", (route) => {
      const t = route.request().resourceType();
      return t === "image" || t === "media" || t === "font" ? route.abort() : route.continue();
    });
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    // Give client-side rendering a chance to put a price on the page.
    await page
      .waitForSelector(
        '[itemprop="price"], .a-price, [class*="price" i], script[type="application/ld+json"]',
        { timeout: 8_000 },
      )
      .catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    return { status: res?.status() ?? 0, html: await page.content() };
  } finally {
    await browser.close();
  }
}

// Renders a generated page in real Chromium for an engine to audit. The page
// is loaded from memory under an address of its own, so it needs no server.
// Placeholder images are drawn locally at their requested size, so layout
// stays realistic; every other request leaves the page, so it's blocked and
// recorded, as are the page's own script errors.

import type { Browser, Page, Route } from "playwright";

const ORIGIN = "http://page.still-accessible.test";

export interface Rendered {
  page: Page;
  externalRequests: string[];
  pageErrors: string[];
}

function placeholder(w: number, h: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#ccc"/></svg>`;
}

/** Opens `html` at `viewport`, runs `fn` on it, and always closes it again. */
export async function withPage<T>(browser: Browser, html: string, viewport: { width: number; height: number }, fn: (r: Rendered) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    const rendered: Rendered = { page, externalRequests: [], pageErrors: [] };
    page.on("pageerror", (e) => rendered.pageErrors.push(e.message));
    await page.route("**/*", (route: Route) => {
      const url = new URL(route.request().url());
      if (url.origin === ORIGIN && url.pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
      const size = url.hostname === "placehold.co" && url.pathname.match(/(\d+)x(\d+)/);
      if (size) return route.fulfill({ contentType: "image/svg+xml", body: placeholder(Number(size[1]), Number(size[2])) });
      if (!rendered.externalRequests.includes(url.href)) rendered.externalRequests.push(url.href);
      return route.abort();
    });
    await page.goto(`${ORIGIN}/`, { waitUntil: "load", timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    return await fn(rendered);
  } finally {
    await context.close();
  }
}

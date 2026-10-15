// One name per element, the same whichever engine found it, so a violation
// three engines report on one input counts once. Each engine's own reference
// (axe's CSS selector, IBM's XPath, HTML_CodeSniffer's node) is resolved in the
// live page and named by `elementPath`: tag names from <html> down, with
// :nth-of-type where siblings share a tag. Ids and classes are left out on
// purpose; the path depends on structure alone.

import type { Page } from "playwright";

/** Runs in the page. Plain JavaScript once types are stripped; installed as window.__saPath. */
function elementPath(node: Node | null): string | null {
  if (!node) return null;
  if (node.nodeType === 9) return "html";
  const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
  if (!el) return null;
  const parts: string[] = [];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const tag = e.tagName.toLowerCase();
    const parent: Element | null = e.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }
    const same = Array.from(parent.children).filter((c) => c.tagName === e!.tagName);
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
  }
  return parts.join(" > ");
}

/** Makes window.__saPath(node) available in the page, for engines that name elements in-page. */
export async function installElementPath(page: Page): Promise<void> {
  await page.evaluate(`window.__saPath = ${elementPath.toString()}`);
}

/** CSS selectors (one per element, as axe gives them) → element paths; null where a selector finds nothing. */
export async function pathsOfSelectors(page: Page, selectors: string[]): Promise<(string | null)[]> {
  await installElementPath(page);
  return page.evaluate(
    (sels) =>
      sels.map((s) => {
        try {
          return (window as unknown as { __saPath: (n: Node | null) => string | null }).__saPath(document.querySelector(s));
        } catch {
          return null;
        }
      }),
    selectors,
  );
}

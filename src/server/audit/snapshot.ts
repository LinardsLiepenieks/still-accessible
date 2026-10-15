// A snapshot of the rendered page for matching elements across turns
// (identity.ts): every element with its path (the one findings use), tag,
// attributes, text and box at 1280px. Taken from the rendered DOM, not the
// source, because that's what the engines audited. Comments and
// whitespace-only text never reach it.

import type { Browser, Page } from "playwright";
import type { DomNode } from "../../shared/types.ts";
import { installElementPath } from "./element.ts";
import { withPage } from "./render.ts";

export const SNAPSHOT = { version: "1", viewport: { width: 1280, height: 800 } };

/** "dom@1": the folder snapshots go in. A new version takes them again. */
export const snapshotFingerprint = () => `dom@${SNAPSHOT.version}`;

/** Runs in the page: every element under <html>, in document order. */
function collect(): DomNode[] {
  const squash = (s: string) => s.replace(/\s+/g, " ").trim();
  const path = (window as unknown as { __saPath: (n: Node) => string }).__saPath;
  const nodes: DomNode[] = [];
  const walk = (el: Element, parent: number) => {
    const attrs = Array.from(el.attributes)
      .map((a): [string, string] => [a.name, a.name === "class" ? a.value.split(/\s+/).filter(Boolean).sort().join(" ") : squash(a.value)])
      .sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const own = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent ?? "")
      .join(" ");
    const r = el.getBoundingClientRect();
    const shown = r.width > 0 || r.height > 0;
    const i = nodes.length;
    nodes.push({
      path: path(el),
      tag: el.tagName.toLowerCase(),
      attrs,
      text: squash(own),
      visibleText: squash((el as HTMLElement).innerText ?? el.textContent ?? "").slice(0, 200),
      box: shown ? { x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) } : null,
      parent,
    });
    for (const c of Array.from(el.children)) walk(c, i);
  };
  walk(document.documentElement, -1);
  return nodes;
}

export interface Snapshotter {
  fingerprint: string;
  take: (browser: Browser, html: string) => Promise<DomNode[]>;
}

/** The snapshot of a page already open; Control 3 also takes one after editing the page in place. */
export async function snapshotPage(page: Page): Promise<DomNode[]> {
  await installElementPath(page);
  return page.evaluate(`(${collect.toString()})()`) as Promise<DomNode[]>;
}

export const domSnapshotter: Snapshotter = {
  fingerprint: snapshotFingerprint(),
  take: (browser, html) => withPage(browser, html, SNAPSHOT.viewport, ({ page }) => snapshotPage(page)),
};

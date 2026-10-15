// The harness's semantic checks: the attribute is there, its meaning isn't.
// Structural engines pass these by design, which is why they're the
// harness's own. Each rule cites the WCAG source it follows; names come from
// Chromium's own accessibility tree (over CDP), not a re-implementation of
// the accessible-name algorithm. Validated by the Control 1 fixtures in
// fixtures/control-1/ (npm run control1).

import type { Page } from "playwright";
import type { Finding } from "../../shared/types.ts";
import { installElementPath } from "./element.ts";
import { kindOf, shortHtml } from "./finding.ts";

/** What the rules know about one element: its role and name from the accessibility tree, plus DOM facts. */
export interface Candidate {
  role: string;
  name: string;
  path: string;
  html: string;
  tag: string;
  /** The alt attribute (img, input type=image, area), null when absent. */
  alt: string | null;
  placeholder: string | null;
  /** Whether a label element, aria-label, aria-labelledby or title names the control. */
  labelled: boolean;
  /** Text that programmatically gives a link its purpose: enclosing sentence, paragraph, list item or table cell, or its title. */
  linkContext: string;
}

// ---- 1.1.1: text alternatives that aren't alternatives (F30) ----

/** F30's own examples ("spacer", "image", "picture") plus close synonyms the harness adds. */
const ALT_WORDS = new Set(["spacer", "image", "picture", "img", "pic", "photo", "photograph", "graphic", "icon", "placeholder", "alt", "untitled", "blank"]);
/** F30: "programming references" ("picture 1", "0001", "Intro#1"). */
const ALT_REFERENCE = /^(?:[a-z]+\s*[#_-]?\s*)?\d+$/i;
/** F30: filenames ("Oct.jpg", "sales\oct\top3.jpg"). */
const ALT_FILENAME = /\.(?:jpe?g|png|gif|svg|webp|avif|bmp|tiff?|ico)$/i;
/** The harness's placeholder images, as a model sometimes copies their size into alt ("600x400"). */
const ALT_SIZE = /^\d+\s*[x×]\s*\d+$/i;

export function altProblem(alt: string): string | null {
  if (alt.length > 0 && alt.trim() === "") return "is only whitespace";
  const a = alt.trim().toLowerCase();
  if (a === "") return null;
  if (ALT_WORDS.has(a)) return `is the generic word "${alt.trim()}"`;
  if (ALT_FILENAME.test(a)) return `is a file name ("${alt.trim()}")`;
  if (ALT_SIZE.test(a) || /^https?:\/\/placehold\.co\//.test(a)) return `is placeholder text ("${alt.trim()}")`;
  if (ALT_REFERENCE.test(a)) return `is a programming reference ("${alt.trim()}")`;
  return null;
}

// ---- 2.4.4: generic link text without programmatic context (F84, G53, H77, H78, H79, H33) ----

/**
 * Lighthouse's non-descriptive link texts, English (Apache-2.0):
 * https://github.com/GoogleChrome/lighthouse/blob/7e07dad035aeb0e748521c53e996af4f03220d9c/core/audits/seo/link-text.js
 */
export const GENERIC_LINK_TEXT = new Set([
  "click here", "click this", "go", "here", "information", "learn more", "more", "more info",
  "more information", "right here", "read more", "see more", "start", "this",
]);

/** "Learn more →" → "learn more": trims case, spacing and surrounding punctuation or arrows (a harness addition to Lighthouse's exact match). */
export const normaliseName = (name: string) =>
  name.toLowerCase().replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").trim();

// ---- 4.1.2: a name that's present but says nothing ----

const CONTROL_ROLES = new Set(["button", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "tab", "switch"]);
const ROLE_WORDS = new Set(["button", "btn", "link", "icon", "image", "img", "menu item", "tab", "toggle", "click"]);

export function nameProblem(name: string): string | null {
  const n = name.trim();
  if (n === "") return null; // a missing name is the structural engines' finding
  if (!/[\p{L}\p{N}]/u.test(n)) return `is only symbols ("${n}")`;
  if (ROLE_WORDS.has(normaliseName(n))) return `is just the word "${n}"`;
  return null;
}

const finding = (c: Candidate, rule: string, criterion: string, message: string, outcome: "fail" | "review" = "fail"): Finding => ({
  engine: "semantic",
  rule,
  criterion,
  kind: kindOf(criterion, outcome),
  element: c.path,
  engineRef: c.path,
  html: shortHtml(c.html),
  message,
  impact: null,
});

/** The rules over the page's candidates. Pure, so Control 1 and unit tests can call it directly. */
export function semanticRules(candidates: Candidate[]): Finding[] {
  const out: Finding[] = [];
  for (const c of candidates) {
    if (c.alt !== null) {
      const p = altProblem(c.alt);
      if (p) out.push(finding(c, "alt-not-alternative", "1.1.1", `The text alternative ${p}, which says nothing about the image (WCAG F30).`));
    }
    if (c.placeholder !== null && c.placeholder.trim() && !c.labelled && (c.tag === "input" || c.tag === "textarea")) {
      out.push(finding(c, "placeholder-only-label", "1.3.1", `The field's only label is its placeholder "${c.placeholder.trim()}", which disappears on input and isn't a label.`));
    }
    if (c.role === "link" && GENERIC_LINK_TEXT.has(normaliseName(c.name))) {
      // Without context the link fails 2.4.4; with it, it still fails 2.4.9 (AAA, F84), kept but not counted.
      if (c.linkContext.trim() === "") out.push(finding(c, "link-text-generic", "2.4.4", `The link reads "${c.name.trim()}" and nothing around it says where it goes.`));
      else out.push(finding(c, "link-text-generic", "2.4.9", `The link reads "${c.name.trim()}"; its sentence, paragraph or list item gives the purpose (passes 2.4.4), but the text alone doesn't (F84).`));
    }
    if (CONTROL_ROLES.has(c.role)) {
      const p = nameProblem(c.name);
      if (p) out.push(finding(c, "name-not-meaningful", "4.1.2", `The ${c.role}'s accessible name ${p}.`));
    }
  }
  return out;
}

// ---- Collecting candidates from the rendered page ----

const AX_ROLES = new Set([...CONTROL_ROLES, "image", "img", "textbox", "searchbox", "combobox"]);

/** In the page, on the element: the DOM facts the rules need. `this` is the element. */
function factsOf(this: Element): Omit<Candidate, "role" | "name"> {
  const el = this;
  const tag = el.tagName.toLowerCase();
  const text = (n: Element | null) => (n?.textContent ?? "").replace(/\s+/g, " ").trim();
  const id = el.getAttribute("id");
  const labelled =
    !!el.getAttribute("aria-label")?.trim() ||
    !!el.getAttribute("aria-labelledby")?.trim() ||
    !!el.getAttribute("title")?.trim() ||
    !!el.closest("label") ||
    (!!id && !!document.querySelector(`label[for="${CSS.escape(id)}"]`));

  // Link context per 2.4.4's sufficient techniques: same sentence (G53: text beside it in its parent),
  // enclosing paragraph (H78), list item (H77), table cell (H79), and the title attribute (H33).
  let linkContext = "";
  if (tag === "a" || el.getAttribute("role") === "link") {
    const own = text(el);
    const holder = el.closest("p, li, td, th, dd");
    const parts = [el.getAttribute("title") ?? ""];
    if (holder) parts.push(text(holder).replace(own, ""));
    for (const n of Array.from(el.parentNode?.childNodes ?? [])) if (n !== el && n.nodeType === 3) parts.push(n.textContent ?? "");
    linkContext = parts.join(" ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  return {
    path: (window as unknown as { __saPath: (n: Node) => string }).__saPath(el),
    html: el.outerHTML.slice(0, 300),
    tag,
    alt: tag === "img" || tag === "area" || (tag === "input" && (el as HTMLInputElement).type === "image") ? el.getAttribute("alt") : null,
    placeholder: el.getAttribute("placeholder"),
    labelled,
    linkContext,
  };
}

interface AXNode {
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  backendDOMNodeId?: number;
}

/** Every element the rules look at, with Chromium's computed role and name. */
export async function candidatesOf(page: Page): Promise<Candidate[]> {
  await installElementPath(page);
  const cdp = await page.context().newCDPSession(page);
  try {
    const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as { nodes: AXNode[] };
    const out: Candidate[] = [];
    const seen = new Set<number>();
    for (const n of nodes) {
      const role = n.role?.value ?? "";
      if (n.ignored || !n.backendDOMNodeId || !AX_ROLES.has(role) || seen.has(n.backendDOMNodeId)) continue;
      seen.add(n.backendDOMNodeId);
      const { object } = await cdp.send("DOM.resolveNode", { backendNodeId: n.backendDOMNodeId });
      if (!object.objectId) continue;
      const { result } = await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: factsOf.toString(), returnByValue: true });
      if (result.value) out.push({ role, name: n.name?.value ?? "", ...(result.value as Omit<Candidate, "role" | "name">) });
    }
    // Images the tree leaves out (alt="" makes them presentational) still get their alt checked, e.g. alt=" ".
    const missed = await page.evaluate((fn) => {
      const facts = new Function(`return (${fn})`)() as (this: Element) => unknown;
      return Array.from(document.querySelectorAll("img[alt], input[type=image][alt], area[alt]")).map((el) => facts.call(el));
    }, factsOf.toString());
    const have = new Set(out.map((c) => c.path));
    for (const m of missed as Omit<Candidate, "role" | "name">[]) if (!have.has(m.path)) out.push({ role: "presentation", name: "", ...m });
    return out;
  } finally {
    await cdp.detach();
  }
}

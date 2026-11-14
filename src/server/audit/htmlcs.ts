// Engine 2: HTML_CodeSniffer, Pa11y's default runner: an independent
// implementation of the WCAG techniques, run against its WCAG2AA standard at
// a desktop width. Each message code carries its criterion
// ("…Guideline1_1.1_1_1.H37" is 1.1.1, technique H37). Errors count, warnings
// are review, and notices ("check this manually") are only tallied.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Finding } from "../../shared/types.ts";
import { installElementPath } from "./element.ts";
import type { Engine } from "./engines.ts";
import { kindOf, shortHtml } from "./finding.ts";
import { withPage } from "./render.ts";

const require = createRequire(import.meta.url);
const ROOT = dirname(require.resolve("html_codesniffer/package.json"));
const VERSION: string = require("html_codesniffer/package.json").version;
const SCRIPT = readFileSync(join(ROOT, "build/HTMLCS.js"), "utf8");
const STANDARD = "WCAG2AA";
const VIEWPORT = { width: 1280, height: 800 };
/** Bump when normaliseHtmlcs changes what it saves. */
const NORMALISE = 2;
/** Bump when the in-page workarounds below change. */
const PATCHES = 1;
/** In-page links to an id that doesn't exist (2.4.1). Generated pages are full of
 * placeholder anchors like href="#about", so these are review, not violations. */
const DEAD_ANCHOR = /\.NoSuchID$/;

/** One HTML_CodeSniffer message, with its element already named in the page. */
export interface HtmlcsMessage {
  /** 1 error, 2 warning, 3 notice. */
  type: number;
  code: string;
  msg: string;
  element: string;
  html: string;
}

/** "WCAG2AA.Principle1.Guideline1_1.1_1_1.H37" → { criterion: "1.1.1", rule: "H37" }. */
export function parseCode(code: string): { criterion: string | null; rule: string } {
  const m = /Guideline\d+_\d+\.(\d+)_(\d+)_(\d+)\.(.+)$/.exec(code);
  return m ? { criterion: `${m[1]}.${m[2]}.${m[3]}`, rule: m[4] } : { criterion: null, rule: code };
}

export function normaliseHtmlcs(messages: HtmlcsMessage[]): { findings: Finding[]; notices: number } {
  const findings = messages
    .filter((m) => m.type === 1 || m.type === 2)
    .map((m): Finding => {
      const { criterion, rule } = parseCode(m.code);
      return { engine: "htmlcs", rule, criterion, kind: kindOf(criterion, m.type === 1 && !DEAD_ANCHOR.test(rule) ? "fail" : "review"), element: m.element, engineRef: m.element, html: shortHtml(m.html), message: m.msg, impact: null };
    });
  return { findings, notices: messages.filter((m) => m.type === 3).length };
}

export const htmlcsEngine: Engine = {
  id: "htmlcs",
  version: VERSION,
  config: { standard: STANDARD, normalise: NORMALISE, patches: PATCHES },
  viewport: VIEWPORT,
  run: (browser, html) =>
    withPage(browser, html, VIEWPORT, async ({ page, externalRequests, pageErrors }) => {
      await installElementPath(page);
      await page.addScriptTag({ content: SCRIPT });
      // Two HTML_CodeSniffer 2.5.1 bugs in its 1.3.5 (autocomplete) sniff, both
      // hit by an ordinary <input autocomplete="name">:
      // 1. It asks for "1_3_5_H98.InvalidAutoComplete_*" but its translations
      //    spell it "InvalidAutocomplete_*", gets undefined, calls .replace on it
      //    and the whole audit throws. Fall back to the spelling that exists.
      // 2. It decides an input is a text field from getAttribute("type"), so an
      //    input with no type (a text field, per HTML) is flagged as the wrong
      //    kind of control. Spell out type="text" where the browser already
      //    treats the input as text. Each engine renders its own page, so the
      //    other engines never see this change.
      await page.evaluate(() => {
        const h = (window as unknown as { HTMLCS: { getTranslation: (k: string) => string | undefined } }).HTMLCS;
        const get = h.getTranslation.bind(h);
        h.getTranslation = (k) => get(k) ?? get(k.replace("AutoComplete", "Autocomplete"));
        for (const i of document.querySelectorAll("input")) if (i.type === "text" && i.getAttribute("type") !== "text") i.setAttribute("type", "text");
      });
      const messages = await page.evaluate(
        (standard) =>
          new Promise<HtmlcsMessage[]>((done) => {
            const w = window as unknown as {
              HTMLCS: { process: (s: string, d: Document, cb: () => void) => void; getMessages: () => { type: number; code: string; msg: string; element: Node }[] };
              __saPath: (n: Node) => string | null;
            };
            w.HTMLCS.process(standard, document, () =>
              done(
                w.HTMLCS.getMessages().map((m) => ({
                  type: m.type,
                  code: m.code,
                  msg: m.msg,
                  element: w.__saPath(m.element) ?? "html",
                  html: m.element instanceof Element ? m.element.outerHTML : m.element.nodeName,
                })),
              ),
            );
          }),
        STANDARD,
      );
      const { findings, notices } = normaliseHtmlcs(messages);
      return { findings, notices, externalRequests, pageErrors };
    }),
};

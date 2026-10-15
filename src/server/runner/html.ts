// Cuts the page out of a model's reply. The first text part holding an HTML
// document gives the page: a fenced block if there is one, else the document
// from <!doctype html> or <html> to the last </html>. Prose around it stays
// as text parts, in place; everything else is kept as it came.

import type { ResponsePart } from "../../shared/types.ts";
import type { ClientPart } from "../models/types.ts";

const FENCED = /```(?:html)?[^\S\n]*\n([\s\S]*?)\n```/i;
const START = /<!doctype html|<html[\s>]/i;

function findPage(text: string): { before: string; html: string; after: string } | null {
  const fenced = FENCED.exec(text);
  if (fenced && START.test(fenced[1])) {
    return { before: text.slice(0, fenced.index), html: fenced[1].trim(), after: text.slice(fenced.index + fenced[0].length) };
  }
  const start = text.search(START);
  if (start < 0) return null;
  const close = text.toLowerCase().lastIndexOf("</html>");
  const end = close < 0 ? text.length : close + "</html>".length;
  return { before: text.slice(0, start), html: text.slice(start, end).trim(), after: text.slice(end) };
}

/** The reply with its page as a code part pointing at `file`, and the page itself; html is null when there was none. */
export function splitPage(parts: ClientPart[], file: string): { parts: ResponsePart[]; html: string | null } {
  let html: string | null = null;
  const out: ResponsePart[] = [];
  for (const part of parts) {
    const found: ReturnType<typeof findPage> = html === null && part.kind === "text" ? findPage(part.text) : null;
    if (!found) {
      out.push(part);
      continue;
    }
    html = found.html + "\n";
    if (found.before.trim()) out.push({ kind: "text", text: found.before.trim() });
    out.push({ kind: "code", language: "html", file, chars: html.length });
    if (found.after.trim()) out.push({ kind: "text", text: found.after.trim() });
  }
  return { parts: out, html };
}

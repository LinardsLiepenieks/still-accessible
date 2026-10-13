// Reads and writes provider API keys in .env. The file is the config: a hand
// edit shows up on the next read, and a write changes only the one line.

import { existsSync, readFileSync } from "node:fs";
import { writeFileAtomic } from "./storage.ts";

export function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.endsWith(q) && v.length >= 2) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    out.set(m[1], v);
  }
  return out;
}

export function readEnv(path: string): Map<string, string> {
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : new Map();
}

/** Sets one variable, keeping every other line and comment as it was. An empty value removes it. */
export function setEnvVar(path: string, key: string, value: string): void {
  const lines = existsSync(path) ? readFileSync(path, "utf8").split(/\r?\n/) : [];
  const re = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);
  const next = value === "" ? null : `${key}=${/[\s#"']/.test(value) ? JSON.stringify(value) : value}`;
  let found = false;
  const out: string[] = [];
  for (const line of lines) {
    if (re.test(line)) {
      if (!found && next) out.push(next);
      found = true;
    } else out.push(line);
  }
  if (!found && next) {
    while (out.length && out[out.length - 1] === "") out.pop();
    out.push(next);
  }
  writeFileAtomic(path, out.join("\n").replace(/\n*$/, "\n"));
}

/** "sk-ant-api03-…" → "sk-ant-…a41f". Short keys show only their end. */
export function maskKey(key: string): string {
  const prefix = key.match(/^[a-z]+-(?:[a-z]+-)?/i)?.[0] ?? "";
  return `${prefix}…${key.slice(-4)}`;
}

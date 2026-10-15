// The audit engines, by the ids an experiment selects them with. Each has a
// version and a configuration; together they make its fingerprint, the folder
// its results go in, so a new version or rule change means a fresh audit and
// the old results stay. Engines the harness doesn't have yet are listed with
// no `run`, and an experiment that selected one gets that recorded per page.

import type { Browser } from "playwright";
import type { EngineId, Finding } from "../../shared/types.ts";
import { sha256 } from "../storage.ts";
import { axeEngine } from "./axe.ts";
import { REFLOW_VIEWPORT, reflowFindings } from "./reflow.ts";
import { withPage } from "./render.ts";

export interface EngineRun {
  findings: Finding[];
  externalRequests: string[];
  pageErrors: string[];
}

export interface Engine {
  id: EngineId;
  version: string;
  config: unknown;
  viewport: { width: number; height: number } | null;
  run: ((browser: Browser, html: string) => Promise<EngineRun>) | null;
}

/** The harness's own rule-based checks. Bump the version when a check changes. */
const semanticEngine: Engine = {
  id: "semantic",
  version: "1",
  config: { checks: ["reflow-320"] },
  viewport: REFLOW_VIEWPORT,
  run: (browser, html) =>
    withPage(browser, html, REFLOW_VIEWPORT, async (r) => ({ findings: await reflowFindings(r), externalRequests: r.externalRequests, pageErrors: r.pageErrors })),
};

const unavailable = (id: EngineId): Engine => ({ id, version: "unavailable", config: null, viewport: null, run: null });

export const ENGINES: Record<EngineId, Engine> = {
  axe: axeEngine,
  htmlcs: unavailable("htmlcs"),
  ibm: unavailable("ibm"),
  semantic: semanticEngine,
};

/** "axe@4.13.0+1a2b3c4d": the folder an engine's results go in. */
export function fingerprint(e: Engine): string {
  if (!e.run) return `${e.id}@unavailable`;
  return `${e.id}@${e.version}+${sha256(JSON.stringify({ config: e.config, viewport: e.viewport })).slice(0, 8)}`;
}

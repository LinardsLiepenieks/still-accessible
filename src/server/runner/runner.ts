// The runner: picks up queued experiments one at a time, in queue order, and
// runs their turns through the model service. Nothing is held only in
// memory: after every turn the page, the transcript and run.json are written,
// so a restart rebuilds the work from the files and resumes each unfinished
// run from its last saved turn, with its history exactly as sent.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ExperimentView, Harness, RunEnd, RunRecord, RunSummary } from "../../shared/types.ts";
import type { ModelService } from "../models/service.ts";
import { systemPrompt } from "../models/system-prompt.ts";
import { ModelError, type History, type StopReason } from "../models/types.ts";
import { effortFor, findModel } from "../providers.ts";
import { sha256, type Store } from "../storage.ts";
import { BASELINE } from "../../shared/plan.ts";
import { expandRuns } from "./expand.ts";
import { splitPage } from "./html.ts";
import { createLanes, type Lanes } from "./lanes.ts";

const ROOT = join(import.meta.dirname, "../../..");

function harnessInfo(): Harness {
  const version = (pkg: string) => {
    try {
      return JSON.parse(readFileSync(join(ROOT, "node_modules", pkg, "package.json"), "utf8")).version as string;
    } catch {
      return null;
    }
  };
  const git = (...args: string[]) => {
    try {
      return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return null;
    }
  };
  const status = git("status", "--porcelain");
  return {
    node: process.version,
    sdk: { "@anthropic-ai/sdk": version("@anthropic-ai/sdk"), openai: version("openai") },
    commit: git("rev-parse", "HEAD"),
    dirty: status === null ? null : status !== "",
  };
}

function endOf(stop: StopReason, hasHtml: boolean): RunEnd | null {
  if (stop === "refusal") return "refusal";
  if (stop === "max_tokens") return "max_tokens";
  if (stop !== "end") return "other_stop";
  if (!hasHtml) return "no_html";
  return null; // carry on
}

interface Options {
  store: Store;
  models: ModelService;
  lanes?: Lanes;
  /** Called after each saved turn, so the audit queue picks up the new page. */
  onTurn?: () => void;
  log?: (msg: string) => void;
}

export function createRunner({ store, models, lanes = createLanes(), onTurn, log = (m) => console.log(`[runner] ${m}`) }: Options) {
  let busy = false;
  let again = false;
  let harness: Harness | null = null;

  async function runOne(exp: ExperimentView, summary: RunSummary): Promise<void> {
    const setRun = (patch: Partial<RunSummary>) => store.setRun(exp.id, (summary = { ...summary, ...patch }));

    const skillIndex = summary.condition === BASELINE ? -1 : exp.setup.skills.findIndex((k) => k.name === summary.condition);
    const skillText = skillIndex >= 0 ? exp.skillTexts[skillIndex] : null;
    const system = systemPrompt(skillText === null ? [] : [skillText]);
    const prompts = [exp.briefText ?? "", ...exp.setup.followups];
    const found = findModel(summary.model);

    // A resume continues from the last turn run.json confirms, with the transcript as it stood then.
    const saved = store.loadRun(exp.id, summary.id);
    let history: History = saved.history;
    let record: RunRecord = saved.record ?? {
      schema: 1,
      experimentId: exp.id,
      runId: summary.id,
      order: summary.order,
      model: summary.model,
      provider: found?.provider ?? "anthropic",
      condition: summary.condition,
      skill: skillIndex >= 0 ? { name: summary.condition, sha256: exp.setup.skills[skillIndex].sha256 } : null,
      repeat: summary.repeat,
      reasoning: exp.setup.reasoning,
      effort: found ? effortFor(found.model, exp.setup.reasoning) : null,
      system: { text: system, sha256: sha256(system) },
      brief: { sha256: exp.setup.brief?.sha256 ?? "" },
      harness: (harness ??= harnessInfo()),
      status: "running",
      ended: null,
      error: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      turns: [],
    };
    const save = () => store.saveRun(exp.id, summary.id, record);
    const finish = (status: "done" | "failed", ended: RunEnd, error: RunRecord["error"] = null) => {
      record = { ...record, status, ended, error, finishedAt: new Date().toISOString() };
      save();
      setRun({ status, ended, error: error?.message ?? null, turnsDone: record.turns.length });
    };

    record = { ...record, status: "running" };
    save();
    setRun({ status: "running", turnsDone: record.turns.length });

    if (!found) return finish("failed", "error", { kind: "not_found", status: null, message: `${summary.model} isn't in the model catalogue.`, turn: record.turns.length + 1 });

    for (let t = record.turns.length; t < prompts.length; t++) {
      const started = Date.now();
      try {
        const turn = await lanes.with(found.provider, () =>
          models.generateTurn({ model: summary.model, reasoning: exp.setup.reasoning, system, history, prompt: prompts[t] }),
        );
        const page = splitPage(turn.parts, `turn-${t + 1}.html`);
        const html = page.html;
        const file = html ? `turn-${t + 1}.html` : null;
        history = turn.history;
        record = {
          ...record,
          effort: turn.effort,
          turns: [
            ...record.turns,
            {
              turn: t + 1,
              prompt: prompts[t],
              response: { parts: page.parts },
              file,
              stop: turn.stop,
              stopRaw: turn.stopRaw,
              usage: turn.usage,
              usageRaw: turn.usageRaw,
              attempts: turn.attempts,
              servedBy: turn.servedBy,
              request: turn.request,
              startedAt: new Date(started).toISOString(),
              ms: Date.now() - started,
              historyLength: history.length,
            },
          ],
        };
        store.saveTurn(exp.id, summary.id, html ? { file: file!, html } : null, history, record);
        setRun({ turnsDone: record.turns.length });
        onTurn?.();
        const ended = endOf(turn.stop, html !== null);
        if (ended) return finish("done", ended);
      } catch (err) {
        const e = err instanceof ModelError ? err : new ModelError("unknown", err instanceof Error ? err.message : String(err));
        log(`${exp.id} ${summary.id} turn ${t + 1} failed: ${e.kind} ${e.message}`);
        return finish("failed", "error", { kind: e.kind, status: e.status, message: e.message, turn: t + 1 });
      }
    }
    finish("done", "complete");
  }

  async function runExperiment(id: string): Promise<void> {
    let exp = store.get(id);
    if (exp.status === "queued") {
      store.start(id, expandRuns(exp.setup, 1 + exp.setup.followups.length));
      exp = store.get(id);
      log(`${id}: started, ${exp.runs.length} runs`);
    } else log(`${id}: resuming`);

    const todo = exp.runs.filter((r) => r.status === "pending" || r.status === "running");
    const workers = Math.max(1, Math.min(exp.setup.parallel, todo.length));
    await Promise.all(
      Array.from({ length: workers }, async () => {
        for (let next = todo.shift(); next; next = todo.shift()) await runOne(exp, next);
      }),
    );
    store.finish(id);
    log(`${id}: done`);
  }

  return {
    /** Works through everything queued or unfinished. Safe to call any time; a call while busy is picked up after. */
    async kick(): Promise<void> {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        do {
          again = false;
          for (let id = store.nextToRun(); id; id = store.nextToRun()) await runExperiment(id);
        } while (again);
      } catch (err) {
        // A broken experiment folder or a full disk: stop rather than spin, and say so.
        log(`stopped: ${err instanceof Error ? err.stack : err}`);
      } finally {
        busy = false;
      }
    },
  };
}

export type Runner = ReturnType<typeof createRunner>;

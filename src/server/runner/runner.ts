// The runner: picks up queued experiments one at a time, in queue order, and
// runs their turns through the model service. Nothing is held only in
// memory: after every turn the page, the transcript and run.json are written,
// so a restart rebuilds the work from the files and resumes each unfinished
// run from its last saved turn, with its history exactly as sent.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Exchange, ExperimentView, Harness, ProviderId, RunEnd, RunRecord, RunSummary, TurnRecord } from "../../shared/types.ts";
import type { ModelService } from "../models/service.ts";
import { systemPrompt } from "../models/system-prompt.ts";
import { ModelError, toolCallOf, type History, type StopReason, type Tool } from "../models/types.ts";
import { effortFor, findModel, type CatalogModel } from "../providers.ts";
import { sha256, type Store } from "../storage.ts";
import { BASELINE } from "../../shared/plan.ts";
import { expandRuns } from "./expand.ts";
import { splitPage } from "./html.ts";
import { createAuditTool } from "../audit/tool.ts";
import { SELF_REVIEW_PROMPT, auditPrompt } from "./feedback.ts";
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

/** USD for one exchange: Claude Code's own figure for the turn, or tokens × the catalogue's prices; null when neither is known. */
export function costOf(provider: ProviderId, model: CatalogModel, usage: Exchange["usage"], usageRaw: unknown): number | null {
  if (provider === "claude-code") {
    const c = (usageRaw as { turnCostUsd?: unknown } | null)?.turnCostUsd;
    return typeof c === "number" ? c : null;
  }
  if (!model.price) return null;
  return (usage.inputTokens * model.price.inputPerMTok + usage.outputTokens * model.price.outputPerMTok) / 1e6;
}

const sumCost = (costs: (number | null)[]) => (costs.some((c) => c === null) ? null : costs.reduce<number>((a, c) => a + c!, 0));

/** Run totals from its turns, self-reviews included. */
export function totalsOf(turns: TurnRecord[]): RunRecord["totals"] {
  const exchanges = turns.flatMap((t) => [t, ...(t.review ? [t.review] : [])]);
  return {
    ms: turns.reduce((a, t) => a + t.ms, 0),
    inputTokens: exchanges.reduce((a, e) => a + e.usage.inputTokens, 0),
    outputTokens: exchanges.reduce((a, e) => a + e.usage.outputTokens, 0),
    costUsd: sumCost(turns.map((t) => t.costUsd)),
  };
}

/**
 * Turn 1's message: the condition's text (a skill, Guriţă & Vatavu's
 * requirements, or both) before the brief, so it is given once, at the start,
 * like an accessibility instruction in the prompt. The system prompt is the
 * same for every condition.
 */
export function firstMessage(brief: string, conditionText: string | null): string {
  return conditionText === null ? brief : `${conditionText.trim()}\n\n---\n\n${brief}`;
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
  /** The audit the harness runs on each draft in "audit-tool" experiments; replaced in tests. Made on first use. */
  tool?: () => Tool;
  log?: (msg: string) => void;
}

export function createRunner({ store, models, lanes = createLanes(), onTurn, tool: makeTool = createAuditTool, log = (m) => console.log(`[runner] ${m}`) }: Options) {
  let busy = false;
  let auditTool: Tool | null = null;
  let again = false;
  let harness: Harness | null = null;

  async function runOne(exp: ExperimentView, summary: RunSummary): Promise<void> {
    const setRun = (patch: Partial<RunSummary>) => store.setRun(exp.id, (summary = { ...summary, ...patch }));

    const skillIndex = summary.condition === BASELINE ? -1 : exp.setup.skills.findIndex((k) => k.name === summary.condition);
    const skillText = skillIndex >= 0 ? exp.skillTexts[skillIndex] : null;
    const system = systemPrompt();
    const feedback = exp.setup.feedback;
    const prompts = [firstMessage(exp.briefText ?? "", skillText), ...exp.setup.followups];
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
      skillPlacement: skillText === null ? null : "first-message",
      feedback,
      harness: (harness ??= harnessInfo()),
      status: "running",
      ended: null,
      error: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      totals: { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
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

    /** One model exchange: sends `prompt`, cuts the page out under `file`, and moves the history on. */
    const exchange = async (prompt: string, file: string) => {
      const started = Date.now();
      const turn = await lanes.with(found.provider, () => models.generateTurn({ model: summary.model, reasoning: exp.setup.reasoning, system, history, prompt }));
      const page = splitPage(turn.parts, file);
      history = turn.history;
      const ex: Exchange = {
        prompt,
        response: { parts: page.parts },
        file: page.html ? file : null,
        stop: turn.stop,
        stopRaw: turn.stopRaw,
        usage: turn.usage,
        usageRaw: turn.usageRaw,
        costUsd: costOf(found.provider, found.model, turn.usage, turn.usageRaw),
        attempts: turn.attempts,
        servedBy: turn.servedBy,
        request: turn.request,
        startedAt: new Date(started).toISOString(),
        ms: Date.now() - started,
      };
      return { ex, html: page.html, effort: turn.effort };
    };

    for (let t = record.turns.length; t < prompts.length; t++) {
      const n = t + 1;
      try {
        // With feedback, the scripted prompt's page is a draft; the page after the feedback is the turn's.
        const first = await exchange(prompts[t], feedback === "none" ? `turn-${n}.html` : `turn-${n}-draft.html`);
        const pages = first.html ? [{ file: first.ex.file!, html: first.html }] : [];
        let turnRecord: TurnRecord = { turn: n, ...first.ex, historyLength: history.length };
        let ended = endOf(first.ex.stop, first.html !== null);

        if (feedback !== "none" && !ended) {
          let prompt = SELF_REVIEW_PROMPT;
          if (feedback === "audit-tool") {
            const tool = (auditTool ??= makeTool());
            const started = Date.now();
            const result = await tool.run({ html: first.html });
            if (result.isError) throw new Error(result.text);
            turnRecord = { ...turnRecord, toolCalls: [toolCallOf(0, tool.name, { html: first.html }, result, Date.now() - started)] };
            prompt = auditPrompt(result.text);
          }
          const review = await exchange(prompt, `turn-${n}.html`);
          if (review.html) pages.push({ file: review.ex.file!, html: review.html });
          turnRecord = {
            ...turnRecord,
            file: review.ex.file,
            draftFile: first.ex.file,
            review: review.ex,
            costUsd: sumCost([first.ex.costUsd, review.ex.costUsd]),
            ms: first.ex.ms + review.ex.ms,
            historyLength: history.length,
          };
          ended = endOf(review.ex.stop, review.html !== null);
        }

        const turns = [...record.turns, turnRecord];
        record = { ...record, effort: first.effort, turns, totals: totalsOf(turns) };
        store.saveTurn(exp.id, summary.id, pages, history, record);
        setRun({ turnsDone: record.turns.length });
        onTurn?.();
        if (ended) return finish("done", ended);
      } catch (err) {
        const e = err instanceof ModelError ? err : new ModelError("unknown", err instanceof Error ? err.message : String(err));
        log(`${exp.id} ${summary.id} turn ${n} failed: ${e.kind} ${e.message}`);
        return finish("failed", "error", { kind: e.kind, status: e.status, message: e.message, turn: n });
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

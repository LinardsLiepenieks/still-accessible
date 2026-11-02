// The runner: picks up queued experiments one at a time, in queue order, and
// runs their turns through the agent service. Each run has a workspace folder
// outside the project where the agent keeps index.html; after every turn the
// harness copies it into the run folder as turn-N.html. Nothing is held only
// in memory: after every turn the page, the transcript and run.json are
// written, so a restart resumes each unfinished run from its last saved turn,
// in the agent session that turn ended on, with the page put back as it was.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Exchange, ExperimentView, Harness, RunEnd, RunRecord, RunSummary, StopReason, TurnRecord } from "../../shared/types.ts";
import { findModel } from "../agents/catalog.ts";
import { CLAUDE_BIN } from "../agents/claude-code.ts";
import { CODEX_BIN } from "../agents/codex.ts";
import type { AgentService } from "../agents/service.ts";
import { AgentError, type AgentId } from "../agents/types.ts";
import { sha256, type Store } from "../storage.ts";
import { BASELINE } from "../../shared/plan.ts";
import { expandRuns } from "./expand.ts";
import { createAuditTool, type AuditTool } from "../audit/tool.ts";
import { SELF_REVIEW_PROMPT, auditPrompt } from "./feedback.ts";
import { createLanes, type Lanes } from "./lanes.ts";
import { OUTPUT_RULE, PAGE_FILE } from "./output-rule.ts";

const ROOT = join(import.meta.dirname, "../../..");

/** Where runs' workspaces live: outside the project, so no CLAUDE.md or AGENTS.md of ours is in reach. */
export const WORK_ROOT = process.env.SA_WORK_DIR ?? join(homedir(), ".still-accessible-agents", "runs");

function harnessInfo(): Harness {
  const cli = (bin: string) => {
    try {
      return execFileSync(bin, ["--version"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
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
    cli: { claude: cli(CLAUDE_BIN), codex: cli(CODEX_BIN) },
    commit: git("rev-parse", "HEAD"),
    dirty: status === null ? null : status !== "",
  };
}

const sumCost = (costs: (number | null)[]) => (costs.some((c) => c === null) ? null : costs.reduce<number>((a, c) => a + c!, 0));

/** Run totals from its turns, feedback exchanges included. */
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
 * like an accessibility instruction in the prompt; then the output rule.
 */
export function firstMessage(brief: string, conditionText: string | null): string {
  const body = conditionText === null ? brief.trim() : `${conditionText.trim()}\n\n---\n\n${brief.trim()}`;
  return `${body}\n\n${OUTPUT_RULE}`;
}

/** A turn's cost from a session's running total: the rise since the exchange it continued; all of it on a fresh session. */
export function turnCost(total: number | null, previousTotal: number | null | undefined, fresh: boolean): number | null {
  if (total === null) return null;
  if (fresh) return total;
  return typeof previousTotal === "number" ? Math.max(0, total - previousTotal) : null;
}

function endOf(stop: StopReason, hasHtml: boolean): RunEnd | null {
  if (stop === "refusal") return "refusal";
  if (stop === "max_tokens") return "max_tokens";
  if (stop !== "end") return "other_stop";
  if (!hasHtml) return "no_html";
  return null; // carry on
}

/** Every file in the workspace except the page, the agents' own dot-folders left out. */
function extraFilesIn(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string, rel: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(d, e.name), r);
      else if (r !== PAGE_FILE) out.push(r);
    }
  };
  if (existsSync(dir)) walk(dir, "");
  return out.sort();
}

interface Options {
  store: Store;
  agents: AgentService;
  lanes?: Lanes;
  /** Called after each saved turn, so the audit queue picks up the new page. */
  onTurn?: () => void;
  /** The audit the harness runs on each draft in "audit-tool" experiments; replaced in tests. Made on first use. */
  tool?: () => Pick<AuditTool, "name" | "run">;
  /** Root of the runs' workspaces; replaced in tests. */
  workRoot?: string;
  log?: (msg: string) => void;
}

export function createRunner({ store, agents, lanes = createLanes(), onTurn, tool: makeTool = createAuditTool, workRoot = WORK_ROOT, log = (m) => console.log(`[runner] ${m}`) }: Options) {
  let busy = false;
  let auditTool: Pick<AuditTool, "name" | "run"> | null = null;
  let again = false;
  let harness: Harness | null = null;

  async function runOne(exp: ExperimentView, summary: RunSummary): Promise<void> {
    const setRun = (patch: Partial<RunSummary>) => store.setRun(exp.id, (summary = { ...summary, ...patch }));

    const skillIndex = summary.condition === BASELINE ? -1 : exp.setup.skills.findIndex((k) => k.name === summary.condition);
    const skillText = skillIndex >= 0 ? exp.skillTexts[skillIndex] : null;
    const feedback = exp.setup.feedback;
    const prompts = [firstMessage(exp.briefText ?? "", skillText), ...exp.setup.followups];
    const found = findModel(summary.model);
    const workspace = join(workRoot, exp.id, summary.id);
    const runDir = store.runDir(exp.id, summary.id);

    // A resume continues from the last turn run.json confirms, with the transcript as it stood then.
    const saved = store.loadRun(exp.id, summary.id);
    let history: unknown[] = saved.history;
    let record: RunRecord = saved.record ?? {
      schema: 1,
      experimentId: exp.id,
      runId: summary.id,
      order: summary.order,
      model: summary.model,
      agent: (found?.agent ?? "claude-code") as AgentId,
      sentModel: found?.model.sendAs ?? summary.model,
      condition: summary.condition,
      skill: skillIndex >= 0 ? { name: summary.condition, sha256: exp.setup.skills[skillIndex].sha256 } : null,
      repeat: summary.repeat,
      outputRule: { text: OUTPUT_RULE, sha256: sha256(OUTPUT_RULE) },
      agentInit: null,
      workspace,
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

    if (!found) return finish("failed", "error", { kind: "not_found", status: null, message: `${summary.model} isn't in the agent catalogue.`, turn: record.turns.length + 1 });

    mkdirSync(workspace, { recursive: true });
    const pagePath = join(workspace, PAGE_FILE);
    /** The page as the last confirmed exchange left it: restored before every attempt, so a half-done one never carries over. */
    let confirmed: string | null = null;
    const last = record.turns.at(-1);
    if (last?.file) confirmed = readFileSync(join(runDir, last.file), "utf8");
    const restore = () => {
      if (confirmed === null) rmSync(pagePath, { force: true });
      else writeFileSync(pagePath, confirmed);
    };
    let session: string | null = last ? (last.review ?? last).session : null;
    let sessionCost: number | null | undefined = last ? sessionCostOf(last.review ?? last) : undefined;
    let sessionUsage: Usage | undefined = last ? sessionUsageOf(last.review ?? last) : undefined;

    /** One agent exchange in the run's session: sends `prompt`, then takes the page from the workspace. */
    const exchange = async (prompt: string, file: string, n: number, step: number) => {
      const started = Date.now();
      const turn = await lanes.with(found.agent, () => agents.turn({ model: summary.model, dir: workspace, session, prompt, reset: restore }));
      const before = confirmed;
      const html = existsSync(pagePath) ? readFileSync(pagePath, "utf8") : null;
      const costUsd = turnCost(turn.sessionCostUsd, sessionCost, session === null);
      const usage = turn.usageIsSessionTotal ? usageSince(turn.usage, session === null ? undefined : sessionUsage) : turn.usage;
      session = turn.session;
      sessionCost = turn.sessionCostUsd;
      if (turn.usageIsSessionTotal) sessionUsage = turn.usage;
      if (html !== null) confirmed = html;
      history = [...history, { turn: n, step, prompt, session: turn.session, events: turn.events }];
      if (record.agentInit === null && turn.init) record = { ...record, agentInit: turn.init };
      const ex: Exchange = {
        prompt,
        response: { parts: html === null ? turn.parts : [...turn.parts, { kind: "code", language: "html", file, chars: html.length }] },
        file: html === null ? null : file,
        stop: turn.stop,
        stopRaw: turn.stopRaw,
        usage,
        usageRaw: { ...(turn.usageRaw as object | null), sessionCostUsd: turn.sessionCostUsd, ...(turn.usageIsSessionTotal ? { sessionUsage: turn.usage } : {}) },
        costUsd,
        attempts: turn.attempts,
        retries: turn.retries,
        servedBy: turn.modelReported ?? found.model.sendAs,
        session: turn.session,
        request: turn.request,
        startedAt: new Date(started).toISOString(),
        ms: Date.now() - started,
        extraFiles: extraFilesIn(workspace),
        pageChanged: html !== before,
      };
      return { ex, html };
    };

    for (let t = record.turns.length; t < prompts.length; t++) {
      const n = t + 1;
      try {
        // With feedback, the scripted prompt's page is a draft; the page after the feedback is the turn's.
        const first = await exchange(prompts[t], feedback === "none" ? `turn-${n}.html` : `turn-${n}-draft.html`, n, 0);
        const pages = first.html !== null ? [{ file: first.ex.file!, html: first.html }] : [];
        let turnRecord: TurnRecord = { turn: n, ...first.ex, historyLength: history.length };
        let ended = endOf(first.ex.stop, first.html !== null);

        if (feedback !== "none" && !ended) {
          let prompt = SELF_REVIEW_PROMPT;
          if (feedback === "audit-tool") {
            const tool = (auditTool ??= makeTool());
            const started = Date.now();
            const result = await tool.run({ html: first.html });
            if (result.isError) throw new AgentError("unknown", `The audit of the draft failed: ${result.text}`);
            turnRecord = { ...turnRecord, toolCalls: [auditCallOf(tool.name, first.html!, result, Date.now() - started)] };
            prompt = auditPrompt(result.text);
          }
          const review = await exchange(prompt, `turn-${n}.html`, n, 1);
          if (review.html !== null) pages.push({ file: review.ex.file!, html: review.html });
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
        record = { ...record, turns, totals: totalsOf(turns) };
        store.saveTurn(exp.id, summary.id, pages, history, record);
        setRun({ turnsDone: record.turns.length });
        onTurn?.();
        if (ended) return finish("done", ended);
      } catch (err) {
        const e = err instanceof AgentError ? err : new AgentError("unknown", err instanceof Error ? err.message : String(err));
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

type Usage = Exchange["usage"];

/** A turn's own tokens, from the session's running totals before and after it. */
export function usageSince(total: Usage, before: Usage | undefined): Usage {
  if (!before) return total;
  return {
    inputTokens: Math.max(0, total.inputTokens - before.inputTokens),
    outputTokens: Math.max(0, total.outputTokens - before.outputTokens),
    reasoningTokens: total.reasoningTokens === null ? null : Math.max(0, total.reasoningTokens - (before.reasoningTokens ?? 0)),
  };
}

function sessionUsageOf(e: Exchange): Usage | undefined {
  return (e.usageRaw as { sessionUsage?: Usage } | null)?.sessionUsage;
}

/** The session total an exchange ended on, from its usageRaw. */
function sessionCostOf(e: Exchange): number | null {
  const c = (e.usageRaw as { sessionCostUsd?: unknown } | null)?.sessionCostUsd;
  return typeof c === "number" ? c : null;
}

/** The harness's audit of a draft, as recorded on the turn: the HTML kept as its hash and length. */
function auditCallOf(name: string, html: string, r: { text: string; isError: boolean; violations: number | null }, ms: number) {
  return { step: 0, name, inputSha256: sha256(html), inputChars: html.length, result: r.text, isError: r.isError, violations: r.violations, ms };
}

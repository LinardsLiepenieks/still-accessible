// Types shared by the server and the UI. Erasable syntax only: the server
// runs this file directly with Node's type stripping.

export type Status = "draft" | "queued" | "running" | "done";

// Each model runs at this position on its own effort scale. The API value
// it maps to is resolved and recorded per run, so the experiment stores
// only the relative choice.
export type Reasoning = "lowest" | "default" | "highest";

export type EngineId = "axe" | "htmlcs" | "ibm" | "semantic";

export type ProviderId = "anthropic" | "openai" | "claude-code";

/** A file inside the experiment folder, with a fingerprint of its text. */
export interface FileRef {
  file: string;
  sha256: string;
}

export interface BriefRef extends FileRef {
  /** Name of the file it was uploaded from, for display only. */
  sourceName: string | null;
}

export interface SkillRef extends FileRef {
  name: string;
}

export interface Setup {
  models: string[];
  reasoning: Reasoning;
  brief: BriefRef | null;
  skills: SkillRef[];
  followups: string[];
  audit: { engines: EngineId[]; withAndWithoutTools: boolean };
  repeats: number;
  parallel: number;
}

export type RunStatus = "pending" | "running" | "done" | "failed";

/**
 * How a run ended. "complete" ran every turn; the others stopped early and
 * are results, not failures: the model refused, hit its output limit, or
 * replied without a page. "error" means the provider still failed after retries.
 */
export type RunEnd = "complete" | "refusal" | "max_tokens" | "no_html" | "other_stop" | "error";

/** One run as experiment.json lists it. Its full record is runs/<id>/run.json. */
export interface RunSummary {
  id: string;
  model: string;
  /** "baseline", or the skill's name. */
  condition: string;
  repeat: number;
  /** Position in the run order, from 1. */
  order: number;
  status: RunStatus;
  turnsDone: number;
  turnsTotal: number;
  ended: RunEnd | null;
  error: string | null;
  /** One cell per turn, index 0 = turn 1, once audited; written by the audit worker. */
  audit?: AuditCell[];
}

/**
 * A turn's audit result as the dashboard shows it: its violation count, "error"
 * when an engine couldn't audit the page, or null while not audited (or no page).
 */
export type AuditCell = number | "error" | null;

/** experiment.json: one self-describing document per experiment. */
export interface Experiment {
  schema: 1;
  id: string;
  title: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  queuedAt: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  setup: Setup;
  runs: RunSummary[];
}

/** What the form sends on Save draft / Run: file contents travel as text. */
export interface DraftInput {
  title: string;
  setup: {
    models: string[];
    reasoning: Reasoning;
    brief: { text: string; sourceName: string | null } | null;
    skills: { name: string; text: string }[];
    followups: string[];
    audit: { engines: EngineId[]; withAndWithoutTools: boolean };
    repeats: number;
    parallel: number;
  };
}

/** An experiment with its brief and skill texts inlined, for the form. */
export interface ExperimentView extends Experiment {
  briefText: string | null;
  skillTexts: string[];
}

export interface ExperimentSummary {
  id: string;
  title: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  /** Runs finished, done or failed. */
  runCount: number;
  failedCount: number;
  plan: PlanCounts;
  /** Every run with its progress, for the dashboard's run rows. Empty until the experiment starts. */
  runs: RunSummary[];
}

/** The factors of the run sum: models × conditions × tools × repeats = runs. */
export interface PlanCounts {
  models: number;
  conditions: number;
  tools: 1 | 2;
  repeats: number;
  runs: number;
}

export interface ModelInfo {
  id: string;
  label: string;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** "api-key": a key in .env. "claude-code": the local `claude` CLI, signed in to a claude.ai account. */
  kind: "api-key" | "claude-code";
  /** The .env variable; null for Claude Code. */
  envKey: string | null;
  /** Ready to run: a key is set, or Claude Code is signed in. */
  keySet: boolean;
  /** e.g. "sk-ant-…a41f", or the signed-in account; never a key. */
  keyHint: string | null;
  models: ModelInfo[];
}

/** Result of checking a provider's key against its API (a free list-models call). */
export interface KeyCheck {
  status: "ok" | "invalid" | "unreachable" | "no-key";
  /** What went wrong, in words, when status isn't ok. */
  message: string | null;
  /** Our catalogue's models for this provider, and whether the key can use each. */
  models: { id: string; available: boolean }[];
}

export interface Problem {
  field: string;
  message: string;
}

/** One piece of a model's reply, in the order it was produced. */
export type ResponsePart =
  /** null when the provider hides its reasoning ("omitted"). */
  | { kind: "thinking"; text: string | null }
  /** Prose around the page, if any. */
  | { kind: "text"; text: string }
  /** The page, cut out of the reply and stored as a file in the run folder. */
  | { kind: "code"; language: "html"; file: string; chars: number };

export interface TurnResponse {
  parts: ResponsePart[];
}

export type StopReason = "end" | "max_tokens" | "refusal" | "other";

export interface TurnRecord {
  turn: number;
  prompt: string;
  response: TurnResponse;
  /** The page file, or null when the reply had none. Same as the code part's file. */
  file: string | null;
  stop: StopReason;
  stopRaw: string;
  usage: { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
  usageRaw: unknown;
  attempts: number;
  servedBy: string;
  /** Every parameter sent except the conversation. */
  request: Record<string, unknown>;
  startedAt: string;
  ms: number;
  /** Length of the transcript after this turn; a resume cuts the saved transcript back to it. */
  historyLength: number;
}

export interface Harness {
  node: string;
  sdk: Record<string, string | null>;
  /** The harness's git commit, and whether it had uncommitted changes. */
  commit: string | null;
  dirty: boolean | null;
}

/** runs/<id>/run.json: everything about how one run was produced. */
export interface RunRecord {
  schema: 1;
  experimentId: string;
  runId: string;
  order: number;
  model: string;
  provider: ProviderId;
  condition: string;
  skill: { name: string; sha256: string } | null;
  repeat: number;
  reasoning: Reasoning;
  /** The effort value sent, or null when Default sent none. */
  effort: string | null;
  system: { text: string; sha256: string };
  brief: { sha256: string };
  harness: Harness;
  status: RunStatus;
  ended: RunEnd | null;
  error: { kind: string; status: number | null; message: string; turn: number } | null;
  startedAt: string;
  finishedAt: string | null;
  turns: TurnRecord[];
}

/**
 * One finding, normalised across engines to a WCAG success criterion plus the
 * element it's on. Only "violation" findings are counted. Kept for reading:
 * "review" (the engine couldn't decide), "best-practice" (no criterion), and
 * "out-of-scope" (a failure on a criterion outside WCAG 2.2 A/AA).
 */
export interface Finding {
  engine: EngineId;
  rule: string;
  /** "1.4.3"; null for rules not mapped to a success criterion. */
  criterion: string | null;
  kind: "violation" | "review" | "best-practice" | "out-of-scope";
  /** The element, named the same way for every engine (src/server/audit/element.ts), so engines' findings on it match. */
  element: string;
  /** The engine's own reference to it: axe's selector, IBM's XPath. */
  engineRef: string;
  /** The element's markup, shortened. */
  html: string;
  message: string;
  impact: string | null;
}

/** runs/<run>/audit/<engine>@<version>+<config hash>/turn-N.json: one engine's audit of one page. */
export interface EngineAudit {
  schema: 1;
  engine: EngineId;
  engineVersion: string;
  /** The folder name: engine, version and a hash of its configuration. A new one means a re-audit. */
  fingerprint: string;
  config: unknown;
  turn: number;
  file: string;
  pageSha256: string;
  /** "unavailable": the experiment selected an engine the harness doesn't have yet. */
  status: "ok" | "error" | "unavailable";
  error: string | null;
  viewport: { width: number; height: number } | null;
  /** Addresses outside the page it tried to load, each once; blocked, apart from placeholder images. */
  externalRequests: string[];
  pageErrors: string[];
  findings: Finding[];
  /** HTML_CodeSniffer's "check this manually" notices, counted but not stored. */
  notices?: number;
  auditedAt: string;
  ms: number;
}

/** A turn's audit as the Turn view reads it: the current audit of each selected engine, and the merged count. */
export interface TurnAudit {
  turn: number;
  cell: AuditCell;
  engines: EngineAudit[];
}

// Types shared by the server and the UI. Erasable syntax only: the server
// runs this file directly with Node's type stripping.

export type Status = "draft" | "queued" | "running" | "done";

export type EngineId = "axe" | "htmlcs" | "ibm" | "semantic";

/** The coding agents the harness drives, each its vendor's CLI at default settings. */
export type AgentId = "claude-code" | "codex";

/**
 * What follows each turn's page, for every run in an experiment. "self-review":
 * the model is asked, in Guriţă & Vatavu's (2025) words, what accessibility
 * issues its page has, and its revised page is the turn's page. "audit-tool":
 * the harness audits the page with axe-core and sends the model what it found;
 * the revised page is the turn's page.
 */
export type Feedback = "none" | "self-review" | "audit-tool";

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
  brief: BriefRef | null;
  skills: SkillRef[];
  followups: string[];
  audit: { engines: EngineId[] };
  /** Missing in experiments saved before it existed: read as "none". */
  feedback: Feedback;
  repeats: number;
  /** Runs at once per agent: each agent has its own workers. */
  parallel: number;
  /** False: no no-skill baseline condition, for experiments that only add feedback to a skill. Missing in experiments saved before it existed: read as true. */
  baseline?: boolean;
}

export type RunStatus = "pending" | "running" | "done" | "failed";

/**
 * How a run ended. "complete" ran every turn; the others stopped early and
 * are results, not failures: the model refused, hit its output limit, or
 * replied without a page. "error" means the agent still failed after retries.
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
    brief: { text: string; sourceName: string | null } | null;
    skills: { name: string; text: string }[];
    followups: string[];
    audit: { engines: EngineId[] };
    feedback: Feedback;
    repeats: number;
    parallel: number;
    /** Missing: true. */
    baseline?: boolean;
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

/** The factors of the run sum: models × conditions × repeats = runs, each with the experiment's feedback. */
export interface PlanCounts {
  models: number;
  conditions: number;
  repeats: number;
  runs: number;
  feedback: Feedback;
}

export interface ModelInfo {
  id: string;
  label: string;
}

export interface AgentInfo {
  id: AgentId;
  label: string;
  /** Installed and signed in, so its models can run. */
  signedIn: boolean;
  /** What the CLI says about the sign-in: an email, or "Logged in using ChatGPT". */
  account: string | null;
  /** The CLI's version, or null when it isn't installed. */
  version: string | null;
  models: ModelInfo[];
}

export interface Problem {
  field: string;
  message: string;
}

/** One piece of a model's reply, in the order it was produced. */
export type ResponsePart =
  /** null when the agent hides its reasoning ("omitted"). */
  | { kind: "thinking"; text: string | null }
  /** Prose around the page, if any. */
  | { kind: "text"; text: string }
  /** A tool the agent used: a file edit, a shell command, a read. */
  | { kind: "tool"; name: string; summary: string }
  /** The page the agent left in its workspace, stored as a file in the run folder. */
  | { kind: "code"; language: "html"; file: string; chars: number };

export interface TurnResponse {
  parts: ResponsePart[];
}

export type StopReason = "end" | "max_tokens" | "refusal" | "other";

/** One model exchange inside a turn: the scripted prompt's, or the self-review that follows it. */
export interface Exchange {
  prompt: string;
  response: TurnResponse;
  /** The page file this exchange produced, or null when the reply had none. */
  file: string | null;
  stop: StopReason;
  stopRaw: string;
  usage: { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
  usageRaw: unknown;
  /** 1 when the first attempt succeeded. */
  attempts: number;
  /** What failed before the attempt that succeeded: rate limits waited out, errors retried. */
  retries: { kind: string; message: string }[];
  /** The model the agent says it ran, or the one it was given when it says nothing. */
  servedBy: string;
  /** The agent session this exchange ended on; the next one continues it. */
  session: string;
  /** The command run, prompt left out. */
  request: Record<string, unknown>;
  startedAt: string;
  ms: number;
  /** Files other than index.html in the workspace afterwards. The audit reads index.html only. */
  extraFiles: string[];
  /** Whether index.html differs from the page before this exchange. False when the agent only answered, e.g. asked a question back. */
  pageChanged: boolean;
}

/** One turn: the scripted prompt's exchange, plus the feedback exchange when there is one. Time covers both. */
export interface TurnRecord extends Exchange {
  turn: number;
  /** With feedback: the scripted prompt's page, before feedback (turn-N-draft.html), and the feedback exchange, whose page is the turn's file. */
  draftFile?: string | null;
  review?: Exchange;
  /** Feedback "audit-tool": the harness's axe audit of the draft, as sent to the agent. */
  axeFeedback?: {
    /** sha256 and length of the draft audited. */
    inputSha256: string;
    inputChars: number;
    /** The text the agent was sent. */
    result: string;
    violations: number | null;
    ms: number;
  };
  /** Length of the transcript after this turn; a resume cuts the saved transcript back to it. */
  historyLength: number;
}

export interface Harness {
  node: string;
  /** The agent CLIs' versions on this machine when the run started. */
  cli: Record<string, string | null>;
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
  agent: AgentId;
  /** The model name the CLI was given. */
  sentModel: string;
  condition: string;
  skill: { name: string; sha256: string } | null;
  repeat: number;
  /** The line added to turn 1's message so every turn ends in one auditable file. */
  outputRule: { text: string; sha256: string };
  /** What the agent said about itself on turn 1: CLI version, model, tools, skills, plugins. What "default settings" contained. */
  agentInit: Record<string, unknown> | null;
  /** The run's workspace folder, outside the project. */
  workspace: string;
  brief: { sha256: string };
  /** Where the skill's text went: before the brief in turn 1's message (null for the baseline). */
  skillPlacement: "first-message" | null;
  feedback: Feedback;
  harness: Harness;
  status: RunStatus;
  ended: RunEnd | null;
  error: { kind: string; status: number | null; message: string; turn: number } | null;
  /** Failures this run was retried after, oldest first: it continued from its last saved turn each time. */
  resumedAfter?: { kind: string; status: number | null; message: string; turn: number; failedAt: string | null; retriedAt: string }[];
  startedAt: string;
  finishedAt: string | null;
  /** Sums over the turns so far: wall time and tokens. No cost: the agents run on subscriptions. */
  totals: { ms: number; inputTokens: number; outputTokens: number };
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
  /** This turn's violations compared with the turn before; null for turn 1 or until it's computed. */
  identity: TurnIdentity | null;
  /** Where its violating elements sit on the page at 1280px, from the page snapshot; null until it's taken. */
  layout: PageLayout | null;
}

/** The page's height and its violating elements' boxes, keyed by element path, in page pixels at 1280px wide. */
export interface PageLayout {
  width: number;
  height: number;
  boxes: Record<string, NonNullable<DomNode["box"]>>;
}

/** One element of a rendered page, as the identity matcher sees it. */
export interface DomNode {
  /** The same structural path the engines' findings use (src/server/audit/element.ts). */
  path: string;
  tag: string;
  /** Attributes in name order; class tokens sorted. */
  attrs: [string, string][];
  /** The element's own text (its direct text nodes), whitespace collapsed. */
  text: string;
  /** Its whole visible text, whitespace collapsed, cut to 200 characters. */
  visibleText: string;
  /** Border box in page coordinates at 1280px; null when it has none (head, display: none). */
  box: { x: number; y: number; w: number; h: number } | null;
  /** Index of its parent in `nodes`, -1 for <html>. Nodes are in document order. */
  parent: number;
}

/** runs/<run>/dom/<fingerprint>/turn-N.json: the rendered page's elements, for matching turns. */
export interface DomSnapshot {
  schema: 1;
  fingerprint: string;
  turn: number;
  file: string;
  pageSha256: string;
  status: "ok" | "error";
  error: string | null;
  nodes: DomNode[];
  takenAt: string;
  ms: number;
}

/**
 * A violation compared with the turn before, in SARIF's baselineState terms,
 * with "new" and "absent" split by cause:
 * unchanged — same criterion on the matched element in both turns;
 * new-element — on an element the previous turn didn't have;
 * new-existing — on an element that was there, without this violation (a regression);
 * fixed — the element is still there, the violation isn't;
 * removed — the element went, and the violation with it.
 */
export type ViolationState = "unchanged" | "new-element" | "new-existing" | "fixed" | "removed";

export interface ViolationChange {
  state: ViolationState;
  criterion: string;
  /** The element in this turn; for fixed and removed, in the previous turn. */
  element: string;
  /** Its matched element in the other turn, or null. */
  matched: string | null;
  /**
   * How that element was matched. "identical": its markup came through the turn
   * untouched, so a carried violation persisted; otherwise the element was
   * written again and the violation was reproduced. Null when unmatched.
   * Missing in comparisons saved before it existed.
   */
  matchedHow?: ElementMatch["how"] | null;
  /** The turn this violation first appeared in, following unchanged links back. Equals this turn for new ones. */
  since: number;
}

/** How one element of the previous turn was matched to one of this turn. */
export interface ElementMatch {
  before: string;
  after: string;
  /** "identical": same subtree fingerprint; "container": most of its contents matched; "similar": best similarity pairing. */
  how: "identical" | "container" | "similar";
  /** Similarity score (0–1) for "similar", 1 otherwise. */
  score: number;
}

/** runs/<run>/identity/<fingerprint>/turn-N.json: turn N's violations compared with turn N−1's. */
export interface TurnIdentity {
  schema: 1;
  fingerprint: string;
  config: unknown;
  turn: number;
  status: "ok" | "error";
  error: string | null;
  /** Element counts before and after, and how many of this turn's elements sit in a subtree identical to the turn before. */
  elements: { before: number; after: number; identical: number; matched: number };
  matches: ElementMatch[];
  violations: ViolationChange[];
  /** Edit or rewrite: how much of the previous page's text survived (edit-mode.ts). Missing in comparisons saved before it existed. */
  page?: { retained: number; linesBefore: number; linesAfter: number; mode: "edit" | "rewrite" } | null;
  matchedAt: string;
  ms: number;
}

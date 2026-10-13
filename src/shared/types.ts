// Types shared by the server and the UI. Erasable syntax only: the server
// runs this file directly with Node's type stripping.

export type Status = "draft" | "queued" | "running" | "done";

// Each model runs at this position on its own effort scale. The API value
// it maps to is resolved and recorded per run, so the experiment stores
// only the relative choice.
export type Reasoning = "lowest" | "default" | "highest";

export type EngineId = "axe" | "htmlcs" | "ibm" | "semantic";

export type ProviderId = "anthropic" | "openai";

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

/** experiment.json: one self-describing document per experiment. */
export interface Experiment {
  schema: 1;
  id: string;
  title: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  queuedAt: string | null;
  setup: Setup;
  runs: unknown[];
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
  runCount: number;
  plan: PlanCounts;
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
  envKey: string;
  keySet: boolean;
  /** e.g. "sk-ant-…a41f"; never the key itself. */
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

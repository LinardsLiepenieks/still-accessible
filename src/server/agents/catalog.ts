// The agents and the models each one runs. An agent's models are offered
// only when its CLI is installed and signed in.
//
// Models, checked 2026-11-02: Claude Code's newest Opus and Sonnet; Codex's
// two newest models a ChatGPT sign-in accepts (gpt-6.1-sol and gpt-6-astra
// are refused for ChatGPT accounts).
//
// 2026-12-14: added Haiku 5.5 and GPT-6.2 Sol for the same-tier 2x2 rerun
// (Haiku pairs with Luna on price, Sol with Opus on line-up position).

import type { AgentInfo, ModelInfo } from "../../shared/types.ts";
import { claudeStatus } from "./claude-code.ts";
import { codexStatus } from "./codex.ts";
import type { AgentId } from "./types.ts";

export interface CatalogModel extends ModelInfo {
  /** The name the CLI is given. */
  sendAs: string;
}

interface Agent {
  id: AgentId;
  label: string;
  models: CatalogModel[];
  status: () => { signedIn: boolean; account: string | null; version: string | null };
}

const AGENTS: Agent[] = [
  {
    id: "claude-code",
    label: "Claude Code",
    status: () => claudeStatus(),
    models: [
      { id: "claude-code-opus-5-5", label: "Opus 5.5", sendAs: "claude-opus-5-5" },
      { id: "claude-code-sonnet-5-5", label: "Sonnet 5.5", sendAs: "claude-sonnet-5-5" },
      { id: "claude-code-haiku-5-5", label: "Haiku 5.5", sendAs: "claude-haiku-5-5" },
    ],
  },
  {
    id: "codex",
    label: "Codex CLI",
    status: () => codexStatus(),
    models: [
      { id: "codex-gpt-6-luna", label: "GPT-6 Luna", sendAs: "gpt-6-luna" },
      { id: "codex-gpt-5.6-terra", label: "GPT-5.6 Terra", sendAs: "gpt-5.6-terra" },
      { id: "codex-gpt-6.2-sol", label: "GPT-6.2 Sol", sendAs: "gpt-6.2-sol" },
    ],
  },
];

/** Which agent runs a model id, and its catalogue entry. */
export function findModel(id: string): { agent: AgentId; model: CatalogModel } | null {
  for (const a of AGENTS) {
    const model = a.models.find((m) => m.id === id);
    if (model) return { agent: a.id, model };
  }
  return null;
}

let cache: { at: number; list: AgentInfo[] } | null = null;

/** Every agent with its sign-in status. Cached for a minute: each check starts two CLIs. */
export function listAgents({ fresh = false } = {}): AgentInfo[] {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.list;
  const list = AGENTS.map((a) => {
    const s = a.status();
    return { id: a.id, label: a.label, signedIn: s.signedIn, account: s.account, version: s.version, models: a.models.map((m) => ({ id: m.id, label: m.label })) };
  });
  cache = { at: Date.now(), list };
  return list;
}

/** Model ids whose agent is signed in, i.e. the ones an experiment can run. */
export function availableModels(): Set<string> {
  return new Set(listAgents().flatMap((a) => (a.signedIn ? a.models.map((m) => m.id) : [])));
}

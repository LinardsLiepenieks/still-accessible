// What the runner needs from a coding agent: one turn in a folder, continuing
// a session. Each agent is its vendor's CLI at its default settings; the
// harness only chooses the folder, the model and the message.

import type { AgentId, ResponsePart, StopReason } from "../../shared/types.ts";

export type { AgentId };

export interface AgentTurnRequest {
  /** The model name the CLI is given. */
  model: string;
  /** The run's workspace: the agent works here and leaves index.html behind. */
  dir: string;
  /** The session to continue, or null for the run's first message. */
  session: string | null;
  prompt: string;
}

export interface AgentTurnResult {
  /** The session the turn ended on; the next turn continues it. */
  session: string;
  /** The reply as the UI shows it: thinking, prose and tool use, in order. */
  parts: ResponsePart[];
  /** The agent's final message. */
  text: string;
  /** The CLI's event stream, as it came. Saved to transcript.json. */
  events: unknown[];
  stop: StopReason;
  stopRaw: string;
  usage: { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
  /** True when `usage` is the session's running total so far (Codex on resume), not this turn's. */
  usageIsSessionTotal: boolean;
  usageRaw: unknown;
  /** The session's running cost in USD as the CLI reports it (Claude Code); null when it reports none. */
  sessionCostUsd: number | null;
  /** The model the CLI says it ran, where it says. */
  modelReported: string | null;
  /** What the CLI said about itself at the start: version, tools, skills, plugins. */
  init: Record<string, unknown> | null;
  /** The command run, prompt left out. */
  request: { bin: string; args: string[]; env: Record<string, string> };
}

export type AgentErrorKind = "rate_limit" | "auth" | "server" | "network" | "timeout" | "unknown";

export class AgentError extends Error {
  kind: AgentErrorKind;
  status: number | null;
  constructor(kind: AgentErrorKind, message: string, status: number | null = null) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export interface AgentClient {
  id: AgentId;
  turn(req: AgentTurnRequest): Promise<AgentTurnResult>;
}

/** Sorts a CLI's error text, so the service knows what to wait out and what to retry. */
export function errorOf(message: string): AgentError {
  if (/rate.?limit|usage limit|limit reached|too many requests|429|quota/i.test(message)) return new AgentError("rate_limit", message, 429);
  if (/not logged in|\/login|log ?in again|authenticat|unauthori[sz]ed|invalid api key|401|403/i.test(message)) return new AgentError("auth", message, 401);
  if (/overloaded|529|5\d\d|internal server|server error|service unavailable/i.test(message)) return new AgentError("server", message);
  if (/ECONNRESET|ENOTFOUND|ETIMEDOUT|network|connection|stream disconnected/i.test(message)) return new AgentError("network", message);
  return new AgentError("unknown", message);
}

/** A tool part's summary, cut to something the UI can show in a line or two. */
export const clip = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

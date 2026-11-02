// The agent service: the one place the runner asks for an agent turn. It
// resolves a model id to its agent and retries failed turns: rate limits
// (a subscription's can last hours) are waited out, other errors retried a
// few times. Before every attempt the caller's `reset` puts the workspace
// back as the last confirmed turn left it.

import { findModel } from "./catalog.ts";
import { createClaudeCode } from "./claude-code.ts";
import { createCodex } from "./codex.ts";
import { AgentError, type AgentClient, type AgentId, type AgentTurnResult } from "./types.ts";

export interface TurnInput {
  model: string;
  dir: string;
  session: string | null;
  prompt: string;
  /** Called before every attempt, the first included. */
  reset?: () => void;
}

export interface ServiceTurn extends AgentTurnResult {
  agent: AgentId;
  /** 1 when the first attempt succeeded. */
  attempts: number;
  /** What failed before the attempt that succeeded. */
  retries: { kind: string; message: string }[];
}

interface Options {
  clients?: Partial<Record<AgentId, AgentClient>>;
  /** Attempts per turn for errors other than rate limits, the first included. */
  maxAttempts?: number;
  /** How long to wait on a rate limit before trying again, and for how long in all. */
  rateLimitWaitMs?: number;
  rateLimitMaxMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
}

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export function createAgentService({ clients = {}, maxAttempts = 3, rateLimitWaitMs = 15 * 60_000, rateLimitMaxMs = 24 * 3600_000, sleep = wait, log = (m) => console.log(`[agents] ${m}`) }: Options = {}) {
  const made: Partial<Record<AgentId, AgentClient>> = { ...clients };
  const clientFor = (id: AgentId) => (made[id] ??= id === "claude-code" ? createClaudeCode() : createCodex());

  return {
    async turn(input: TurnInput): Promise<ServiceTurn> {
      const found = findModel(input.model);
      if (!found) throw new AgentError("unknown", `${input.model} isn't in the agent catalogue.`);
      const client = clientFor(found.agent);
      const retries: ServiceTurn["retries"] = [];
      let failures = 0;
      let limited = 0;
      for (let attempt = 1; ; attempt++) {
        input.reset?.();
        try {
          const r = await client.turn({ model: found.model.sendAs, dir: input.dir, session: input.session, prompt: input.prompt });
          return { ...r, agent: found.agent, attempts: attempt, retries };
        } catch (err) {
          const e = err instanceof AgentError ? err : new AgentError("unknown", err instanceof Error ? err.message : String(err));
          retries.push({ kind: e.kind, message: e.message.slice(0, 500) });
          if (e.kind === "rate_limit") {
            if ((limited += rateLimitWaitMs) > rateLimitMaxMs) throw e;
            log(`${input.model}: rate limited, waiting ${Math.round(rateLimitWaitMs / 60_000)} min (${e.message.slice(0, 120)})`);
            await sleep(rateLimitWaitMs);
            continue;
          }
          if (e.kind === "auth" || ++failures >= maxAttempts) throw e;
          log(`${input.model}: ${e.kind}, retrying (${e.message.slice(0, 120)})`);
          await sleep(5000 * 2 ** (failures - 1));
        }
      }
    },
  };
}

export type AgentService = ReturnType<typeof createAgentService>;

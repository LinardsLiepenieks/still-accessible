// Lanes: one slot limit per agent. Every agent turn holds a slot of its
// agent's lane while it runs, so one subscription's limits can't be hit by
// more turns at once than it allows.

import type { AgentId } from "../../shared/types.ts";

/** Each agent runs on one subscription; a few turns at once stay inside its limits. */
const DEFAULT_LANES: Record<AgentId, number> = { "claude-code": 3, codex: 3 };

export class Semaphore {
  #free: number;
  #waiting: (() => void)[] = [];
  constructor(slots: number) {
    this.#free = slots;
  }
  async acquire(): Promise<() => void> {
    if (this.#free > 0) this.#free--;
    else await new Promise<void>((ok) => this.#waiting.push(ok));
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = this.#waiting.shift();
      if (next) next();
      else this.#free++;
    };
  }
}

export function createLanes(sizes: Record<AgentId, number> = DEFAULT_LANES) {
  const lanes = new Map<AgentId, Semaphore>();
  return {
    /** Runs fn while holding one slot of the agent's lane. */
    async with<T>(provider: AgentId, fn: () => Promise<T>): Promise<T> {
      let lane = lanes.get(provider);
      if (!lane) lanes.set(provider, (lane = new Semaphore(sizes[provider] ?? 1)));
      const release = await lane.acquire();
      try {
        return await fn();
      } finally {
        release();
      }
    },
  };
}

export type Lanes = ReturnType<typeof createLanes>;

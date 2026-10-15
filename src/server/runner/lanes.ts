// Lanes: one slot limit per endpoint. Every model request holds a slot of its
// provider's lane while it is in flight, so API providers and (later) a local
// model share one mechanism and differ only in their numbers.

import type { ProviderId } from "../../shared/types.ts";

/**
 * API lanes are bounded by the provider's rate limits; Claude Code by the
 * subscription's. A local model will get 1, so its batching can't vary outputs.
 */
const DEFAULT_LANES: Record<ProviderId, number> = { anthropic: 4, openai: 4, "claude-code": 2 };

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

export function createLanes(sizes: Record<ProviderId, number> = DEFAULT_LANES) {
  const lanes = new Map<ProviderId, Semaphore>();
  return {
    /** Runs fn while holding one slot of the provider's lane. */
    async with<T>(provider: ProviderId, fn: () => Promise<T>): Promise<T> {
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

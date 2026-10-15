// Fetch, then fetch again every few seconds for as long as the answer says
// something is still going on (an experiment queued or running).

import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

export interface Polled<T> {
  /** The latest answer; null until the first one, and again whenever deps change. */
  data: T | null;
  /** The latest failure, cleared by the next success. */
  error: unknown;
  /** Fetch now, e.g. after a save; polling carries on from there if it should. */
  reload: () => Promise<void>;
}

/**
 * Polls `load` while `keepGoing` says so. A failure keeps polling only if the
 * last good answer did, so a missing record doesn't get asked for forever.
 */
export function usePolling<T>(load: () => Promise<T>, keepGoing: (data: T) => boolean, deps: DependencyList, intervalMs = 3000): Polled<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const tick = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: T | null = null;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), intervalMs);
    };
    const run = async () => {
      try {
        const value = await load();
        if (stop) return;
        last = value;
        setData(value);
        setError(null);
        if (keepGoing(value)) schedule();
      } catch (e) {
        if (stop) return;
        setError(e);
        if (last !== null && keepGoing(last)) schedule();
      }
    };
    setData(null);
    setError(null);
    tick.current = run;
    void run();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
    // The caller's deps decide when this is a different thing to poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => tick.current(), []);
  return { data, error, reload };
}

import { useCallback, useState } from "react";

// Which branches of each experiment's run tree are open ("baseline",
// "baseline|claude-opus-5-5"). Shared by the dashboard and the sidebar tree,
// so leaving a page and coming back keeps them as they were. Kept in
// sessionStorage for the tab; the tree works the same without it.

const KEY = "still-accessible.open-branches";

function load(): Map<string, Set<string>> {
  try {
    const raw = sessionStorage.getItem(KEY);
    return new Map(raw ? Object.entries(JSON.parse(raw) as Record<string, string[]>).map(([id, keys]) => [id, new Set(keys)]) : []);
  } catch {
    return new Map();
  }
}

const store = load();

function remember(experimentId: string, open: Set<string>): void {
  store.set(experimentId, open);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...store].map(([id, keys]) => [id, [...keys]]))));
  } catch {
    // Storage blocked: the state still lasts until the page reloads.
  }
}

/** An experiment's open branches; `alsoOpen` opens more on mount, such as the branch holding the run on screen. */
export function useOpenBranches(experimentId: string, alsoOpen: string[] = []) {
  const [open, setOpen] = useState(() => {
    const start = new Set([...(store.get(experimentId) ?? []), ...alsoOpen]);
    remember(experimentId, start);
    return start;
  });
  const toggle = useCallback(
    (k: string) =>
      setOpen((o) => {
        const next = new Set(o);
        if (!next.delete(k)) next.add(k);
        remember(experimentId, next);
        return next;
      }),
    [experimentId],
  );
  return { open, toggle };
}

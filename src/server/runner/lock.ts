// One runner per data folder. The dev server and `npm start` can both be up;
// only the process holding runner.lock runs experiments, so no run is ever
// written by two processes. A lock whose process has died is taken over.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** True when this process holds the lock (now or already). */
export function acquireRunnerLock(dataDir: string): boolean {
  const file = join(dataDir, "runner.lock");
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, "utf8").trim());
    if (pid === process.pid) return true;
    if (pid && alive(pid)) return false;
  }
  mkdirSync(dataDir, { recursive: true });
  try {
    // "wx" fails if another process created it in the meantime.
    rmSync(file, { force: true });
    writeFileSync(file, String(process.pid), { flag: "wx" });
  } catch {
    return false;
  }
  process.once("exit", () => {
    try {
      if (Number(readFileSync(file, "utf8")) === process.pid) rmSync(file);
    } catch {}
  });
  return true;
}

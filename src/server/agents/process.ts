// Runs an agent CLI once and collects its JSON Lines output.

import { spawn } from "node:child_process";
import { AgentError } from "./types.ts";

/** A turn longer than this is killed and retried. */
export const TURN_TIMEOUT_MS = 20 * 60_000;

export interface Spawned {
  events: Record<string, unknown>[];
  stderr: string;
  code: number | null;
}

/** Runs `bin args` in `cwd` with stdin closed, parsing each stdout line as JSON (others are dropped). */
export function runJsonLines(bin: string, args: string[], { cwd, env, timeoutMs = TURN_TIMEOUT_MS, stdin }: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs?: number; stdin?: string }): Promise<Spawned> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
    const events: Record<string, unknown>[] = [];
    let buffer = "";
    let stderr = "";
    let timedOut = false;
    const push = (line: string) => {
      if (!line.trim()) return;
      try {
        events.push(JSON.parse(line) as Record<string, unknown>);
      } catch {
        // Not JSON: a log line.
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      buffer += chunk;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        push(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr = (stderr + chunk).slice(-8000)));
    child.on("error", (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(err.code === "ENOENT" ? new AgentError("auth", `\`${bin}\` isn't installed: it isn't on the PATH.`) : new AgentError("unknown", err.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      push(buffer);
      if (timedOut) reject(new AgentError("timeout", `${bin} took longer than ${Math.round(timeoutMs / 60_000)} minutes and was stopped.`));
      else resolve({ events, stderr, code });
    });
    child.stdin.end(stdin ?? "");
  });
}

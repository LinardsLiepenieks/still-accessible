// Codex CLI as an agent: `codex exec` on the user's ChatGPT sign-in, at its
// default instructions and coding tools (plugins, skills, browser and computer
// use, web search off: OFF_FEATURES, OFF_CONFIG). It runs with a Codex home of its
// own, holding only a link to the sign-in, so the user's config, plugins,
// memories and AGENTS.md stay out. Its workspace-write sandbox lets it edit
// files and run commands in the run's folder, with the network off.
//
// A follow-up resumes the thread. Codex has no fork on resume, so a turn that
// dies half-way can leave its partial exchange in the thread; the runner
// records the retry on the turn.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ResponsePart } from "../../shared/types.ts";
import { runJsonLines } from "./process.ts";
import { AgentError, clip, errorOf, type AgentClient, type AgentTurnRequest, type AgentTurnResult } from "./types.ts";

export const CODEX_BIN = "codex";

/** The harness's own Codex home. Never inside the project or the Drive mirror. */
export const CODEX_HOME = process.env.SA_CODEX_HOME ?? join(homedir(), ".still-accessible-agents", "codex-home");

/** Makes the Codex home: empty but for a link to the user's sign-in, so a token refresh writes back to it. */
export function ensureCodexHome(home = CODEX_HOME, auth = join(homedir(), ".codex", "auth.json")): string {
  mkdirSync(home, { recursive: true });
  const link = join(home, "auth.json");
  let current: string | null = null;
  try {
    current = readlinkSync(link);
  } catch {
    current = null;
  }
  if (current !== auth) {
    if (existsSync(link) || current !== null) unlinkSync(link);
    symlinkSync(auth, link);
  }
  return home;
}

export function codexEnv(home = CODEX_HOME): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, CODEX_HOME: home };
  delete env.OPENAI_API_KEY;
  return env;
}

/**
 * Codex features switched off: plugins, apps, skills, the browser, computer
 * use and image generation. What is left is the coding agent: the shell, file
 * edits and its own reasoning. The only skill a run has is the condition's.
 */
export const OFF_FEATURES = ["plugins", "apps", "remote_plugin", "plugin_discovery_prefetch", "skill_search", "skill_mcp_dependency_install", "tool_suggest", "browser_use", "browser_use_external", "browser_use_full_cdp_access", "in_app_browser", "computer_use", "image_generation"];

/** Web search runs on OpenAI's side, past the sandbox's network block, so it is switched off here; and the bundled skills. --strict-config rejects a key this version doesn't know. */
const OFF_CONFIG = ["--strict-config", "-c", 'web_search="disabled"', "-c", "skills.bundled.enabled=false"];

export function codexArgs(model: string, session: string | null): string[] {
  const off = [...OFF_CONFIG, ...OFF_FEATURES.flatMap((f) => ["--disable", f])];
  return session
    ? ["exec", "resume", session, "--json", "--skip-git-repo-check", "-m", model, "-c", 'sandbox_mode="workspace-write"', ...off, "-"]
    : ["exec", "--json", "--skip-git-repo-check", "-m", model, "-s", "workspace-write", ...off, "-"];
}

type Item = { type?: string; text?: string; command?: string; aggregated_output?: string; exit_code?: number | null; changes?: { path?: string; kind?: string }[]; message?: string };

export function codexParts(events: Record<string, unknown>[]): ResponsePart[] {
  return events
    .filter((e) => e.type === "item.completed")
    .map((e) => (e.item ?? {}) as Item)
    .flatMap((it): ResponsePart[] => {
      if (it.type === "reasoning") return [{ kind: "thinking", text: it.text ?? null }];
      if (it.type === "agent_message" && it.text) return [{ kind: "text", text: it.text }];
      if (it.type === "command_execution") return [{ kind: "tool", name: "shell", summary: clip(`${it.command ?? ""}${it.exit_code ? ` (exit ${it.exit_code})` : ""}`) }];
      if (it.type === "file_change") return [{ kind: "tool", name: "edit", summary: clip((it.changes ?? []).map((c) => `${c.kind ?? "change"} ${c.path ?? ""}`).join(", ")) }];
      if (it.type === "error" && it.message) return [{ kind: "tool", name: "warning", summary: clip(it.message) }];
      return [];
    });
}

function codexVersion(bin: string): string | null {
  try {
    return execFileSync(bin, ["--version"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }).trim().split(/\s/).at(-1) || null;
  } catch {
    return null;
  }
}

export function codexStatus(bin = CODEX_BIN): { signedIn: boolean; account: string | null; version: string | null } {
  const version = codexVersion(bin);
  if (version === null) return { signedIn: false, account: null, version };
  // `codex login status` writes to stderr.
  const r = spawnSync(bin, ["login", "status"], { env: codexEnv(ensureCodexHome()), encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"] });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  const signedIn = r.status === 0 && /logged in/i.test(out) && !/not logged in/i.test(out);
  return { signedIn, account: signedIn ? out.split("\n").at(-1) ?? null : null, version };
}

export function createCodex({ bin = CODEX_BIN, home }: { bin?: string; home?: string } = {}): AgentClient {
  let version: string | null | undefined;
  return {
    id: "codex",
    async turn(req: AgentTurnRequest): Promise<AgentTurnResult> {
      const h = home ?? ensureCodexHome();
      const args = codexArgs(req.model, req.session);
      // "-" reads the prompt from stdin, so its length and leading characters never matter.
      const { events, stderr, code } = await runJsonLines(bin, args, { cwd: req.dir, env: codexEnv(h), stdin: req.prompt });
      const failed = events.find((e) => e.type === "turn.failed") as { error?: { message?: string } } | undefined;
      if (failed) throw errorOf(failed.error?.message ?? "Codex reported the turn failed.");
      const done = events.findLast((e) => e.type === "turn.completed") as { usage?: { input_tokens?: number; cached_input_tokens?: number; output_tokens?: number; reasoning_output_tokens?: number } } | undefined;
      if (!done) {
        const err = events.findLast((e) => e.type === "error") as { message?: string } | undefined;
        throw errorOf(err?.message ?? (stderr.trim().split("\n").slice(-5).join("\n") || `codex exited with code ${code} and no completed turn.`));
      }
      const thread = (events.find((e) => e.type === "thread.started") as { thread_id?: string } | undefined)?.thread_id ?? req.session;
      if (!thread) throw new AgentError("unknown", "codex returned no thread id.");
      const parts = codexParts(events);
      const text = parts.findLast((p) => p.kind === "text");
      const u = done.usage ?? {};
      return {
        session: thread,
        parts,
        text: text && text.kind === "text" ? text.text : "",
        events,
        stop: "end",
        stopRaw: "turn.completed",
        // input_tokens already includes the cached part. A resumed thread reports its totals so far.
        usageIsSessionTotal: true,
        usage: { inputTokens: u.input_tokens ?? 0, outputTokens: u.output_tokens ?? 0, reasoningTokens: u.reasoning_output_tokens ?? null },
        usageRaw: done.usage ?? null,
        modelReported: null,
        init: { version: (version ??= codexVersion(bin)), home: h },
        request: { bin, args, env: { CODEX_HOME: h } },
      };
    },
  };
}

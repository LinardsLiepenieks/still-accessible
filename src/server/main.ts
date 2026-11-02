// The app: the built UI (app/dist) plus the API, on 127.0.0.1 only.
//
//   npm run build && npm start   → http://127.0.0.1:4310

import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { createApi, createPages } from "./api.ts";
import { createAuditor } from "./audit/worker.ts";
import { createAgentService } from "./agents/service.ts";
import { acquireRunnerLock } from "./runner/lock.ts";
import { createRunner, type Runner } from "./runner/runner.ts";
import { createStore, type Store } from "./storage.ts";

export const ROOT = resolve(import.meta.dirname, "../..");

export function paths(root = ROOT) {
  return {
    data: process.env.SA_DATA_DIR ?? join(root, ".still-accessible"),
    dist: join(root, "app/dist"),
  };
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const runners = new Map<string, Runner>();

/**
 * The runner for this data folder, started once per process (Vite may load
 * the server code again on a config change) and only in the process holding
 * the folder's lock. It also looks for work every few seconds, so an
 * experiment queued from another process's UI still gets picked up. The audit
 * queue starts with it: woken after every turn, and on start-up for pages
 * that are missing an audit.
 */
export function startRunner(store: Store, p = paths()): Runner | null {
  const existing = runners.get(p.data);
  if (existing) return existing;
  if (!acquireRunnerLock(p.data)) {
    console.log("[runner] another process is running experiments for this folder; this one only serves the UI.");
    return null;
  }
  const auditor = createAuditor({ store });
  const runner = createRunner({ store, agents: createAgentService(), onTurn: () => void auditor.kick() });
  runners.set(p.data, runner);
  void runner.kick();
  void auditor.kick();
  setInterval(() => void runner.kick(), 5000).unref();
  return runner;
}

export function startApp(port = 0, { runner = true, available }: { runner?: boolean; available?: () => Set<string> } = {}): Promise<{ server: Server; url: string }> {
  const p = paths();
  const store = createStore(p.data);
  const r = runner ? startRunner(store, p) : null;
  const api = createApi(store, { onQueued: () => void r?.kick(), ...(available ? { available } : {}) });
  const pages = createPages(store);
  const server = createServer(async (req, res) => {
    if (await api(req, res)) return;
    if (pages(req, res)) return;
    // Static files from the build; any other path is a client-side route.
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    } catch {
      res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      return res.end("Bad request.");
    }
    let file = normalize(join(p.dist, path));
    if (!file.startsWith(p.dist) || !existsSync(file) || !statSync(file).isFile()) file = join(p.dist, "index.html");
    if (!existsSync(file)) {
      res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
      return res.end("The UI isn't built yet. Run `npm run build`, or use `npm run dev`.");
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) =>
    server.listen(port, "127.0.0.1", () => ok({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })),
  );
}

if (import.meta.main) {
  const { url } = await startApp(Number(process.env.PORT ?? 4310));
  console.log(`still accessible? → ${url}`);
}

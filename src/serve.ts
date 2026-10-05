// Static file server for the gallery and the generated pages.
//
//   npm run serve            → http://localhost:4173
//
// GET /api/runs lists runs/<run>/<brief>/ with their turn files, so the
// gallery needs no build step. Also imported by audit.ts.

import { createServer, type Server } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import type { AddressInfo } from "node:net";

const ROOT = resolve(import.meta.dirname, "..");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

export function listRuns() {
  const runsDir = join(ROOT, "runs");
  if (!existsSync(runsDir)) return [];
  const dirs = (p: string) => readdirSync(p).filter((d) => statSync(join(p, d)).isDirectory()).sort();
  return dirs(runsDir)
    .reverse()
    .map((run) => ({
      run,
      briefs: dirs(join(runsDir, run)).map((brief) => {
        const files = readdirSync(join(runsDir, run, brief));
        const turns = files
          .flatMap((f) => {
            const m = f.match(/^turn-(\d+)\.html$/);
            return m ? [Number(m[1])] : [];
          })
          .sort((a, b) => a - b)
          .map((n) => ({ turn: n, audited: files.includes(`turn-${n}.audit.json`) }));
        return { brief, turns };
      }),
    }));
}

export function startServer(port = 0): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    if (path === "/api/runs") {
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      return res.end(JSON.stringify(listRuns()));
    }
    const file = normalize(join(ROOT, path === "/" ? "gallery/index.html" : path));
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      return res.end("not found");
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise((ok) =>
    server.listen(port, "127.0.0.1", () => ok({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })),
  );
}

if (import.meta.main) {
  const { url } = await startServer(Number(process.env.PORT ?? 4173));
  console.log(`gallery → ${url}`);
}

// The app: the built UI (app/dist) plus the API, on 127.0.0.1 only.
//
//   npm run build && npm start   → http://127.0.0.1:4310

import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { createApi } from "./api.ts";
import { createStore } from "./storage.ts";

export const ROOT = resolve(import.meta.dirname, "../..");

export function paths(root = ROOT) {
  return {
    data: process.env.SA_DATA_DIR ?? join(root, ".still-accessible"),
    env: process.env.SA_ENV_FILE ?? join(root, ".env"),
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

export function startApp(port = 0): Promise<{ server: Server; url: string }> {
  const p = paths();
  const api = createApi(createStore(p.data), p.env);
  const server = createServer(async (req, res) => {
    if (await api(req, res)) return;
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

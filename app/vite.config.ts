import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");

// `npm run dev`: mount the real API inside Vite's dev server, so one command
// runs both. The server code is loaded by Node itself (type stripping), not
// bundled into this config.
function api(): Plugin {
  return {
    name: "still-accessible-api",
    async configureServer(server) {
      const at = (p: string) => pathToFileURL(resolve(ROOT, p)).href;
      const { createApi } = await import(/* @vite-ignore */ at("src/server/api.ts"));
      const { createStore } = await import(/* @vite-ignore */ at("src/server/storage.ts"));
      const { paths } = await import(/* @vite-ignore */ at("src/server/main.ts"));
      const p = paths();
      const handle = createApi(createStore(p.data), p.env);
      server.middlewares.use((req, res, next) => {
        handle(req, res).then((done: boolean) => done || next(), next);
      });
    },
  };
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), api()],
  server: { host: "127.0.0.1", port: 5173 },
  build: { outDir: "dist", emptyOutDir: true },
});

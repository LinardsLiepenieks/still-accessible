// The JSON API the UI talks to. Mounted by main.ts (built app) and by the
// Vite dev server (npm run dev).

import type { IncomingMessage, ServerResponse } from "node:http";
import type { DraftInput, EngineId, Reasoning } from "../shared/types.ts";
import { preflight } from "../shared/plan.ts";
import { setEnvVar } from "./env.ts";
import { createModelService, type ModelService } from "./models/service.ts";
import { availableModels, envKeyOf, isProvider, listProviders } from "./providers.ts";
import { StorageError, type Store } from "./storage.ts";

// Another website can't add a custom header to a request without the
// browser asking first (a CORS preflight, which we never approve), so
// requiring one blocks cross-site requests to this local server.
export const API_HEADER = "x-still-accessible";

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
const ENGINES: EngineId[] = ["axe", "htmlcs", "ibm", "semantic"];
const REASONING: Reasoning[] = ["lowest", "default", "highest"];

class BadRequest extends Error {}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 5_000_000) throw new BadRequest("Request too large.");
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "null");
  } catch {
    throw new BadRequest("Body is not JSON.");
  }
}

/** Checks the shape of a Save draft / Run body. Content checks are preflight's job. */
function parseDraft(body: unknown): DraftInput {
  const b = body as DraftInput;
  const s = b?.setup;
  const strings = (x: unknown) => Array.isArray(x) && x.every((v) => typeof v === "string");
  const count = (x: unknown) => Number.isSafeInteger(x) && (x as number) >= 0;
  const ok =
    b &&
    typeof b.title === "string" &&
    s &&
    strings(s.models) &&
    REASONING.includes(s.reasoning) &&
    (s.brief === null || (typeof s.brief?.text === "string" && (s.brief.sourceName === null || typeof s.brief.sourceName === "string"))) &&
    Array.isArray(s.skills) &&
    s.skills.every((k) => typeof k?.name === "string" && typeof k?.text === "string") &&
    strings(s.followups) &&
    Array.isArray(s.audit?.engines) &&
    s.audit.engines.every((e) => ENGINES.includes(e)) &&
    typeof s.audit.withAndWithoutTools === "boolean" &&
    count(s.repeats) &&
    count(s.parallel);
  if (!ok) throw new BadRequest("Malformed experiment.");
  return b;
}

export function createApi(store: Store, envPath: string, models: ModelService = createModelService({ envPath })) {
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? "/", "http://x");
    if (!url.pathname.startsWith("/api/")) return false;

    if (!LOCAL_HOST.test(req.headers.host ?? "") || req.headers[API_HEADER] !== "1") {
      send(res, 403, { error: "Forbidden." });
      return true;
    }

    const parts = url.pathname.split("/").filter(Boolean).slice(1); // drop "api"
    const method = req.method ?? "GET";
    try {
      if (parts[0] === "experiments") {
        const id = parts[1];
        if (!id && method === "GET") return send(res, 200, store.list()), true;
        if (!id && method === "POST") return send(res, 201, store.create(parseDraft(await readJson(req)))), true;
        if (id && !parts[2] && method === "GET") return send(res, 200, store.get(id)), true;
        if (id && !parts[2] && method === "PUT") return send(res, 200, store.update(id, parseDraft(await readJson(req)))), true;
        if (id && !parts[2] && method === "DELETE") return store.remove(id), send(res, 204, undefined), true;
        if (id && parts[2] === "queue" && method === "POST") {
          // Save what's in the form, then check it, then freeze it.
          const draft = parseDraft(await readJson(req));
          const problems = preflight(draft, availableModels(envPath));
          if (problems.length) return send(res, 422, { error: "Not ready to run.", problems }), true;
          store.update(id, draft);
          return send(res, 200, store.queue(id)), true;
        }
      }
      if (parts[0] === "providers") {
        if (!parts[1] && method === "GET") return send(res, 200, listProviders(envPath)), true;
        if (parts[1] && parts[2] === "check" && method === "GET") {
          if (!isProvider(parts[1])) return send(res, 404, { error: "No such provider." }), true;
          return send(res, 200, await models.checkKey(parts[1])), true;
        }
        if (parts[1] && parts[2] === "key" && method === "PUT") {
          if (!isProvider(parts[1])) return send(res, 404, { error: "No such provider." }), true;
          const body = (await readJson(req)) as { key?: unknown };
          if (typeof body?.key !== "string" || /[\r\n]/.test(body.key)) throw new BadRequest("Key must be a single line.");
          setEnvVar(envPath, envKeyOf(parts[1]), body.key.trim());
          return send(res, 200, listProviders(envPath).find((p) => p.id === parts[1])), true;
        }
      }
      send(res, 404, { error: "Not found." });
    } catch (err) {
      if (err instanceof StorageError) send(res, err.status, { error: err.message });
      else if (err instanceof BadRequest) send(res, 400, { error: err.message });
      else {
        console.error(err);
        send(res, 500, { error: "Server error." });
      }
    }
    return true;
  };
}

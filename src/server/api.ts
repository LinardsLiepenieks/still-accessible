// The JSON API the UI talks to. Mounted by main.ts (built app) and by the
// Vite dev server (npm run dev).

import type { IncomingMessage, ServerResponse } from "node:http";
import type { DraftInput, EngineId, Feedback, Reasoning } from "../shared/types.ts";
import { preflight } from "../shared/plan.ts";
import { setEnvVar } from "./env.ts";
import { turnAudits } from "./audit/summarize.ts";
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
const FEEDBACK: Feedback[] = ["none", "self-review", "audit-tool"];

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
    FEEDBACK.includes(s.feedback) &&
    count(s.repeats) &&
    count(s.parallel);
  if (!ok) throw new BadRequest("Malformed experiment.");
  return b;
}

interface ApiOptions {
  models?: ModelService;
  /** Called after an experiment is queued, so the runner picks it up straight away. */
  onQueued?: () => void;
}

export function createApi(store: Store, envPath: string, { models = createModelService({ envPath }), onQueued }: ApiOptions = {}) {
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
        if (id && parts[2] === "runs" && parts[3] && !parts[4] && method === "GET") return send(res, 200, store.readRun(id, parts[3])), true;
        if (id && parts[2] === "runs" && parts[3] && parts[4] === "audit" && !parts[5] && method === "GET") return send(res, 200, turnAudits(store, id, parts[3])), true;
        if (id && parts[2] === "queue" && method === "POST") {
          // Save what's in the form, then check it, then freeze it.
          const draft = parseDraft(await readJson(req));
          const problems = preflight(draft, availableModels(envPath));
          if (problems.length) return send(res, 422, { error: "Not ready to run.", problems }), true;
          store.update(id, draft);
          const queued = store.queue(id);
          onQueued?.();
          return send(res, 200, queued), true;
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
          const envKey = envKeyOf(parts[1]);
          if (!envKey) throw new BadRequest("This provider has no API key.");
          setEnvVar(envPath, envKey, body.key.trim());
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

/**
 * A generated page, for the run view's iframe: /pages/<experiment>/<run>/turn-N.html.
 * Outside /api because an iframe can't send our header. The CSP sandbox gives
 * the page an origin of its own, so its scripts can't call the app's API, and
 * blocks all network except the placeholder images the format rules ask for.
 * X-Frame-Options keeps any other website from framing it.
 */
const PAGE_CSP =
  "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https://placehold.co; font-src data:; media-src data:";

export function createPages(store: Store) {
  return function handle(req: IncomingMessage, res: ServerResponse): boolean {
    const url = new URL(req.url ?? "/", "http://x");
    if (!url.pathname.startsWith("/pages/")) return false;
    const parts = url.pathname.split("/").filter(Boolean);
    const notFound = () => (res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }), res.end("Not found."), true);
    if (!LOCAL_HOST.test(req.headers.host ?? "") || req.method !== "GET") return (res.writeHead(403), res.end(), true);
    if (parts.length !== 4) return notFound();
    let html: string | null;
    try {
      html = store.readPage(decodeURIComponent(parts[1]), decodeURIComponent(parts[2]), decodeURIComponent(parts[3]));
    } catch {
      return notFound();
    }
    if (html === null) return notFound();
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": PAGE_CSP,
      "x-frame-options": "SAMEORIGIN",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
    });
    res.end(html);
    return true;
  };
}

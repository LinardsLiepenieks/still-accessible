// Every API call carries the header the server requires (see src/server/api.ts).

import type { DraftInput, Experiment, ExperimentSummary, ExperimentView, KeyCheck, Problem, ProviderId, ProviderInfo, RunRecord, TurnAudit } from "../../../src/shared/types.ts";

export class ApiError extends Error {
  status: number;
  problems: Problem[];
  constructor(status: number, message: string, problems: Problem[] = []) {
    super(message);
    this.status = status;
    this.problems = problems;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "x-still-accessible": "1", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText, data.problems);
  return data as T;
}

export const api = {
  experiments: () => call<ExperimentSummary[]>("GET", "/experiments"),
  experiment: (id: string) => call<ExperimentView>("GET", `/experiments/${id}`),
  create: (d: DraftInput) => call<Experiment>("POST", "/experiments", d),
  save: (id: string, d: DraftInput) => call<Experiment>("PUT", `/experiments/${id}`, d),
  queue: (id: string, d: DraftInput) => call<Experiment>("POST", `/experiments/${id}/queue`, d),
  remove: (id: string) => call<void>("DELETE", `/experiments/${id}`),
  run: (id: string, runId: string) => call<RunRecord>("GET", `/experiments/${id}/runs/${encodeURIComponent(runId)}`),
  runAudit: (id: string, runId: string) => call<TurnAudit[]>("GET", `/experiments/${id}/runs/${encodeURIComponent(runId)}/audit`),
  providers: () => call<ProviderInfo[]>("GET", "/providers"),
  setKey: (provider: ProviderId, key: string) => call<ProviderInfo>("PUT", `/providers/${provider}/key`, { key }),
  checkKey: (provider: ProviderId) => call<KeyCheck>("GET", `/providers/${provider}/check`),
};

/** Where a turn's page is served, sandboxed, for an iframe. */
export const pageUrl = (id: string, runId: string, file: string) => `/pages/${id}/${encodeURIComponent(runId)}/${file}`;

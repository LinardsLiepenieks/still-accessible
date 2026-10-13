// The one interface every provider client implements. The service talks to
// this; nothing above the service knows which provider it's talking to.

import type { ProviderId } from "../../shared/types.ts";

/**
 * A conversation in the provider's own format (Anthropic messages, OpenAI
 * input items). Opaque above the client: the runner saves it and passes it
 * back, and only the client that made it reads it.
 */
export type History = unknown[];

export interface TurnRequest {
  model: string;
  system: string;
  history: History;
  /** This turn's user message: the brief on turn 1, then a follow-up. */
  prompt: string;
  /** The API's effort value, or null to send none and get the provider's default. */
  effort: string | null;
  maxOutputTokens: number;
}

export type StopReason = "end" | "max_tokens" | "refusal" | "other";

export interface TurnResult {
  /** The history with this turn's user message and the model's raw output appended, unchanged. */
  history: History;
  /** The model's visible text, all text blocks joined. */
  text: string;
  stop: StopReason;
  /** The provider's own stop value, e.g. "end_turn" or "incomplete: max_output_tokens". */
  stopRaw: string;
  usage: { inputTokens: number; outputTokens: number; reasoningTokens: number | null };
  /** The provider's usage object as it came. */
  usageRaw: unknown;
  /** Every parameter sent except the conversation itself, for meta.json. */
  request: Record<string, unknown>;
  /** The model id the provider says served the turn. */
  servedBy: string;
}

/** Errors from a provider, sorted so the service can decide what to retry. */
export type ModelErrorKind = "auth" | "bad_request" | "not_found" | "rate_limit" | "server" | "network" | "unknown";

export class ModelError extends Error {
  kind: ModelErrorKind;
  status: number | null;
  constructor(kind: ModelErrorKind, message: string, status: number | null = null) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
  get retryable(): boolean {
    return this.kind === "rate_limit" || this.kind === "server" || this.kind === "network";
  }
}

export interface ModelClient {
  provider: ProviderId;
  /** Model ids the key can use. Throws ModelError ("auth" for a bad key). */
  listModels(): Promise<string[]>;
  /** One request, no retries. Throws ModelError. */
  generateTurn(req: TurnRequest): Promise<TurnResult>;
}

export type ClientFactory = (provider: ProviderId, apiKey: string) => ModelClient;

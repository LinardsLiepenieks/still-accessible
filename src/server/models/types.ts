// The one interface every provider client implements. The service talks to
// this; nothing above the service knows which provider it's talking to.

import { createHash } from "node:crypto";
import type { ProviderId, ResponsePart, StopReason, ToolCall } from "../../shared/types.ts";

export type { StopReason };

/** A reply as a client sees it: thinking and text, in order. The runner cuts the page out into a code part. */
export type ClientPart = Exclude<ResponsePart, { kind: "code" }>;

/**
 * A conversation in the provider's own format (Anthropic messages, OpenAI
 * input items). Opaque above the client: the runner saves it and passes it
 * back, and only the client that made it reads it.
 */
export type History = unknown[];

/** A tool the model may call during a turn; the client runs the calls and returns the results to the model. */
export interface Tool {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required: string[] };
  run(input: unknown): Promise<{ text: string; isError: boolean; violations: number | null }>;
}

const htmlOf = (input: unknown) => {
  const html = (input as { html?: unknown } | null)?.html;
  return typeof html === "string" ? html : "";
};

/** A tool call as recorded: the HTML sent is kept as its hash and length, not inline. */
export function toolCallOf(step: number, name: string, input: unknown, r: { text: string; isError: boolean; violations: number | null }, ms: number | null): ToolCall {
  return { step, name, inputSha256: createHash("sha256").update(htmlOf(input)).digest("hex"), inputChars: htmlOf(input).length, result: r.text, isError: r.isError, violations: r.violations, ms };
}

/** Most model requests one turn may make while using a tool; the last is made with tools switched off, so it must answer. */
export const MAX_TOOL_STEPS = 8;

export interface TurnRequest {
  model: string;
  system: string;
  history: History;
  /** This turn's user message: the brief on turn 1, then a follow-up. */
  prompt: string;
  /** The API's effort value, or null to send none and get the provider's default. */
  effort: string | null;
  maxOutputTokens: number;
  /** The tool this turn may call, if any. */
  tool?: Tool;
}

export interface TurnResult {
  /** The history with this turn's user message and the model's raw output appended, unchanged. */
  history: History;
  /** The model's visible text, all text blocks joined. */
  text: string;
  /** The reply's thinking and text, in the order produced. */
  parts: ClientPart[];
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
  /** Every tool call the model made, in order; absent when the turn had no tool. */
  toolCalls?: ToolCall[];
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

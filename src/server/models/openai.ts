// OpenAI Responses API. Nothing is stored on OpenAI's side (store: false), so
// every turn sends the whole conversation, and the response's output items,
// reasoning items included, are appended unchanged for the next turn.

import OpenAI from "openai";
import { ModelError, type ClientPart, type ModelClient, type StopReason, type TurnRequest, type TurnResult } from "./types.ts";

type Item = OpenAI.Responses.ResponseInputItem;

function toModelError(err: unknown): ModelError {
  if (err instanceof OpenAI.AuthenticationError || err instanceof OpenAI.PermissionDeniedError) return new ModelError("auth", err.message, err.status);
  if (err instanceof OpenAI.NotFoundError) return new ModelError("not_found", err.message, err.status);
  if (err instanceof OpenAI.RateLimitError) return new ModelError("rate_limit", err.message, err.status);
  if (err instanceof OpenAI.BadRequestError) return new ModelError("bad_request", err.message, err.status);
  if (err instanceof OpenAI.APIConnectionError) return new ModelError("network", err.message);
  if (err instanceof OpenAI.APIError) return new ModelError(err.status && err.status >= 500 ? "server" : "unknown", err.message, err.status ?? null);
  return new ModelError("unknown", err instanceof Error ? err.message : String(err));
}

/** Reasoning items carry a summary only when one was asked for; without it the reasoning is hidden. */
export function openaiParts(output: OpenAI.Responses.ResponseOutputItem[]): ClientPart[] {
  return output.flatMap((o): ClientPart[] => {
    if (o.type === "reasoning") return [{ kind: "thinking", text: o.summary.map((s) => s.text).join("\n\n") || null }];
    if (o.type === "message") return o.content.flatMap((c): ClientPart[] => (c.type === "output_text" ? [{ kind: "text", text: c.text }] : [{ kind: "text", text: c.refusal }]));
    return [];
  });
}

function stopOf(r: OpenAI.Responses.Response): { stop: StopReason; raw: string } {
  const refused = r.output.some((o) => o.type === "message" && o.content.some((c) => c.type === "refusal"));
  if (refused) return { stop: "refusal", raw: `${r.status}: refusal` };
  if (r.status === "completed") return { stop: "end", raw: "completed" };
  const why = r.incomplete_details?.reason ?? "unknown";
  return { stop: why === "max_output_tokens" ? "max_tokens" : why === "content_filter" ? "refusal" : "other", raw: `${r.status}: ${why}` };
}

export function createOpenAIClient(apiKey: string): ModelClient {
  // Retries happen in the service, where they are counted, so the SDK makes one attempt.
  const client = new OpenAI({ apiKey, maxRetries: 0 });

  return {
    provider: "openai",

    async listModels() {
      try {
        const ids: string[] = [];
        for await (const m of client.models.list()) ids.push(m.id);
        return ids;
      } catch (err) {
        throw toModelError(err);
      }
    },

    async generateTurn(req: TurnRequest): Promise<TurnResult> {
      const input: Item[] = [...(req.history as Item[]), { role: "user", content: req.prompt }];
      // No max_output_tokens: the model's own limit applies.
      const request = {
        model: req.model,
        instructions: req.system,
        store: false,
        ...(req.effort ? { reasoning: { effort: req.effort as OpenAI.ReasoningEffort } } : {}),
      };
      try {
        const response = await client.responses.stream({ ...request, input }).finalResponse();
        const { stop, raw } = stopOf(response);
        const u = response.usage;
        return {
          history: [...input, ...(response.output as Item[])],
          text: response.output_text,
          parts: openaiParts(response.output),
          stop,
          stopRaw: raw,
          usage: { inputTokens: u?.input_tokens ?? 0, outputTokens: u?.output_tokens ?? 0, reasoningTokens: u?.output_tokens_details?.reasoning_tokens ?? null },
          usageRaw: u ?? null,
          request,
          servedBy: response.model,
        };
      } catch (err) {
        throw toModelError(err);
      }
    },
  };
}

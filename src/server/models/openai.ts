// OpenAI Responses API. Nothing is stored on OpenAI's side (store: false), so
// every turn sends the whole conversation, and the response's output items,
// reasoning items included, are appended unchanged for the next turn.

import OpenAI from "openai";
import type { ToolCall } from "../../shared/types.ts";
import { MAX_TOOL_STEPS, ModelError, toolCallOf, type ClientPart, type ModelClient, type StopReason, type TurnRequest, type TurnResult } from "./types.ts";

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
      const tools = req.tool ? [{ type: "function" as const, name: req.tool.name, description: req.tool.description, parameters: req.tool.inputSchema, strict: false }] : undefined;
      // No max_output_tokens: the model's own limit applies.
      const request = {
        model: req.model,
        instructions: req.system,
        store: false,
        ...(req.effort ? { reasoning: { effort: req.effort as OpenAI.ReasoningEffort } } : {}),
        ...(tools ? { tools } : {}),
      };
      const parts: ClientPart[] = [];
      const toolCalls: ToolCall[] = [];
      const raw: unknown[] = [];
      const usage = { inputTokens: 0, outputTokens: 0, reasoningTokens: 0 as number | null };
      try {
        // Without a tool this is one request. With one, each function call is run and answered until the model replies without one.
        for (let step = 0; ; step++) {
          const last = step === MAX_TOOL_STEPS - 1;
          const response = await client.responses.stream({ ...request, ...(tools && last ? { tool_choice: "none" as const } : {}), input }).finalResponse();
          input.push(...(response.output as Item[]));
          parts.push(...openaiParts(response.output));
          const u = response.usage;
          raw.push(u ?? null);
          usage.inputTokens += u?.input_tokens ?? 0;
          usage.outputTokens += u?.output_tokens ?? 0;
          usage.reasoningTokens = u?.output_tokens_details?.reasoning_tokens === undefined ? null : (usage.reasoningTokens ?? 0) + u.output_tokens_details.reasoning_tokens;
          const calls = (response.output as OpenAI.Responses.ResponseOutputItem[]).filter((o): o is OpenAI.Responses.ResponseFunctionToolCall => o.type === "function_call");
          if (!req.tool || calls.length === 0) {
            const { stop, raw: stopRaw } = stopOf(response);
            return {
              history: input,
              text: parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join(""),
              parts,
              stop,
              stopRaw,
              usage,
              usageRaw: raw.length === 1 ? raw[0] : raw,
              request,
              servedBy: response.model,
              ...(req.tool ? { toolCalls } : {}),
            };
          }
          for (const call of calls) {
            let args: unknown = null;
            try {
              args = JSON.parse(call.arguments);
            } catch {
              // Left null: the tool answers that the HTML is missing.
            }
            const started = Date.now();
            const r = await req.tool.run(args);
            toolCalls.push(toolCallOf(step, call.name, args, r, Date.now() - started));
            input.push({ type: "function_call_output", call_id: call.call_id, output: r.text });
          }
        }
      } catch (err) {
        throw toModelError(err);
      }
    },
  };
}

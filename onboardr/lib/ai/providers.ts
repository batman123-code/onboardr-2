import { getModel } from "./registry";
import type { ChatMessage, EmbeddingRequest } from "./types";

const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
const GEMINI_BASE_URL =
  process.env.GEMINI_BASE_URL ??
  "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 60_000);

export interface ChatOptions {
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export class UpstreamError extends Error {
  constructor(
    public readonly provider: string,
    public readonly status: number,
    public readonly upstreamBody: string,
    publicMessage: string
  ) {
    super(publicMessage);
    this.name = "UpstreamError";
  }
}

function requireKey(name: string, value?: string) {
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {}
) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: existing, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error(`Upstream request timed out after ${timeoutMs}ms`)),
    timeoutMs
  );
  if (existing) {
    if (existing.aborted) controller.abort(existing.reason);
    else existing.addEventListener("abort", () => controller.abort(existing.reason));
  }
  try {
    return await fetch(url, { ...rest, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function publicErrorFor(provider: string, status: number, body: string): string {
  if (status === 401 || status === 403) return `${provider} auth failed`;
  if (status === 402) return `${provider} billing error (insufficient balance)`;
  if (status === 404) return `${provider} model not found`;
  if (status === 429) return `${provider} rate limit or quota exceeded`;
  if (status >= 500) return `${provider} upstream is unavailable`;
  // Trim to first line, strip account-specific hints.
  const firstLine = body.split("\n")[0]?.slice(0, 200) ?? "";
  return `${provider} request failed (${status})${firstLine ? `: ${firstLine}` : ""}`;
}

async function rejectUpstream(provider: string, res: Response): Promise<never> {
  const body = await res.text().catch(() => "");
  // Full body to server logs for debugging; sanitized message to client.
  console.error(`[ai:${provider}] ${res.status} ${body.slice(0, 1000)}`);
  throw new UpstreamError(provider, res.status, body, publicErrorFor(provider, res.status, body));
}

function geminiBody(messages: ChatMessage[], opts?: ChatOptions) {
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
  const system = messages.find((m) => m.role === "system")?.content;
  // Gemini 2.5-* models budget tokens for hidden "thinking" by default. With
  // a small maxOutputTokens that thinking eats the entire budget and the
  // user-visible answer is empty (finishReason: MAX_TOKENS). Disable thinking
  // by default so latency and token usage are predictable. Callers that
  // explicitly want reasoning can override AI_THINKING_BUDGET in env.
  const thinkingBudget = Number(process.env.AI_THINKING_BUDGET ?? 0);
  return {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents,
    generationConfig: {
      temperature: opts?.temperature ?? 0.2,
      maxOutputTokens: opts?.maxOutputTokens ?? 2048,
      thinkingConfig: { thinkingBudget },
    },
  };
}

export async function routeChat(
  role: "chat" | "reasoning" | "summarizer",
  messages: ChatMessage[],
  opts?: ChatOptions
) {
  const model = getModel(role);
  if (model.provider === "gemini") return geminiChat(model.model, messages, opts);
  if (model.provider === "openai-compatible") return openaiChat(model.model, messages, opts);
  throw new Error(`Unsupported provider: ${model.provider}`);
}

export async function* routeChatStream(
  role: "chat" | "reasoning" | "summarizer",
  messages: ChatMessage[],
  opts?: ChatOptions
): AsyncGenerator<string, void, unknown> {
  const model = getModel(role);
  if (model.provider === "gemini") {
    yield* geminiChatStream(model.model, messages, opts);
    return;
  }
  if (model.provider === "openai-compatible") {
    yield* openaiChatStream(model.model, messages, opts);
    return;
  }
  throw new Error(`Unsupported provider: ${model.provider}`);
}

export async function routeEmbeddings(req: EmbeddingRequest, opts?: ChatOptions) {
  const model = getModel(req.role);
  if (model.provider === "gemini") return geminiEmbeddings(model.model, req.inputs, opts);
  if (model.provider === "openai-compatible")
    return openaiEmbeddings(model.model, req.inputs, opts);
  throw new Error(`Unsupported provider: ${model.provider}`);
}

export async function geminiChat(
  model: string,
  messages: ChatMessage[],
  opts?: ChatOptions
) {
  const key = requireKey("GEMINI_API_KEY", process.env.GEMINI_API_KEY);
  const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(geminiBody(messages, opts)),
    timeoutMs: opts?.timeoutMs,
    signal: opts?.signal,
  });
  if (!res.ok) await rejectUpstream("gemini", res);
  const json = await res.json();
  return json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

export async function* geminiChatStream(
  model: string,
  messages: ChatMessage[],
  opts?: ChatOptions
): AsyncGenerator<string, void, unknown> {
  const key = requireKey("GEMINI_API_KEY", process.env.GEMINI_API_KEY);
  const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`;
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(geminiBody(messages, opts)),
    timeoutMs: opts?.timeoutMs,
    signal: opts?.signal,
  });
  if (!res.ok) await rejectUpstream("gemini", res);
  if (!res.body) throw new Error("gemini stream had no body");
  yield* parseSseStream(res.body, (data) => {
    try {
      const parsed = JSON.parse(data);
      return parsed.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
    } catch {
      return null;
    }
  });
}

export async function openaiChat(
  model: string,
  messages: ChatMessage[],
  opts?: ChatOptions
) {
  const key = requireKey("OPENAI_API_KEY", process.env.OPENAI_API_KEY);
  const res = await fetchWithTimeout(`${OPENAI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts?.temperature ?? 0.2,
      max_tokens: opts?.maxOutputTokens ?? 1024,
    }),
    timeoutMs: opts?.timeoutMs,
    signal: opts?.signal,
  });
  if (!res.ok) await rejectUpstream("openai-compatible", res);
  const json = await res.json();
  return json.choices?.[0]?.message?.content ?? "";
}

export async function* openaiChatStream(
  model: string,
  messages: ChatMessage[],
  opts?: ChatOptions
): AsyncGenerator<string, void, unknown> {
  const key = requireKey("OPENAI_API_KEY", process.env.OPENAI_API_KEY);
  const res = await fetchWithTimeout(`${OPENAI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      temperature: opts?.temperature ?? 0.2,
      max_tokens: opts?.maxOutputTokens ?? 1024,
    }),
    timeoutMs: opts?.timeoutMs,
    signal: opts?.signal,
  });
  if (!res.ok) await rejectUpstream("openai-compatible", res);
  if (!res.body) throw new Error("openai-compatible stream had no body");
  yield* parseSseStream(res.body, (data) => {
    if (data === "[DONE]") return null;
    try {
      const parsed = JSON.parse(data);
      return parsed.choices?.[0]?.delta?.content ?? null;
    } catch {
      return null;
    }
  });
}

export async function geminiEmbeddings(
  model: string,
  inputs: string | string[],
  opts?: ChatOptions
) {
  const key = requireKey("GEMINI_API_KEY", process.env.GEMINI_API_KEY);
  const values = Array.isArray(inputs) ? inputs : [inputs];
  const res = await fetchWithTimeout(
    `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:batchEmbedContents?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: values.map((text) => ({
          model: `models/${model}`,
          content: { parts: [{ text }] },
        })),
      }),
      timeoutMs: opts?.timeoutMs,
      signal: opts?.signal,
    }
  );
  if (!res.ok) await rejectUpstream("gemini", res);
  const json = await res.json();
  return json.embeddings?.map((e: { values: number[] }) => e.values) ?? [];
}

export async function openaiEmbeddings(
  model: string,
  inputs: string | string[],
  opts?: ChatOptions
) {
  const key = requireKey("OPENAI_API_KEY", process.env.OPENAI_API_KEY);
  const res = await fetchWithTimeout(`${OPENAI_BASE_URL}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, input: inputs }),
    timeoutMs: opts?.timeoutMs,
    signal: opts?.signal,
  });
  if (!res.ok) await rejectUpstream("openai-compatible", res);
  const json = await res.json();
  return json.data?.map((d: { embedding: number[] }) => d.embedding) ?? [];
}

async function* parseSseStream(
  body: ReadableStream<Uint8Array>,
  extract: (data: string) => string | null
): AsyncGenerator<string, void, unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  // SSE event boundary is two consecutive newlines. Both LF (OpenAI-style)
  // and CRLF (Gemini-style) are valid per the SSE spec, so split on either.
  const eventBoundary = /\r?\n\r?\n/;
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(eventBoundary);
      buffer = events.pop() ?? "";
      for (const event of events) {
        for (const rawLine of event.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (!data) continue;
          const text = extract(data);
          if (text) yield text;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

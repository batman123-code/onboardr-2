import { NextResponse } from "next/server";

import { errorResponse, enforceRateLimit } from "@/lib/ai/http";
import { routeChat, routeChatStream } from "@/lib/ai/providers";
import type { ChatMessage } from "@/lib/ai/types";
import {
  asBoolean,
  asMessages,
  asNumber,
  asString,
  readJson,
} from "@/lib/ai/validation";

export const runtime = "nodejs";

const SYSTEM_DEFAULT =
  "You are Onboardr, a repo-aware assistant that answers with concise, cited engineering guidance.";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "chat", { perMinute: 30 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const prompt = asString(body.prompt, "prompt", { maxLength: 8_000 });
    const messages = asMessages(body.messages, "messages", {
      maxCount: 50,
      maxContentLength: 16_000,
    });
    const stream = asBoolean(body.stream, "stream", false);
    const temperature = asNumber(body.temperature, "temperature", {
      min: 0,
      max: 2,
      default: 0.2,
    });
    const maxOutputTokens = asNumber(body.maxOutputTokens, "maxOutputTokens", {
      min: 1,
      max: 8_192,
      default: 1024,
    });

    const finalMessages: ChatMessage[] =
      messages.length > 0
        ? messages
        : prompt
          ? [
              { role: "system", content: SYSTEM_DEFAULT },
              { role: "user", content: prompt },
            ]
          : [];

    if (finalMessages.length === 0) {
      return NextResponse.json(
        { error: "Provide either `prompt` or a non-empty `messages` array." },
        { status: 400 }
      );
    }

    const opts = { temperature, maxOutputTokens, signal: request.signal };

    if (!stream) {
      const answer = await routeChat("chat", finalMessages, opts);
      return NextResponse.json({
        answer,
        provider: process.env.AI_CHAT_PROVIDER ?? process.env.AI_PROVIDER ?? "gemini",
        model: process.env.AI_CHAT_MODEL ?? "gemini-2.5-flash",
      });
    }

    const encoder = new TextEncoder();
    const iterator = routeChatStream("chat", finalMessages, opts);
    const sse = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of iterator) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`)
            );
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
        } catch (err) {
          const message = err instanceof Error ? err.message : "Unknown error";
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: message })}\n\n`)
          );
        } finally {
          controller.close();
        }
      },
      cancel() {
        // Best-effort: aborting the request signal would cascade into providers,
        // but Next's request.signal already triggers when the client disconnects.
      },
    });

    return new Response(sse, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

import { NextResponse } from "next/server";

import { enforceRateLimit, errorResponse } from "@/lib/ai/http";
import { routeChat } from "@/lib/ai/providers";
import type { ChatMessage } from "@/lib/ai/types";
import { asString, readJson } from "@/lib/ai/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "repo-analysis", { perMinute: 10 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const file = asString(body.file, "file", { maxLength: 500 });
    const context = asString(body.context, "context", { maxLength: 8_000 });

    const analysis = await routeChat(
      "reasoning",
      [
        {
          role: "system",
          content:
            "Explain repository structure, blast radius, risks, and architectural intent with grounded engineering language. Mention uncertainty when context is missing instead of inventing facts.",
        } satisfies ChatMessage,
        {
          role: "user",
          content: `Analyze this repository target.\nFile or module: ${file || "unknown"}\nContext: ${context || "none"}\nExplain what it does, what depends on it, what breaks if it changes, and what files matter most.`,
        },
      ],
      { signal: request.signal, maxOutputTokens: 1500 }
    );

    return NextResponse.json({
      file,
      context,
      analysis,
      grounded: false,
      note:
        "Analysis is LLM-only. AST parsing, dependency graph, and grounded retrieval are on the roadmap.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

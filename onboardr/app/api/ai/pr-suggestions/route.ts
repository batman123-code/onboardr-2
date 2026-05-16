import { NextResponse } from "next/server";

import { enforceRateLimit, errorResponse } from "@/lib/ai/http";
import { routeChat } from "@/lib/ai/providers";
import type { ChatMessage } from "@/lib/ai/types";
import { asString, readJson } from "@/lib/ai/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "pr-suggestions", { perMinute: 10 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const repo = asString(body.repo, "repo", { maxLength: 200 });
    const summary = asString(body.summary, "summary", { maxLength: 4_000 });

    const suggestions = await routeChat(
      "reasoning",
      [
        {
          role: "system",
          content:
            "Suggest beginner-friendly PRs. Return concise bullets (title, why it is easy, expected effort). Be explicit that suggestions are speculative unless repository context is supplied.",
        } satisfies ChatMessage,
        {
          role: "user",
          content: `Repo: ${repo || "unknown"}\nSummary: ${summary || "none"}\nReturn 5 suggested first PRs.`,
        },
      ],
      { signal: request.signal, maxOutputTokens: 1200 }
    );

    return NextResponse.json({
      repo,
      summary,
      suggestions,
      grounded: false,
      note:
        "Suggestions are LLM speculation — actual repo analysis (file walk, dependency graph, hot-spot detection) is not yet wired up.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

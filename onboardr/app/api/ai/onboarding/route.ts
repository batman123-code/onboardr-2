import { NextResponse } from "next/server";

import { enforceRateLimit, errorResponse } from "@/lib/ai/http";
import { routeChat } from "@/lib/ai/providers";
import type { ChatMessage } from "@/lib/ai/types";
import { asString, readJson } from "@/lib/ai/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "onboarding", { perMinute: 10 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const repo = asString(body.repo, "repo", { maxLength: 200 });
    const role = asString(body.role, "role", { maxLength: 200 }) || "engineer";
    const focus =
      asString(body.focus, "focus", { maxLength: 500 }) || "general onboarding";

    const answer = await routeChat(
      "reasoning",
      [
        {
          role: "system",
          content:
            "Generate a practical onboarding plan with milestones, learning sequence, dependencies, and first tasks. Be explicit when reasoning is speculative because no repository context is provided.",
        } satisfies ChatMessage,
        {
          role: "user",
          content: `Repo: ${repo || "unknown"}\nRole: ${role}\nFocus: ${focus}\nCreate a 2-week onboarding plan, architecture explanation, dependency flow summary, and learning sequence.`,
        },
      ],
      { signal: request.signal, maxOutputTokens: 1500 }
    );

    return NextResponse.json({
      repo,
      role,
      focus,
      plan: answer,
      grounded: false,
      note:
        "This plan is generated from the LLM's prior knowledge only; repository ingestion is not yet wired up.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

import { NextResponse } from "next/server";

import { enforceRateLimit, errorResponse } from "@/lib/ai/http";
import { routeEmbeddings } from "@/lib/ai/providers";
import { asString, readJson } from "@/lib/ai/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "embeddings", { perMinute: 60 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const text = asString(body.text, "text", {
      required: true,
      maxLength: 32_000,
    });

    const embedding = await routeEmbeddings(
      { role: "embeddings", inputs: text },
      { signal: request.signal }
    );

    return NextResponse.json({
      embedding: Array.isArray(embedding[0]) ? embedding[0] : embedding,
      provider: process.env.AI_PROVIDER ?? "gemini",
      model: process.env.AI_EMBEDDINGS_MODEL ?? "gemini-embedding-001",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

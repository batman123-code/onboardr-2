import { NextResponse } from "next/server";

import { enforceRateLimit, errorResponse } from "@/lib/ai/http";
import { routeEmbeddings } from "@/lib/ai/providers";
import { asString, readJson } from "@/lib/ai/validation";

export const runtime = "nodejs";

// Vector similarity search is not yet wired up — the storage layer (pgvector
// table + ingestion pipeline) is on the roadmap but does not exist. This
// endpoint is honest about that: it returns the embedding for the query so
// callers can prototype against it, plus an explicit `mode` flag so clients
// know nothing was retrieved. Do not silently treat empty results as "no
// matches found."

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "search", { perMinute: 60 });
  if (limited) return limited;

  try {
    const body = await readJson(request);
    const query = asString(body.query, "query", { required: true, maxLength: 4_000 });

    const embedding = await routeEmbeddings(
      { role: "embeddings", inputs: query },
      { signal: request.signal }
    );

    return NextResponse.json({
      query,
      mode: "embedding_only",
      embedding: Array.isArray(embedding[0]) ? embedding[0] : embedding,
      results: [],
      message:
        "Embedding generated. Repository ingestion + pgvector retrieval are not yet implemented; no chunks are searched.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

import { NextResponse } from "next/server";

import { UpstreamError } from "./providers";
import { ValidationError } from "./validation";
import { clientKey, rateLimit } from "./rate-limit";

export interface RouteLimits {
  perMinute?: number;
  windowMs?: number;
}

export function enforceRateLimit(request: Request, scope: string, limits: RouteLimits = {}) {
  const limit = limits.perMinute ?? 30;
  const windowMs = limits.windowMs ?? 60_000;
  const result = rateLimit(`${scope}:${clientKey(request)}`, limit, windowMs);
  if (result.ok) return null;
  return NextResponse.json(
    {
      error: "Too many requests",
      retryAfterMs: result.resetInMs,
    },
    {
      status: 429,
      headers: {
        "Retry-After": Math.ceil(result.resetInMs / 1000).toString(),
        "X-RateLimit-Limit": result.limit.toString(),
        "X-RateLimit-Remaining": result.remaining.toString(),
      },
    }
  );
}

export function errorResponse(error: unknown) {
  if (error instanceof ValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof UpstreamError) {
    const status = error.status === 429 ? 503 : error.status >= 500 ? 502 : 502;
    return NextResponse.json({ error: error.message, provider: error.provider }, { status });
  }
  const message = error instanceof Error ? error.message : "Unknown error";
  return NextResponse.json({ error: message }, { status: 500 });
}

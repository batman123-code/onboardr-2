import type { ChatMessage } from "./types";

export class ValidationError extends Error {
  constructor(public readonly field: string, message: string) {
    super(`${field}: ${message}`);
    this.name = "ValidationError";
  }
}

export function asString(
  value: unknown,
  field: string,
  opts: { required?: boolean; maxLength?: number; minLength?: number } = {}
): string {
  if (value === undefined || value === null || value === "") {
    if (opts.required) throw new ValidationError(field, "is required");
    return "";
  }
  if (typeof value !== "string") throw new ValidationError(field, "must be a string");
  const trimmed = value.trim();
  if (opts.required && !trimmed) throw new ValidationError(field, "must not be empty");
  if (opts.minLength && trimmed.length < opts.minLength)
    throw new ValidationError(field, `must be at least ${opts.minLength} characters`);
  if (opts.maxLength && trimmed.length > opts.maxLength)
    throw new ValidationError(field, `must be at most ${opts.maxLength} characters`);
  return trimmed;
}

export function asNumber(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; default?: number } = {}
): number {
  if (value === undefined || value === null) {
    if (opts.default !== undefined) return opts.default;
    throw new ValidationError(field, "is required");
  }
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new ValidationError(field, "must be a finite number");
  if (opts.min !== undefined && value < opts.min)
    throw new ValidationError(field, `must be >= ${opts.min}`);
  if (opts.max !== undefined && value > opts.max)
    throw new ValidationError(field, `must be <= ${opts.max}`);
  return value;
}

export function asBoolean(value: unknown, field: string, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "boolean") throw new ValidationError(field, "must be a boolean");
  return value;
}

export function asMessages(
  value: unknown,
  field: string,
  opts: { maxCount?: number; maxContentLength?: number } = {}
): ChatMessage[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(field, "must be an array");
  if (opts.maxCount && value.length > opts.maxCount)
    throw new ValidationError(field, `must contain at most ${opts.maxCount} messages`);
  return value.map((m, i) => {
    if (!m || typeof m !== "object")
      throw new ValidationError(`${field}[${i}]`, "must be an object");
    const obj = m as Record<string, unknown>;
    const role = obj.role;
    const content = obj.content;
    if (role !== "system" && role !== "user" && role !== "assistant")
      throw new ValidationError(`${field}[${i}].role`, "must be system, user, or assistant");
    if (typeof content !== "string")
      throw new ValidationError(`${field}[${i}].content`, "must be a string");
    if (opts.maxContentLength && content.length > opts.maxContentLength)
      throw new ValidationError(
        `${field}[${i}].content`,
        `must be at most ${opts.maxContentLength} characters`
      );
    return { role, content };
  });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const value = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new ValidationError("body", "must be a JSON object");
    }
    return value as Record<string, unknown>;
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError("body", "must be valid JSON");
  }
}

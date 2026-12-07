import "server-only";

import { AdminError } from "./auth";

export function jsonError(error: unknown) {
  if (error instanceof AdminError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof SyntaxError) {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  console.error("[admin-api] Request failed.", error);
  return Response.json({ error: "The request could not be completed." }, { status: 500 });
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 64 * 1024) throw new AdminError("Request body exceeds the 64 KB limit.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new AdminError("Request body is required.", 400);
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 64 * 1024) {
      await reader.cancel();
      throw new AdminError("Request body exceeds the 64 KB limit.", 413);
    }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new SyntaxError("Invalid JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AdminError("Request body must be an object.", 400);
  }
  return value as Record<string, unknown>;
}

export function optionalMediaUrl(value: unknown, name: string, maxLength: number) {
  const result = optionalString(value, name, maxLength);
  if (!result) return "";
  if (result.startsWith("/") && !result.startsWith("//")) return result;
  try {
    const url = new URL(result);
    if (url.protocol === "https:" && !url.username && !url.password) return url.toString();
  } catch {
    throw new AdminError(`${name} must be a secure HTTPS URL or a local path.`, 400);
  }
  throw new AdminError(`${name} must be a secure HTTPS URL or a local path.`, 400);
}

export function requireString(value: unknown, name: string, maxLength: number, minLength = 1) {
  if (typeof value !== "string") throw new AdminError(`${name} must be a string.`, 400);
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    throw new AdminError(`${name} must be between ${minLength} and ${maxLength} characters.`, 400);
  }
  return trimmed;
}

export function optionalString(value: unknown, name: string, maxLength: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new AdminError(`${name} must be a string.`, 400);
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new AdminError(`${name} is too long.`, 400);
  return trimmed;
}

export function optionalStringArray(value: unknown, name: string, maxCount = 30) {
  if (value === undefined || value === null || value === "") return [] as string[];
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : null;
  if (!list || list.length > maxCount || list.some((item) => typeof item !== "string")) {
    throw new AdminError(`${name} must be a list of up to ${maxCount} strings.`, 400);
  }
  return list.map((item) => (item as string).trim()).filter(Boolean);
}

export function optionalBoolean(value: unknown, name: string) {
  if (value === undefined) return false;
  if (typeof value !== "boolean") throw new AdminError(`${name} must be a boolean.`, 400);
  return value;
}

export function optionalInteger(value: unknown, name: string, min: number, max: number) {
  if (value === undefined || value === null || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new AdminError(`${name} must be an integer between ${min} and ${max}.`, 400);
  }
  return number;
}

export function requireEnum<const T extends readonly string[]>(
  value: unknown,
  name: string,
  allowed: T,
): T[number] {
  if (typeof value !== "string" || !allowed.includes(value)) {
    throw new AdminError(`${name} is invalid.`, 400);
  }
  return value as T[number];
}

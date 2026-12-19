// Helpers for Route Handlers (app/api/**/route.ts) in both apps.
import { HttpError, object, type Input } from "./validate";

/** Reads a JSON object body (max 1 MB). */
export async function readJson(request: Request): Promise<Input> {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new HttpError(415, "Send the body as application/json.");
  }
  const text = await request.text();
  if (text.length > 1_000_000) throw new HttpError(413, "Request body is too large.");
  try {
    return object(JSON.parse(text));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "The body is not valid JSON.");
  }
}

/** Turns thrown errors into JSON responses: { error: "message" }. */
export async function handle(fn: () => Promise<Response | unknown>): Promise<Response> {
  try {
    const out = await fn();
    if (out instanceof Response) return out;
    return out === undefined ? new Response(null, { status: 204 }) : Response.json(out);
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
    console.error(error);
    return Response.json({ error: "Something went wrong on the server. Please retry." }, { status: 500 });
  }
}

/**
 * Blocks cross-site form posts (CSRF): a state-changing request must come from one of
 * the given origins. Browsers always send Origin on POST/PATCH/DELETE.
 */
export function assertSameOrigin(request: Request, allowed: string[]) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const ok = origin ? allowed.includes(origin) || new URL(origin).host === host : request.headers.get("sec-fetch-site") !== "cross-site";
  if (!ok) throw new HttpError(403, "Cross-site request blocked.");
}

/** Positive integer route parameter, or 404. */
export function idParam(v: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, "Not found.");
  return n;
}

/** Tiny in-memory rate limit (per server process): `limit` hits per `windowMs` per key. */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) throw new HttpError(429, "Too many requests. Please wait a minute.");
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) hits.clear();
}

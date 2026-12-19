// Input checking for API routes. Every helper throws HttpError(400) with a message the
// admin UI can show as-is.

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const notFound = (what = "Record") => new HttpError(404, `${what} not found.`);
export const conflict = (msg: string) => new HttpError(409, msg);

export type Input = Record<string, unknown>;

export function object(v: unknown): Input {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw badRequest("Expected a JSON object.");
  return v as Input;
}

export function str(v: unknown, field: string, { max = 500, required = false } = {}): string {
  if (v === undefined || v === null) {
    if (required) throw badRequest(`${field} is required.`);
    return "";
  }
  if (typeof v !== "string") throw badRequest(`${field} must be text.`);
  const s = v.trim();
  if (required && !s) throw badRequest(`${field} is required.`);
  if (s.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  return s;
}

export function oneOf<T extends string>(v: unknown, values: readonly T[], field: string): T {
  if (typeof v !== "string" || !values.includes(v as T)) {
    throw badRequest(`${field} must be one of: ${values.join(", ")}.`);
  }
  return v as T;
}

export const bool = (v: unknown, field: string): boolean => {
  if (typeof v !== "boolean") throw badRequest(`${field} must be true or false.`);
  return v;
};

export function int(v: unknown, field: string, { min = -Infinity, max = Infinity } = {}): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`${field} must be a whole number${Number.isFinite(min) ? ` from ${min}` : ""}${Number.isFinite(max) ? ` to ${max}` : ""}.`);
  }
  return n;
}

export function slug(v: unknown, field = "Slug"): string {
  const s = str(v, field, { max: 100, required: true });
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) throw badRequest(`${field}: use lowercase letters, digits and single hyphens.`);
  if (s === "new") throw badRequest(`${field} "new" is reserved.`);
  return s;
}

export function url(v: unknown, field: string): string | null {
  const s = str(v, field, { max: 1000 });
  if (!s) return null;
  if (!/^(https:\/\/|\/(?!\/))\S+$/i.test(s)) throw badRequest(`${field} must be an https:// URL or a path starting with /.`);
  return s;
}

export function email(v: unknown, field = "Email"): string {
  const s = str(v, field, { max: 200, required: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw badRequest(`${field} is not a valid address.`);
  return s;
}

/** Postgres error → friendly HttpError (unique and foreign-key violations). */
export function fromDbError(error: unknown): never {
  const e = error as { code?: string; constraint?: string; detail?: string };
  if (e?.code === "23505") throw conflict(`That ${e.constraint?.includes("slug") ? "slug" : "value"} is already used.`);
  if (e?.code === "23503") throw conflict("This record is still used elsewhere.");
  if (e?.code === "23514") throw badRequest("A value is not allowed by the database rules.");
  throw error;
}

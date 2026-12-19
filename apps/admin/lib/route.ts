// Wrapper for every admin API route:
//   - 401 unless a valid admin session cookie is present
//   - 403 for cross-site writes (CSRF)
//   - after a successful write, refreshes the public site's cache for the affected tags
import { refreshPublicSite } from "@ctcd/core/cache";
import { canAccess, type Access } from "@ctcd/core/auth/roles";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle } from "@ctcd/core/http";
import { HttpError } from "@ctcd/core/validate";
import type { AdminUser } from "@ctcd/core/types";
import { getAdmin } from "./session";

type Mutation<T> = { data: T; tags: string[] };

export function adminRoute(request: Request, minimum: Access, fn: (admin: AdminUser) => Promise<unknown>) {
  return handle(async () => {
    const admin = await getAdmin();
    if (!admin) throw new HttpError(401, "Please sign in again.");
    if (!canAccess(admin, minimum)) throw new HttpError(403, "You do not have permission for this action.");
    if (request.method !== "GET") assertSameOrigin(request, [env.adminUrl]);
    return fn(admin);
  });
}

/** Runs a mutation from @ctcd/core/mutations/admin and refreshes the public cache. */
export async function mutate<T>(work: Promise<Mutation<T>>, status = 200): Promise<Response> {
  const { data, tags } = await work;
  if (tags.length) await refreshPublicSite(tags);
  return Response.json(data ?? { ok: true }, { status });
}

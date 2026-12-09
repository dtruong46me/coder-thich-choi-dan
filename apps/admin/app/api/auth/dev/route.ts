// POST /api/auth/dev — DEVELOPMENT ONLY. Signs in as the first ADMIN_EMAILS address
// without Google, so the admin can be previewed before OAuth keys exist.
// Disabled unless AUTH_DEV_LOGIN=true, and always disabled in production builds.
import { cookies } from "next/headers";
import { createSession, sessionCookie } from "@ctcd/core/auth/session";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle } from "@ctcd/core/http";
import { HttpError } from "@ctcd/core/validate";

export function POST(request: Request) {
  return handle(async () => {
    if (!env.devLogin) throw new HttpError(404, "Developer sign-in is disabled.");
    assertSameOrigin(request, [env.adminUrl]);
    const email = env.adminEmails[0];
    if (!email) return Response.redirect(new URL("/login?error=Set ADMIN_EMAILS in .env.local first.", env.adminUrl), 303);
    const { token, expires } = await createSession({ email, name: "Developer", picture: "" });
    (await cookies()).set({ ...sessionCookie(expires), value: token });
    return Response.redirect(new URL("/", env.adminUrl), 303);
  });
}

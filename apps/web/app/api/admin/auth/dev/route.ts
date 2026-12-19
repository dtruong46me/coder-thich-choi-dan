// POST /api/admin/auth/dev — DEVELOPMENT ONLY. Signs in as the current owner
// without Google, so the admin can be previewed before OAuth keys exist.
// Disabled unless AUTH_DEV_LOGIN=true, and always disabled in production builds.
import { cookies } from "next/headers";
import { createSession, sessionCookie } from "@ctcd/core/auth/session";
import { getOwnerEmail } from "@ctcd/core/auth/team";
import { afterLoginUrl, loginPost, loginUrl } from "@ctcd/core/auth/login-destination";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle } from "@ctcd/core/http";
import { HttpError } from "@ctcd/core/validate";

export function POST(request: Request) {
  return handle(async () => {
    if (!env.devLogin) throw new HttpError(404, "Developer sign-in is disabled.");
    assertSameOrigin(request, [env.webUrl]);
    const post = loginPost(new URL(request.url).searchParams.get("post"));
    const email = await getOwnerEmail();
    if (!email) return Response.redirect(loginUrl(post, "Set OWNER_EMAIL in .env.local first."), 303);
    const { token, expires } = await createSession({ email, name: "Developer", picture: "" });
    (await cookies()).set({ ...sessionCookie(expires), value: token });
    return Response.redirect(afterLoginUrl(post), 303);
  });
}

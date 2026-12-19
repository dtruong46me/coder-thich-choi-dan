// GET /api/admin/auth/google?next=/posts — sends the browser to Google's sign-in page.
import { cookies } from "next/headers";
import { GOOGLE_STATE_COOKIE, startGoogleLogin } from "@ctcd/core/auth/google";
import { loginPost, loginUrl } from "@ctcd/core/auth/login-destination";
import { env } from "@ctcd/core/env";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const post = loginPost(params.get("post"));
  if (!env.googleConfigured) {
    return Response.redirect(loginUrl(post, "google-not-configured"), 303);
  }
  const { url, cookieValue } = startGoogleLogin(params.get("next") ?? "/", post);
  (await cookies()).set({
    name: GOOGLE_STATE_COOKIE,
    value: cookieValue,
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/api/admin/auth/google",
    maxAge: 600,
  });
  return Response.redirect(url, 303);
}

// GET /api/auth/google?next=/posts — sends the browser to Google's sign-in page.
import { cookies } from "next/headers";
import { GOOGLE_STATE_COOKIE, startGoogleLogin } from "@ctcd/core/auth/google";
import { env } from "@ctcd/core/env";

export async function GET(request: Request) {
  if (!env.googleConfigured) {
    return Response.redirect(new URL("/login?error=google-not-configured", env.adminUrl), 303);
  }
  const next = new URL(request.url).searchParams.get("next") ?? "/";
  const { url, cookieValue } = startGoogleLogin(next);
  (await cookies()).set({
    name: GOOGLE_STATE_COOKIE,
    value: cookieValue,
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/api/auth/google",
    maxAge: 600,
  });
  return Response.redirect(url, 303);
}

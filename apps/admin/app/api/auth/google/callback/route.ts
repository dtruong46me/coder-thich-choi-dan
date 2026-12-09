// GET /api/auth/google/callback — Google sends the user back here after sign-in.
// Must match the "Authorized redirect URI" in Google Cloud Console exactly:
//   ${ADMIN_URL}/api/auth/google/callback
import { cookies } from "next/headers";
import { finishGoogleLogin, GOOGLE_STATE_COOKIE } from "@ctcd/core/auth/google";
import { createSession, isAllowedAdmin, sessionCookie } from "@ctcd/core/auth/session";
import { env } from "@ctcd/core/env";

const fail = (message: string) =>
  Response.redirect(new URL(`/login?error=${encodeURIComponent(message)}`, env.adminUrl), 303);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = jar.get(GOOGLE_STATE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/auth/google" });

  if (url.searchParams.get("error")) return fail("Sign-in was cancelled.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("Google did not send a sign-in code.");

  try {
    const { profile, next } = await finishGoogleLogin(code, saved, state);
    if (!isAllowedAdmin(profile.email)) {
      return fail(`${profile.email} is not an admin of this site. Add it to ADMIN_EMAILS.`);
    }
    const { token, expires } = await createSession(profile);
    jar.set({ ...sessionCookie(expires), value: token });
    return Response.redirect(new URL(next, env.adminUrl), 303);
  } catch (error) {
    return fail((error as Error).message);
  }
}

// GET /api/admin/auth/google/callback — Google sends the user back here after sign-in.
// Must match the "Authorized redirect URI" in Google Cloud Console exactly:
//   ${WEB_URL}/api/admin/auth/google/callback
import { cookies } from "next/headers";
import { finishGoogleLogin, GOOGLE_STATE_COOKIE, readGoogleLoginState } from "@ctcd/core/auth/google";
import { afterLoginUrl, loginUrl } from "@ctcd/core/auth/login-destination";
import { createSession, sessionCookie } from "@ctcd/core/auth/session";
import { getTeamRole } from "@ctcd/core/auth/team";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = jar.get(GOOGLE_STATE_COOKIE)?.value;
  jar.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/admin/auth/google" });

  let post: string | null = null;
  try {
    const state = readGoogleLoginState(saved, url.searchParams.get("state"));
    post = state.post;
    if (url.searchParams.get("error")) return Response.redirect(loginUrl(post, "Sign-in was cancelled."), 303);
    const code = url.searchParams.get("code");
    if (!code) return Response.redirect(loginUrl(post, "Google did not send a sign-in code."), 303);
    const profile = await finishGoogleLogin(code, state.verifier);
    if (!(await getTeamRole(profile.email))) {
      return Response.redirect(loginUrl(post, "This Google account does not have access. Ask the site owner to add your email."), 303);
    }
    const { token, expires } = await createSession(profile);
    jar.set({ ...sessionCookie(expires), value: token });
    return Response.redirect(afterLoginUrl(post, state.next), 303);
  } catch (error) {
    return Response.redirect(loginUrl(post, (error as Error).message), 303);
  }
}

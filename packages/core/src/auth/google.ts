// Google sign-in (OAuth 2.0 authorization code flow with PKCE).
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET; see docs/GOOGLE_AUTH.md.
//
//   1. /api/admin/auth/google            → redirect to Google with state + PKCE challenge
//   2. Google → /api/admin/auth/google/callback?code&state
//   3. exchange code for tokens (server to server), read the verified email,
//      check team access, create a session.
import { createHash, randomBytes } from "node:crypto";
import { env } from "../env";
import { loginPost } from "./login-destination";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

export const GOOGLE_STATE_COOKIE = "ctcd_oauth";

export const callbackUrl = () => `${env.webUrl}/api/admin/auth/google/callback`;

export function startGoogleLogin(next: string, post: string | null = null) {
  const state = randomBytes(16).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: callbackUrl(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  // state, verifier and where to go afterwards travel in a short-lived httpOnly cookie
  const cookieValue = Buffer.from(JSON.stringify({ state, verifier, next, post })).toString("base64url");
  return { url: `${AUTH_URL}?${params}`, cookieValue };
}

export type GoogleProfile = { email: string; name: string; picture: string };

export function readGoogleLoginState(cookieValue: string | undefined, state: string | null) {
  let saved: { state?: unknown; verifier?: unknown; next?: unknown; post?: unknown } | null;
  try {
    saved = JSON.parse(Buffer.from(cookieValue ?? "", "base64url").toString("utf8"));
  } catch {
    throw new Error("Sign-in expired. Please try again.");
  }
  if (!state || saved?.state !== state || typeof saved.verifier !== "string") {
    throw new Error("Sign-in expired. Please try again.");
  }
  return {
    verifier: saved.verifier,
    next: typeof saved.next === "string" && /^\/(?![\/\\])/.test(saved.next) && !/[\r\n\t]/.test(saved.next)
      ? saved.next
      : "/",
    post: loginPost(saved.post),
  };
}

export async function finishGoogleLogin(code: string, verifier: string): Promise<GoogleProfile> {
  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: callbackUrl(),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) throw new Error("Google did not accept the sign-in. Check GOOGLE_CLIENT_ID / SECRET and the redirect URI.");
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const infoRes = await fetch(USERINFO_URL, { headers: { authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) throw new Error("Could not read your Google profile.");
  const info = (await infoRes.json()) as { email?: string; email_verified?: boolean; name?: string; picture?: string };
  if (typeof info.email !== "string" || !info.email || info.email_verified !== true) {
    throw new Error("Your Google account has no verified email.");
  }

  return { email: info.email.toLowerCase(), name: info.name ?? "", picture: info.picture ?? "" };
}

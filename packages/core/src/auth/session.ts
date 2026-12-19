// Admin sessions: a random token in an httpOnly cookie, its SHA-256 in the `sessions`
// table. Both apps read the same cookie, so the public site knows when the owner is
// signed in (to show "Edit" links and draft previews).
import { createHash, randomBytes } from "node:crypto";
import { one, query } from "../db";
import { env } from "../env";
import type { AdminUser } from "../types";
import { getTeamRole } from "./team";

export const SESSION_COOKIE = "ctcd_session";
const DAYS = 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

type Identity = Pick<AdminUser, "email" | "name" | "picture">;

export async function createSession(user: Identity): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86_400_000);
  await query(`INSERT INTO sessions (id, email, name, picture, expires_at) VALUES ($1, $2, $3, $4, $5)`, [
    hash(token),
    user.email.toLowerCase(),
    user.name,
    user.picture,
    expires,
  ]);
  // housekeeping: drop expired sessions
  await query("DELETE FROM sessions WHERE expires_at < now()");
  return { token, expires };
}

/** The signed-in member and their current role. */
export async function getSessionUser(token: string | undefined): Promise<AdminUser | null> {
  if (!token || token.length > 100) return null;
  const row = await one<Identity>(
    "SELECT email, name, picture FROM sessions WHERE id = $1 AND expires_at > now()",
    [hash(token)],
  );
  if (!row) return null;
  const role = await getTeamRole(row.email);
  return role ? { ...row, role: role.id, roleName: role.name, permissions: role.permissions } : null;
}

export async function deleteSession(token: string | undefined) {
  if (token) await query("DELETE FROM sessions WHERE id = $1", [hash(token)]);
}

export async function deleteOtherSessions(email: string, keepToken: string) {
  await query("DELETE FROM sessions WHERE email = $1 AND id <> $2", [email.toLowerCase(), hash(keepToken)]);
}

/** Cookie attributes. AUTH_COOKIE_DOMAIN lets admin.example.com and example.com share it. */
export function sessionCookie(expires?: Date) {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.isProd,
    path: "/",
    domain: env.cookieDomain,
    ...(expires ? { expires } : { maxAge: 0 }),
  };
}

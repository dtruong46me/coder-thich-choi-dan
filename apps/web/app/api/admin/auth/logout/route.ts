// POST /api/admin/auth/logout — ends this session.
import { cookies } from "next/headers";
import { deleteSession, SESSION_COOKIE, sessionCookie } from "@ctcd/core/auth/session";
import { env } from "@ctcd/core/env";

export async function POST() {
  const jar = await cookies();
  await deleteSession(jar.get(SESSION_COOKIE)?.value);
  jar.set({ ...sessionCookie(), value: "" });
  return Response.redirect(new URL("/admin/login?signedOut=1", env.webUrl), 303);
}

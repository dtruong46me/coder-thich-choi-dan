// Who is looking at the page: the signed-in owner (from the admin's session cookie) or
// an anonymous visitor (random id cookie used for likes and comment moderation).
import { cache } from "react";
import { cookies } from "next/headers";
import { getSessionUser, SESSION_COOKIE } from "@ctcd/core/auth/session";

export const VISITOR_COOKIE = "ctcd_vid";

/** The admin, if the owner is signed in (cookie shared with the admin app). */
export const getAdmin = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await getSessionUser(token);
  } catch {
    return null; // never break a public page because of a session lookup
  }
});

export const getVisitorId = async () => (await cookies()).get(VISITOR_COOKIE)?.value ?? null;

export const visitorCookie = (id: string) => ({
  name: VISITOR_COOKIE,
  value: id,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
});

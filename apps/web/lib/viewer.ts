import { cache } from "react";
import { cookies } from "next/headers";
import { getSessionUser, SESSION_COOKIE } from "@ctcd/core/auth/session";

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

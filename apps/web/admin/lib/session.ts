import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser, SESSION_COOKIE } from "@ctcd/core/auth/session";
import { canAccess, type Access } from "@ctcd/core/auth/roles";
import type { AdminUser } from "@ctcd/core/types";

/** The signed-in admin for this request, or null. */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getSessionUser(token);
});

/** Use at the top of admin pages/layouts: sends visitors to the sign-in page. */
export async function requireAdmin(minimum: Access = "member"): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (!canAccess(admin, minimum)) redirect(canAccess(admin, "posts") ? "/admin/posts" : "/admin/settings");
  return admin;
}

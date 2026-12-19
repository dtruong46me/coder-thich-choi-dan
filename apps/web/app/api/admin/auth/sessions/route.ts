// DELETE /api/admin/auth/sessions — signs out every other device of this admin.
import { cookies } from "next/headers";
import { deleteOtherSessions, SESSION_COOKIE } from "@ctcd/core/auth/session";
import { adminRoute } from "@/admin/lib/route";

export const DELETE = (req: Request) =>
  adminRoute(req, "member", async (admin) => {
    await deleteOtherSessions(admin.email, (await cookies()).get(SESSION_COOKIE)!.value);
    return { ok: true };
  });

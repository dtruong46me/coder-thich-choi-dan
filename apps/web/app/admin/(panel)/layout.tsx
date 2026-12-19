import { one } from "@ctcd/core/db";
import { canManageAllContent, hasPermission } from "@ctcd/core/auth/roles";
import { commentPostWhere, postScope, postScopeWhere } from "@ctcd/core/auth/posts";
import { env } from "@ctcd/core/env";
import { Shell } from "@/admin/components/Shell";
import { requireAdmin } from "@/admin/lib/session";

// Every page under (panel) needs a signed-in admin; others go to /admin/login.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const counts = (await one<{ posts: number; pending: number }>(
    `SELECT (SELECT count(*) FROM posts p WHERE ${postScopeWhere(1)}) AS posts,
            CASE WHEN $3 THEN (SELECT count(*) FROM comments cm WHERE status = 'pending' AND ${commentPostWhere("cm.post_id", 4)}) ELSE 0 END AS pending`,
    [...postScope(admin, "edit"), hasPermission(admin, "moderate_comments"), canManageAllContent(admin)],
  ))!;
  return (
    <Shell admin={admin} webUrl={env.webUrl} counts={counts}>
      {children}
    </Shell>
  );
}

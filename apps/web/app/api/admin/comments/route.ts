import { canManageAllContent } from "@ctcd/core/auth/roles";
// GET /api/admin/comments?status=pending|approved|hidden|spam   (no status = all)
import { commentCounts, listAdminComments } from "@ctcd/core/queries/admin";
import { COMMENT_STATUSES, type CommentStatus } from "@ctcd/core/types";
import { adminRoute } from "@/admin/lib/route";

export const GET = (req: Request) =>
  adminRoute(req, "moderate_comments", async (admin) => {
    const s = new URL(req.url).searchParams.get("status") as CommentStatus | null;
    const status = s && COMMENT_STATUSES.includes(s) ? s : undefined;
    return { comments: await listAdminComments(status, canManageAllContent(admin)), counts: await commentCounts(canManageAllContent(admin)) };
  });

import { canManageAllContent } from "@ctcd/core/auth/roles";
// POST /api/admin/comments/:id/reply   { body }  reply as the author (approved immediately)
import { idParam, readJson } from "@ctcd/core/http";
import { replyToComment } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, "moderate_comments", async (admin) => mutate(replyToComment(idParam((await params).id), await readJson(req), canManageAllContent(admin)), 201));

import { canManageAllContent } from "@ctcd/core/auth/roles";
// PATCH  /api/admin/comments/:id   { status }
// DELETE /api/admin/comments/:id   delete with its replies
import { idParam, readJson } from "@ctcd/core/http";
import { deleteComment, setCommentStatus } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) =>
  adminRoute(req, "moderate_comments", async (admin) => mutate(setCommentStatus(idParam((await params).id), (await readJson(req)).status, canManageAllContent(admin))));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, "moderate_comments", async (admin) => mutate(deleteComment(idParam((await params).id), canManageAllContent(admin))));

// PATCH  /api/comments/:id   { status }
// DELETE /api/comments/:id   delete with its replies
import { idParam, readJson } from "@ctcd/core/http";
import { deleteComment, setCommentStatus } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) =>
  adminRoute(req, async () => mutate(setCommentStatus(idParam((await params).id), (await readJson(req)).status)));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, async () => mutate(deleteComment(idParam((await params).id))));

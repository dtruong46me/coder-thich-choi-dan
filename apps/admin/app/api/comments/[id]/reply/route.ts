// POST /api/comments/:id/reply   { body }  reply as the author (approved immediately)
import { idParam, readJson } from "@ctcd/core/http";
import { replyToComment } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, async () => mutate(replyToComment(idParam((await params).id), await readJson(req)), 201));

// POST /api/posts/:id/publish   copy the draft into a new version and make it live
import { idParam } from "@ctcd/core/http";
import { publishPost } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, async () => mutate(publishPost(idParam((await params).id))));

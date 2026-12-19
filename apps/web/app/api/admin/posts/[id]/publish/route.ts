// POST /api/admin/posts/:id/publish   replace the published copy with the draft
import { idParam } from "@ctcd/core/http";
import { publishPost } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, "publish_posts", async (admin) => mutate(publishPost(idParam((await params).id), admin)));

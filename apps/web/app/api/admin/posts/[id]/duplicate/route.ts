// POST /api/admin/posts/:id/duplicate   → { id, slug } of the new private draft
import { idParam } from "@ctcd/core/http";
import { duplicatePost } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, "posts", async (admin) => mutate(duplicatePost(idParam((await params).id), admin), 201));

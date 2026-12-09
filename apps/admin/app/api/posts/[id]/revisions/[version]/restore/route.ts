// POST /api/posts/:id/revisions/:version/restore   copy that version back into the draft
import { idParam } from "@ctcd/core/http";
import { restoreRevision } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string; version: string }> }) =>
  adminRoute(req, async () => {
    const p = await params;
    return mutate(restoreRevision(idParam(p.id), idParam(p.version)));
  });

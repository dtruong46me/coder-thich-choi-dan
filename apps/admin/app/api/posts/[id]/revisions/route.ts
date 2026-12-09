// GET /api/posts/:id/revisions   published versions, newest first
import { idParam } from "@ctcd/core/http";
import { listRevisions } from "@ctcd/core/queries/admin";
import { adminRoute } from "@/lib/route";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, async () => ({ revisions: await listRevisions(idParam((await params).id)) }));

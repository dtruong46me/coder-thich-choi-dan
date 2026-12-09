// POST /api/posts/:id/status   { status: "draft" | "published" | "archived" }
import { idParam, readJson } from "@ctcd/core/http";
import { setPostStatus } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  adminRoute(req, async () => mutate(setPostStatus(idParam((await params).id), (await readJson(req)).status)));

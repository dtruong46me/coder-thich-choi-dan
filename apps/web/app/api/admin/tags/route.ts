// GET  /api/admin/tags   with post counts
// POST /api/admin/tags   { slug }
import { readJson } from "@ctcd/core/http";
import { createTag } from "@ctcd/core/mutations/admin";
import { listAdminTags } from "@ctcd/core/queries/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const GET = (req: Request) => adminRoute(req, "collections", async () => ({ tags: await listAdminTags() }));
export const POST = (req: Request) => adminRoute(req, "collections", async () => mutate(createTag(await readJson(req)), 201));

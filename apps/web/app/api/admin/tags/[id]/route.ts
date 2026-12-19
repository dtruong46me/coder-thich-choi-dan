// PATCH  /api/admin/tags/:id   { slug }  rename
// DELETE /api/admin/tags/:id   removes the tag from every post
import { idParam, readJson } from "@ctcd/core/http";
import { deleteTag, renameTag } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) => adminRoute(req, "collections", async () => mutate(renameTag(idParam((await params).id), await readJson(req))));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, "collections", async () => mutate(deleteTag(idParam((await params).id))));

// PATCH  /api/admin/types/:id   { name }  rename, also on its posts
// DELETE /api/admin/types/:id   its posts keep no type
import { idParam, readJson } from "@ctcd/core/http";
import { deleteType, renameType } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) => adminRoute(req, "collections", async () => mutate(renameType(idParam((await params).id), await readJson(req))));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, "collections", async () => mutate(deleteType(idParam((await params).id))));

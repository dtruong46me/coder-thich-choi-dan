// PATCH  /api/admin/collections/:id   any of the POST fields, or { position }
// DELETE /api/admin/collections/:id   remove the collection and detach its posts
import { idParam, readJson } from "@ctcd/core/http";
import { deleteCollection, updateCollection } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) =>
  adminRoute(req, "collections", async () => mutate(updateCollection(idParam((await params).id), await readJson(req))));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, "collections", async () => mutate(deleteCollection(idParam((await params).id))));

// PATCH  /api/collections/:id   any of the POST fields, or { position }
// DELETE /api/collections/:id   only when it has no posts and no subcollections
import { idParam, readJson } from "@ctcd/core/http";
import { deleteCollection, updateCollection } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/lib/route";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = (req: Request, { params }: Ctx) =>
  adminRoute(req, async () => mutate(updateCollection(idParam((await params).id), await readJson(req))));
export const DELETE = (req: Request, { params }: Ctx) => adminRoute(req, async () => mutate(deleteCollection(idParam((await params).id))));

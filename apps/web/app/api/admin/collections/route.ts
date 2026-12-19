// GET  /api/admin/collections   ordered list with post counts
// POST /api/admin/collections   { name, slug?, description?, icon?, visibility?, titlesPublic? }
// PATCH /api/admin/collections   { ids } in display order
import { readJson } from "@ctcd/core/http";
import { createCollection, reorderCollections } from "@ctcd/core/mutations/admin";
import { listAdminCollections } from "@ctcd/core/queries/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const GET = (req: Request) => adminRoute(req, "collections", async () => ({ collections: await listAdminCollections() }));
export const POST = (req: Request) => adminRoute(req, "collections", async () => mutate(createCollection(await readJson(req)), 201));
export const PATCH = (req: Request) => adminRoute(req, "collections", async () => mutate(reorderCollections((await readJson(req)).ids)));

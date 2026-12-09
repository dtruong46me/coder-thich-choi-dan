// GET  /api/collections   tree order, with depth and post counts
// POST /api/collections   { name, slug?, description?, icon?, parentId?, visibility?, titlesPublic? }
import { readJson } from "@ctcd/core/http";
import { createCollection } from "@ctcd/core/mutations/admin";
import { listCollectionTree } from "@ctcd/core/queries/admin";
import { adminRoute, mutate } from "@/lib/route";

export const GET = (req: Request) => adminRoute(req, async () => ({ collections: await listCollectionTree() }));
export const POST = (req: Request) => adminRoute(req, async () => mutate(createCollection(await readJson(req)), 201));

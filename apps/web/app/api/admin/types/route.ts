// POST /api/admin/types   { name }
import { readJson } from "@ctcd/core/http";
import { createType } from "@ctcd/core/mutations/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const POST = (req: Request) => adminRoute(req, "collections", async () => mutate(createType(await readJson(req)), 201));

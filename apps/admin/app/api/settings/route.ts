// GET   /api/settings
// PATCH /api/settings   any of { site, profile, currently, comments } (each group sent whole)
import { readJson } from "@ctcd/core/http";
import { updateSettings } from "@ctcd/core/mutations/admin";
import { getSettings } from "@ctcd/core/queries/public";
import { adminRoute, mutate } from "@/lib/route";

export const GET = (req: Request) => adminRoute(req, "manage_settings", async () => ({ settings: await getSettings() }));
export const PATCH = (req: Request) => adminRoute(req, "manage_settings", async () => mutate(updateSettings(await readJson(req))));

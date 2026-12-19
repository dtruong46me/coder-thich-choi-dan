// GET /api/admin/stats   dashboard numbers
import { commentCounts, getStats } from "@ctcd/core/queries/admin";
import { adminRoute } from "@/admin/lib/route";

export const GET = (req: Request) => adminRoute(req, "dashboard", async () => ({ ...(await getStats()), comments: await commentCounts() }));

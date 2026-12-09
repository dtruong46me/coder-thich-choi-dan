// GET /api/health — 200 when the app can reach the database (for uptime checks).
import { query } from "@ctcd/core/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query("SELECT 1");
    return Response.json({ ok: true, app: "web" });
  } catch {
    return Response.json({ ok: false, app: "web", error: "database unreachable" }, { status: 503 });
  }
}

// GET /api/admin/health — 200 when the app can reach the database.
import { query } from "@ctcd/core/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query("SELECT 1");
    return Response.json({ ok: true, app: "admin" });
  } catch {
    return Response.json({ ok: false, app: "admin", error: "database unreachable" }, { status: 503 });
  }
}

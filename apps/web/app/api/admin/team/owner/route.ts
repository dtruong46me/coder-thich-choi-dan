import { transferOwnership } from "@ctcd/core/auth/team";
import { readJson } from "@ctcd/core/http";
import { adminRoute } from "@/admin/lib/route";

export const POST = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { email, expectedRole } = await readJson(request);
  return transferOwnership(admin.email, email, expectedRole);
});

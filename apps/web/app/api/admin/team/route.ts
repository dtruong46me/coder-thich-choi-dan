import { addTeamMember, changeTeamRole, revokeTeamAccess } from "@ctcd/core/auth/team";
import { readJson } from "@ctcd/core/http";
import { adminRoute } from "@/admin/lib/route";

export const POST = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { email, role } = await readJson(request);
  return Response.json(await addTeamMember(admin.email, email, role), { status: 201 });
});

export const PATCH = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { email, role } = await readJson(request);
  return changeTeamRole(admin.email, email, role);
});

export const DELETE = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { email } = await readJson(request);
  return revokeTeamAccess(admin.email, email);
});

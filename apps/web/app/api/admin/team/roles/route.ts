import { deleteTeamRole, saveTeamRole } from "@ctcd/core/auth/team";
import { readJson } from "@ctcd/core/http";
import { str } from "@ctcd/core/validate";
import { adminRoute } from "@/admin/lib/route";

export const POST = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { name, permissions } = await readJson(request);
  return Response.json(await saveTeamRole(admin.email, null, name, permissions), { status: 201 });
});

export const PATCH = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { id, name, permissions } = await readJson(request);
  return saveTeamRole(admin.email, str(id, "Role", { required: true, max: 60 }), name, permissions);
});

export const DELETE = (request: Request) => adminRoute(request, "owner", async (admin) => {
  const { id } = await readJson(request);
  return deleteTeamRole(admin.email, str(id, "Role", { required: true, max: 60 }));
});

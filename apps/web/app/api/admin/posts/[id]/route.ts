// GET    /api/admin/posts/:id     one post with its draft body
// PATCH  /api/admin/posts/:id     any draft fields + { updatedAt } for conflict detection
// DELETE /api/admin/posts/:id     delete post, its comments and likes
import { idParam, readJson } from "@ctcd/core/http";
import { deletePost, updatePost } from "@ctcd/core/mutations/admin";
import { getAdminPost } from "@ctcd/core/queries/admin";
import { notFound } from "@ctcd/core/validate";
import { adminRoute, mutate } from "@/admin/lib/route";

type Ctx = { params: Promise<{ id: string }> };
const id = async (ctx: Ctx) => idParam((await ctx.params).id);

export const GET = (req: Request, ctx: Ctx) =>
  adminRoute(req, "posts", async (admin) => {
    const post = await getAdminPost(await id(ctx), admin);
    if (!post) throw notFound("Post");
    return { post };
  });
export const PATCH = (req: Request, ctx: Ctx) => adminRoute(req, "posts", async (admin) => mutate(updatePost(await id(ctx), await readJson(req), admin)));
export const DELETE = (req: Request, ctx: Ctx) => adminRoute(req, "delete_posts", async (admin) => mutate(deletePost(await id(ctx), admin)));

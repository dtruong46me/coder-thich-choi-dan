// GET    /api/posts/:id     one post with its draft body
// PATCH  /api/posts/:id     any draft fields + { updatedAt } for conflict detection
// DELETE /api/posts/:id     delete post, its versions, comments and likes
import { idParam, readJson } from "@ctcd/core/http";
import { deletePost, updatePost } from "@ctcd/core/mutations/admin";
import { getAdminPost } from "@ctcd/core/queries/admin";
import { notFound } from "@ctcd/core/validate";
import { adminRoute, mutate } from "@/lib/route";

type Ctx = { params: Promise<{ id: string }> };
const id = async (ctx: Ctx) => idParam((await ctx.params).id);

export const GET = (req: Request, ctx: Ctx) =>
  adminRoute(req, async () => {
    const post = await getAdminPost(await id(ctx));
    if (!post) throw notFound("Post");
    return { post };
  });
export const PATCH = (req: Request, ctx: Ctx) => adminRoute(req, async () => mutate(updatePost(await id(ctx), await readJson(req))));
export const DELETE = (req: Request, ctx: Ctx) => adminRoute(req, async () => mutate(deletePost(await id(ctx))));

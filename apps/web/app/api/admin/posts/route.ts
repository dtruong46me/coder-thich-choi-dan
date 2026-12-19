// GET  /api/admin/posts            all posts (drafts included), newest edit first
// POST /api/admin/posts            { title, slug?, excerpt?, bodyMd?, type?, lang?, visibility?, collectionId?, tags? }
import { readJson } from "@ctcd/core/http";
import { createPost } from "@ctcd/core/mutations/admin";
import { listAdminPosts } from "@ctcd/core/queries/admin";
import { adminRoute, mutate } from "@/admin/lib/route";

export const GET = (req: Request) => adminRoute(req, "posts", async (admin) => ({ posts: await listAdminPosts(admin) }));
export const POST = (req: Request) => adminRoute(req, "posts", async (admin) => mutate(createPost(await readJson(req), admin), 201));

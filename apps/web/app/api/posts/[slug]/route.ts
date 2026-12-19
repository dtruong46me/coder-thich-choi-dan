// GET /api/posts/:slug — one readable post (public or unlisted) with its Markdown body.
import { handle } from "@ctcd/core/http";
import { notFound } from "@ctcd/core/validate";
import { getPost } from "@/lib/data";

export function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const post = await getPost((await params).slug);
    if (!post) throw notFound("Post");
    return { post };
  });
}

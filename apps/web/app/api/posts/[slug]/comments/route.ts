// GET  /api/posts/:slug/comments   approved comments
// POST /api/posts/:slug/comments   { name: string | null, body: string } → { id, status }
import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { TAGS } from "@ctcd/core/cache";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle, rateLimit, readJson } from "@ctcd/core/http";
import { addComment } from "@ctcd/core/mutations/public";
import { notFound } from "@ctcd/core/validate";
import { getComments, getPost } from "@/lib/data";
import { VISITOR_COOKIE, visitorCookie } from "@/lib/viewer";

type Ctx = { params: Promise<{ slug: string }> };

export function GET(_request: Request, { params }: Ctx) {
  return handle(async () => {
    const { slug } = await params;
    const post = await getPost(slug);
    if (!post) throw notFound("Post");
    return { comments: await getComments(slug, post.id) };
  });
}

export function POST(request: Request, { params }: Ctx) {
  return handle(async () => {
    assertSameOrigin(request, [env.webUrl]);
    const { slug } = await params;
    const jar = await cookies();
    const visitor = jar.get(VISITOR_COOKIE)?.value ?? crypto.randomUUID();
    rateLimit(`comment:${request.headers.get("x-forwarded-for") ?? visitor}`, 5, 60_000);
    const result = await addComment(slug, await readJson(request), visitor);
    jar.set(visitorCookie(visitor));
    if (result.status === "approved") revalidateTag(TAGS.comments(slug), { expire: 0 });
    return Response.json(result, { status: 201 });
  });
}

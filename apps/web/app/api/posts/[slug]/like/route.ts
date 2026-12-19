// POST /api/posts/:slug/like — toggles this visitor's like → { liked, count }
import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { TAGS } from "@ctcd/core/cache";
import { env } from "@ctcd/core/env";
import { assertSameOrigin, handle, rateLimit } from "@ctcd/core/http";
import { toggleLike } from "@ctcd/core/mutations/public";
import { VISITOR_COOKIE, visitorCookie } from "@/lib/viewer";

export function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    assertSameOrigin(request, [env.webUrl]);
    const { slug } = await params;
    const jar = await cookies();
    const visitor = jar.get(VISITOR_COOKIE)?.value ?? crypto.randomUUID();
    rateLimit(`like:${visitor}`, 30, 60_000);
    const result = await toggleLike(slug, visitor);
    jar.set(visitorCookie(visitor));
    revalidateTag(TAGS.post(slug), "max"); // like count on the cached page catches up in the background
    return result;
  });
}

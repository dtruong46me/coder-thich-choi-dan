// Cache tags shared by the two apps.
//
// The public site caches every database read with one of these tags (see
// apps/web/lib/data.ts). After a change, the admin calls `refreshPublicSite(tags)`,
// which POSTs to WEB_URL/api/revalidate; that route calls revalidateTag() for each tag.
// If the call fails (public site down), cached data still expires on its own after
// PUBLIC_CACHE_SECONDS.
import { env } from "./env";

export const TAGS = {
  posts: "posts", // lists, tags, collections counts, diary
  post: (slug: string) => `post:${slug}`, // one post page
  comments: (slug: string) => `comments:${slug}`,
  collections: "collections",
  settings: "settings",
} as const;

export const PUBLIC_CACHE_SECONDS = 300;

export async function refreshPublicSite(tags: string[]): Promise<boolean> {
  if (!env.revalidateSecret) return false;
  try {
    const res = await fetch(`${env.webUrl}/api/revalidate`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.revalidateSecret}` },
      body: JSON.stringify({ tags: [...new Set(tags)] }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    console.warn(`[cache] Could not reach ${env.webUrl}/api/revalidate; the public site will refresh within ${PUBLIC_CACHE_SECONDS}s.`);
    return false;
  }
}

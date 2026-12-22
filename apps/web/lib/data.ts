// Cached reads for the public site.
//
// Each query is cached by Next.js (unstable_cache) under a tag from @ctcd/core/cache.
// The admin refreshes tags right after a change (POST /api/revalidate), and every entry
// also expires on its own after PUBLIC_CACHE_SECONDS. React's cache() dedupes calls
// within one request.
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { PUBLIC_CACHE_SECONDS, TAGS } from "@ctcd/core/cache";
import { withHomeSettings } from "@ctcd/core/home-settings";
import * as q from "@ctcd/core/queries/public";

const revalidate = PUBLIC_CACHE_SECONDS;

export const getPosts = cache(unstable_cache(q.listPosts, ["posts"], { tags: [TAGS.posts], revalidate }));

export const getDiary = cache(unstable_cache(q.listDiary, ["diary"], { tags: [TAGS.posts, TAGS.collections], revalidate }));
export const getLockedDiaryEntry = cache(q.getLockedDiaryEntry);

// Home and Blog already load every listed post with its tags.
export const getTags = cache(async () => {
  const counts = new Map<string, number>();
  for (const post of await getPosts()) {
    for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
});

export const getCollections = cache(
  unstable_cache(q.listCollections, ["collections"], { tags: [TAGS.collections, TAGS.posts], revalidate }),
);

const getCachedSettings = unstable_cache(q.getSettings, ["settings"], { tags: [TAGS.settings], revalidate });
export const getSettings = cache(async () => withHomeSettings(await getCachedSettings()));

export const getArticle = cache((slug: string) =>
  unstable_cache(() => q.getArticle(slug), ["article", slug], { tags: [TAGS.posts, TAGS.post(slug)], revalidate })(),
);

export const getPost = async (slug: string) => (await getArticle(slug))?.post ?? null;

export const getOlderPost = cache((publishedAt: string) =>
  unstable_cache(() => q.getOlderPost(publishedAt), ["older", publishedAt], { tags: [TAGS.posts], revalidate })(),
);

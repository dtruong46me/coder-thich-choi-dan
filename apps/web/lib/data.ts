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

export const getTags = cache(unstable_cache(q.listTags, ["tags"], { tags: [TAGS.posts], revalidate }));

export const getCollections = cache(
  unstable_cache(q.listCollections, ["collections"], { tags: [TAGS.collections, TAGS.posts], revalidate }),
);

const getCachedSettings = unstable_cache(q.getSettings, ["settings"], { tags: [TAGS.settings], revalidate });
export const getSettings = cache(async () => withHomeSettings(await getCachedSettings()));

export const getPost = cache((slug: string) =>
  unstable_cache(() => q.getPost(slug), ["post", slug], { tags: [TAGS.posts, TAGS.post(slug)], revalidate })(),
);

export const getComments = cache((slug: string, postId: number) =>
  unstable_cache(() => q.listApprovedComments(postId), ["comments", slug], { tags: [TAGS.comments(slug), TAGS.post(slug)], revalidate })(),
);

export const getOlderPost = cache((publishedAt: string) =>
  unstable_cache(() => q.getOlderPost(publishedAt), ["older", publishedAt], { tags: [TAGS.posts], revalidate })(),
);

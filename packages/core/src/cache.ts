// Shared tags for public reads and admin mutations.
export const TAGS = {
  posts: "posts", // lists, tags, collections counts, diary
  post: (slug: string) => `post:${slug}`, // one post page
  comments: (slug: string) => `comments:${slug}`,
  collections: "collections",
  settings: "settings",
} as const;

export const PUBLIC_CACHE_SECONDS = 300;

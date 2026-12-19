import { env } from "../env";

/** Only a post slug can be carried from the public site through login. */
export function loginPost(value: unknown): string | null {
  return typeof value === "string" && value.length <= 100 && !/[^a-z0-9-]/.test(value) &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : null;
}

export function loginUrl(post: string | null = null, error?: string) {
  const url = new URL("/login", env.adminUrl);
  if (post) url.searchParams.set("post", post);
  if (error) url.searchParams.set("error", error);
  return url;
}

export function afterLoginUrl(post: string | null, adminPath = "/") {
  return post ? new URL(`/blog/${post}`, env.webUrl) : new URL(adminPath, env.adminUrl);
}

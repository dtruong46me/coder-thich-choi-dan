// Writes that visitors can trigger from the public site.
import { one, query } from "../db";
import { getSettings } from "../queries/public";
import { HttpError, notFound, str } from "../validate";

async function readablePost(slug: string) {
  const post = await one<{ id: number }>("SELECT id FROM live_posts WHERE slug = $1 AND readable", [slug]);
  if (!post) throw notFound("Post");
  return post;
}

/** New comment. Waits for review unless "Hold new comments for review" is off. */
export async function addComment(
  slug: string,
  input: { name?: unknown; body?: unknown },
  visitorId: string,
): Promise<{ id: number; status: "pending" | "approved" }> {
  const { comments } = await getSettings();
  if (!comments.allow) throw new HttpError(403, "Comments are closed.");
  const post = await readablePost(slug);
  const name = str(input.name, "Display name", { max: 64 }) || null;
  if (!name && !comments.anonymous) throw new HttpError(400, "Please enter a display name.");
  const body = str(input.body, "Comment", { max: 3000, required: true });
  const status = comments.review ? "pending" : "approved";
  const row = await one<{ id: number }>(
    `INSERT INTO comments (post_id, author_name, body, status, visitor_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [post.id, name, body, status, visitorId],
  );
  return { id: row!.id, status };
}

/** Likes or un-likes a post for this visitor. */
export async function toggleLike(slug: string, visitorId: string): Promise<{ liked: boolean; count: number }> {
  const { comments } = await getSettings();
  if (!comments.likes) throw new HttpError(403, "Likes are turned off.");
  const post = await readablePost(slug);
  const removed = await query("DELETE FROM likes WHERE post_id = $1 AND visitor_id = $2 RETURNING post_id", [post.id, visitorId]);
  if (!removed.length) {
    await query("INSERT INTO likes (post_id, visitor_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [post.id, visitorId]);
  }
  const { count } = (await one<{ count: number }>("SELECT count(*) AS count FROM likes WHERE post_id = $1", [post.id]))!;
  return { liked: !removed.length, count };
}

export async function hasLiked(postId: number, visitorId: string): Promise<boolean> {
  return !!(await one("SELECT 1 FROM likes WHERE post_id = $1 AND visitor_id = $2", [postId, visitorId]));
}

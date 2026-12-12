import type { AdminUser } from "../types";
import { hasPermission } from "./roles";

export function postScope(user: AdminUser, action: "read" | "edit") {
  const scope = [];
  if (hasPermission(user, "write_posts")) scope.push("own");
  if (hasPermission(user, "manage_posts")) {
    scope.push("regular");
    if (hasPermission(user, "private_posts")) scope.push("private");
  }
  if (hasPermission(user, "manage_diary")) scope.push("diary");
  if (action === "read") {
    if (hasPermission(user, "private_posts")) scope.push("published_private");
    if (hasPermission(user, "read_diary")) scope.push("published_diary");
  }
  return [user.email, scope] as const;
}

export const commentPostWhere = (postId: "cm.post_id" | "comments.post_id" | "post_id", flag: number) =>
  `($${flag}::boolean OR EXISTS (SELECT 1 FROM live_posts lp WHERE lp.id = ${postId} AND lp.listed AND lp.type <> 'diary'))`;

/** SQL predicate for a posts row aliased p. The parameters are email, then scope. */
export function postScopeWhere(first: number) {
  const scope = `$${first + 1}::text[]`;
  const privatePost = "(p.visibility = 'private' OR EXISTS (SELECT 1 FROM collections WHERE id = p.collection_id AND visibility = 'private'))";
  return `(CASE WHEN p.type = 'diary' THEN
     ('diary' = ANY(${scope}) OR ('published_diary' = ANY(${scope}) AND p.status = 'published'))
    ELSE
     ('own' = ANY(${scope}) AND p.creator_email = $${first} AND p.status = 'draft')
     OR ('regular' = ANY(${scope}) AND NOT ${privatePost})
     OR (('private' = ANY(${scope}) OR ('published_private' = ANY(${scope}) AND p.status = 'published')) AND ${privatePost})
    END)`;
}

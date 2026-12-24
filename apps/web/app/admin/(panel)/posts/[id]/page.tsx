import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canAccess, canCreate, canManageAllContent, hasPermission } from "@ctcd/core/auth/roles";
import { env } from "@ctcd/core/env";
import { getAdminPost, listAdminCollections, listAdminTags, listAdminTypes } from "@ctcd/core/queries/admin";
import { proseSpacing } from "@ctcd/ui/spacing";
import { getSettings, listTags } from "@ctcd/core/queries/public";
import { Editor } from "@/admin/components/Editor";
import { requireAdmin } from "@/admin/lib/session";

type Params = Promise<{ id: string }>;

/** Shared by the page and its title. */
const loadPost = cache(async (id: number) => getAdminPost(id, await requireAdmin("posts")));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  await requireAdmin("posts");
  if (id === "new") return { title: "New post" };
  const post = Number.isInteger(Number(id)) && Number(id) > 0 ? await loadPost(Number(id)) : null;
  return { title: post ? `Edit: ${post.title || "Untitled"}` : "Post not found" };
}

export default async function EditPostPage({ params }: { params: Params }) {
  const { id } = await params;
  const admin = await requireAdmin("posts");
  const canWriteBlog = hasPermission(admin, "write_posts");
  const canEditDiary = hasPermission(admin, "manage_diary");
  const canEditBlog = hasPermission(admin, "manage_posts");
  const isNew = id === "new";
  if (isNew && !canCreate(admin)) notFound();
  const postId = Number(id);
  if (!isNew && !(Number.isInteger(postId) && postId > 0)) notFound();

  const [post, collections, tags, types, settings] = await Promise.all([
    isNew ? null : loadPost(postId),
    listAdminCollections(),
    canManageAllContent(admin) ? listAdminTags().then((rows) => rows.map((row) => row.slug)) : listTags().then((rows) => rows.map((row) => row.tag)),
    listAdminTypes(),
    getSettings(),
  ]);
  if (!isNew && !post) notFound();
  const availableCollections = collections.filter((c) =>
    c.visibility === "public" || c.id === post?.collectionId || hasPermission(admin, "private_posts") ||
    (canEditDiary && c.titlesPublic),
  );

  return (
    <div style={{ display: "contents", ...proseSpacing(settings.site) }}>
      <Editor
        key={post?.id ?? "new"}
        post={post}
        collections={availableCollections.map((c) => ({ id: c.id, name: c.name, private: c.visibility === "private" }))}
        knownTags={tags}
        types={types.map((type) => type.name)}
        canManageLibrary={canAccess(admin, "collections")}
        webUrl={env.webUrl}
        author={settings.profile.handle || settings.profile.author}
        defaultDate={new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date())}
        canPublish={hasPermission(admin, "publish_posts")}
        canDelete={hasPermission(admin, "delete_posts")}
        canDuplicate={post?.type === "diary" ? canEditDiary : canWriteBlog}
        canEditBlog={isNew ? canWriteBlog : canEditBlog || post?.type !== "diary"}
        canEditDiary={canEditDiary}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { env } from "@ctcd/core/env";
import { getAdminPost, listAdminTags, listCollectionTree, listRevisions } from "@ctcd/core/queries/admin";
import { getSettings } from "@ctcd/core/queries/public";
import { Editor } from "@/components/Editor";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  if (id === "new") return { title: "New post" };
  const post = Number(id) > 0 ? await getAdminPost(Number(id)) : null;
  return { title: post ? `Edit: ${post.title || "Untitled"}` : "Post not found" };
}

export default async function EditPostPage({ params }: { params: Params }) {
  const { id } = await params;
  const isNew = id === "new";
  const postId = Number(id);
  if (!isNew && !(Number.isInteger(postId) && postId > 0)) notFound();

  const [post, collections, tags, revisions, settings] = await Promise.all([
    isNew ? null : getAdminPost(postId),
    listCollectionTree(),
    listAdminTags(),
    isNew ? [] : listRevisions(postId),
    getSettings(),
  ]);
  if (!isNew && !post) notFound();

  return (
    <Editor
      key={post?.id ?? "new"}
      post={post}
      revisions={revisions}
      collections={collections.map((c) => ({ id: c.id, name: `${"— ".repeat(c.depth)}${c.name}` }))}
      knownTags={tags.map((t) => t.slug)}
      webUrl={env.webUrl}
      author={settings.profile.handle || settings.profile.author}
    />
  );
}

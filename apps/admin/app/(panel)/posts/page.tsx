import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@ctcd/core/env";
import { listAdminPosts, listCollectionTree } from "@ctcd/core/queries/admin";
import { Icon } from "@ctcd/ui/Icon";
import { PageHeader } from "@/components/PageHeader";
import { PostsTable } from "@/components/PostsTable";

export const metadata: Metadata = { title: "Posts" };

export default async function PostsPage() {
  const [posts, collections] = await Promise.all([listAdminPosts(), listCollectionTree()]);
  return (
    <>
      <PageHeader
        title="Posts"
        description="Drafts, published posts and diary entries."
        actions={
          <Link href="/posts/new" className="btn btn--primary">
            <Icon name="plus" /> New post
          </Link>
        }
      />
      <PostsTable posts={posts} collections={collections.map((c) => ({ id: c.id, name: "  ".repeat(c.depth) + c.name }))} webUrl={env.webUrl} />
    </>
  );
}

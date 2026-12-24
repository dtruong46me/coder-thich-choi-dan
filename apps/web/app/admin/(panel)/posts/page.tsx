import type { Metadata } from "next";
import { canCreate, hasPermission } from "@ctcd/core/auth/roles";
import { env } from "@ctcd/core/env";
import { listAdminPosts, listAdminCollections } from "@ctcd/core/queries/admin";
import { Icon } from "@ctcd/ui/Icon";
import { AdminLink } from "@/admin/components/AdminLink";
import { PageHeader } from "@/admin/components/PageHeader";
import { PostsTable } from "@/admin/components/PostsTable";
import { requireAdmin } from "@/admin/lib/session";

export const metadata: Metadata = { title: "Posts" };

export default async function PostsPage() {
  const admin = await requireAdmin("posts");
  const [posts, collections] = await Promise.all([listAdminPosts(admin), listAdminCollections()]);
  const availableCollections = collections.filter((collection) =>
    collection.visibility === "public" || posts.some((post) => post.collectionId === collection.id),
  );
  return (
    <>
      <PageHeader
        title="Posts"
        description="Drafts and posts you can edit."
        actions={
          canCreate(admin) && <AdminLink href="/admin/posts/new" className="btn btn--primary new-post" aria-label="New post">
            <Icon name="plus" /> <span>New post</span>
          </AdminLink>
        }
      />
      <PostsTable
        posts={posts}
        collections={availableCollections.map((c) => ({ id: c.id, name: c.name }))}
        webUrl={env.webUrl}
        canPublish={hasPermission(admin, "publish_posts")}
        canDelete={hasPermission(admin, "delete_posts")}
        canWriteBlog={hasPermission(admin, "write_posts")}
        canEditDiary={hasPermission(admin, "manage_diary")}
      />
    </>
  );
}

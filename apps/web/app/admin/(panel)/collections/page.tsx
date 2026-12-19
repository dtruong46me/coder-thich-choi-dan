import { requireAdmin } from "@/admin/lib/session";
import type { Metadata } from "next";
import { listAdminTags, listAdminCollections } from "@ctcd/core/queries/admin";
import { CollectionsManager } from "@/admin/components/CollectionsManager";
import { PageHeader } from "@/admin/components/PageHeader";
import { TagsManager } from "@/admin/components/TagsManager";

export const metadata: Metadata = { title: "Collections & tags" };

export default async function CollectionsPage() {
  await requireAdmin("collections");
  const [collections, tags] = await Promise.all([listAdminCollections(), listAdminTags()]);
  return (
    <>
      <PageHeader title="Collections & tags" description="Collections have their own pages. Tags connect related posts across collections." />
      <div className="collections-tags-layout">
        <CollectionsManager collections={collections} />
        <TagsManager tags={tags} />
      </div>
    </>
  );
}

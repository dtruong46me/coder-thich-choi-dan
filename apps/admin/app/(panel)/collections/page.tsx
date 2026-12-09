import type { Metadata } from "next";
import { listAdminTags, listCollectionTree } from "@ctcd/core/queries/admin";
import { CollectionsManager } from "@/components/CollectionsManager";
import { PageHeader } from "@/components/PageHeader";
import { TagsManager } from "@/components/TagsManager";

export const metadata: Metadata = { title: "Collections & tags" };

export default async function CollectionsPage() {
  const [collections, tags] = await Promise.all([listCollectionTree(), listAdminTags()]);
  return (
    <>
      <PageHeader title="Collections & tags" description="A post belongs to one collection and can have any number of tags." />
      <CollectionsManager collections={collections} />
      <TagsManager tags={tags} />
    </>
  );
}

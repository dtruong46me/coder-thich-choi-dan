import { requireAdmin } from "@/admin/lib/session";
import type { Metadata } from "next";
import { listAdminTags, listAdminCollections } from "@ctcd/core/queries/admin";
import { CollectionsManager } from "@/admin/components/CollectionsManager";
import { TagsManager } from "@/admin/components/TagsManager";

export const metadata: Metadata = { title: "Collections & tags" };

export default async function CollectionsPage() {
  await requireAdmin("collections");
  const [collections, tags] = await Promise.all([listAdminCollections(), listAdminTags()]);
  return (
    <CollectionsManager collections={collections}>
      <TagsManager tags={tags} />
    </CollectionsManager>
  );
}

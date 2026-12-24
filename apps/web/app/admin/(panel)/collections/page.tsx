import { requireAdmin } from "@/admin/lib/session";
import type { Metadata } from "next";
import { listAdminCollections, listAdminTags, listAdminTypes } from "@ctcd/core/queries/admin";
import { CollectionsManager } from "@/admin/components/CollectionsManager";
import { TermsManager } from "@/admin/components/TermsManager";

export const metadata: Metadata = { title: "Collections & tags" };

export default async function CollectionsPage() {
  await requireAdmin("collections");
  const [collections, tags, types] = await Promise.all([listAdminCollections(), listAdminTags(), listAdminTypes()]);
  return (
    <CollectionsManager collections={collections}>
      <TermsManager kind="tag" terms={tags.map(({ slug, ...tag }) => ({ ...tag, label: slug }))} />
      <TermsManager kind="type" terms={types.map(({ name, ...type }) => ({ ...type, label: name }))} />
    </CollectionsManager>
  );
}

import type { CollectionIcon as IconKind } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";

export function CollectionIcon({ icon, large = false }: { icon: IconKind; large?: boolean }) {
  return (
    <span className={large ? "coll-icon coll-icon--lg" : "coll-icon"}>
      <Icon name={icon} size={large ? 22 : 18} />
    </span>
  );
}

/** The diary has its own page; other collections filter the blog. */
export const collectionHref = (slug: string) => (slug === "diary" ? "/diary" : `/blog?collection=${slug}`);

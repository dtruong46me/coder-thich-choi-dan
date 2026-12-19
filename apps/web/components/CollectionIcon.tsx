import type { CollectionIcon as IconKind } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";

export function CollectionIcon({ icon, large = false }: { icon: IconKind; large?: boolean }) {
  return (
    <span className={large ? "coll-icon coll-icon--lg" : "coll-icon"}>
      <Icon name={icon} size={large ? 22 : 18} />
    </span>
  );
}

export function collectionHref({ slug }: { slug: string }) {
  return `/collections/${encodeURIComponent(slug)}`;
}

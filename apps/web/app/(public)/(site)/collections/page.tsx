import type { Metadata } from "next";
import { formatShortDate } from "@ctcd/core/format";
import { Icon } from "@ctcd/ui/Icon";
import { CollectionIcon, collectionHref } from "@/components/CollectionIcon";
import { IntentLink } from "@/components/IntentLink";
import { getCollections } from "@/lib/data";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const collections = await getCollections();
  return (
    <main className="container">
      <div className="page-head">
        <h1 className="page-title">Collections</h1>
        <p className="page-lead">Posts grouped by topic. Open one to read it in order.</p>
      </div>
      {collections.length === 0 && (
        <div className="empty">
          <b>No collections yet</b>
        </div>
      )}
      <div className="coll-grid">
        {collections.map((c) => (
          <IntentLink key={c.slug} href={collectionHref(c)} className="card lift coll-card">
            <CollectionIcon icon={c.icon} large />
            <h2>{c.name}</h2>
            <p>{c.description}</p>
            <div className="coll-card__foot">
              <span className="meta">
                <span>
                  {c.count} {c.slug === "diary" ? "entries" : c.count === 1 ? "post" : "posts"}
                </span>
                <span>updated {formatShortDate(c.updatedAt)}</span>
                {c.visibility === "private" && (
                  <span className="row" style={{ gap: 5 }}>
                    <Icon name="lock" size={12} />
                    Private
                  </span>
                )}
              </span>
              <span className="link">
                Open
                <Icon name="arrowRight" size={15} />
              </span>
            </div>
          </IntentLink>
        ))}
      </div>
    </main>
  );
}

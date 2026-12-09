import Link from "next/link";
import { dayMonth } from "@ctcd/core/format";
import { Icon } from "@ctcd/ui/Icon";
import { CollectionIcon, collectionHref } from "@/components/CollectionIcon";
import { FeaturedPost, PostRow, Tag } from "@/components/PostList";
import { Terminal } from "@/components/Terminal";
import { getCollections, getDiary, getPosts, getSettings, getTags } from "@/lib/data";

export default async function HomePage() {
  const [posts, collections, diary, tags, settings] = await Promise.all([getPosts(), getCollections(), getDiary(), getTags(), getSettings()]);
  const [featured, ...rest] = posts;
  const { site, profile, currently } = settings;
  const practicing = currently.items.find((i) => /practic/i.test(i.label))?.value;

  // "Code by day, chords by night." → second clause accented like the design
  const [line1, line2] = site.tagline.includes(",") ? site.tagline.split(/,\s*/, 2) : [site.tagline, ""];

  return (
    <main>
      <section className="container hero">
        <div>
          <h1 className="hero__title">
            {line1}
            {line2 && (
              <>
                ,<br />
                <em>{line2.split(" ")[0]}</em> {line2.split(" ").slice(1).join(" ")}
              </>
            )}
          </h1>
          <p className="hero__lead">{site.description}</p>
          <div className="hero__actions">
            <Link href="/blog" className="btn btn--primary btn--lg">
              Read the latest
              <Icon name="arrowRight" />
            </Link>
            <Link href="/about" className="btn btn--lg">
              About me
            </Link>
          </div>
          <div className="hero__stats">
            <span>
              <b>{posts.length}</b>posts
            </span>
            <span>
              <b>{collections.filter((c) => c.visibility === "public").length}</b>collections
            </span>
            <span>
              <b>{diary.length}</b>diary entries
            </span>
          </div>
        </div>
        <Terminal
          posts={posts.map(({ slug, title }) => ({ slug, title }))}
          whoami={profile.intro || profile.author}
          practicing={practicing}
        />
      </section>

      <section className="container split" style={{ paddingTop: 48, paddingBottom: 48 }}>
        <div className="split__main">
          <div className="section-head">
            <h2 className="h2">Latest writing</h2>
            <Link href="/blog" className="link">
              All posts
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
          {featured ? (
            <FeaturedPost post={featured} />
          ) : (
            <div className="empty">
              <b>No posts yet</b>
              <span>Published posts will show up here.</span>
            </div>
          )}
          {rest.slice(0, 4).map((p) => (
            <PostRow key={p.slug} post={p} />
          ))}
        </div>

        <aside className="split__side">
          {currently.show && currently.items.length > 0 && (
            <div>
              <h3 className="section-label">Currently</h3>
              <div className="card currently">
                {currently.items.map((c) => (
                  <div key={c.label} className="currently__row">
                    <span className="currently__k">{c.label}</span>
                    <span className="currently__v">{c.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {collections.length > 0 && (
            <div>
              <h3 className="section-label">Collections</h3>
              <div className="stack" style={{ gap: 8 }}>
                {collections.map((c) => (
                  <Link key={c.slug} href={collectionHref(c.slug)} className="card lift coll-mini">
                    <CollectionIcon icon={c.icon} />
                    <span>
                      <b>{c.name}</b>
                      <small>
                        {c.visibility === "private" && <Icon name="lock" size={12} />}
                        {c.count} {c.slug === "diary" ? "entries" : c.count === 1 ? "post" : "posts"}
                      </small>
                    </span>
                    <Icon name="chevronRight" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {tags.length > 0 && (
            <div>
              <h3 className="section-label">Tags</h3>
              <div className="tags">
                {tags.map(({ tag }) => (
                  <Tag key={tag} name={tag} href={`/blog?tag=${tag}`} />
                ))}
              </div>
            </div>
          )}
        </aside>
      </section>

      {diary.length > 0 && (
        <section className="container">
          <div className="section-head">
            <div>
              <h2 className="h2">Diary</h2>
              <p className="muted" style={{ marginTop: 6 }}>
                Titles and dates are public. The entries stay private.
              </p>
            </div>
            <Link href="/diary" className="link">
              All entries
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
          <div className="diary-cards">
            {diary.slice(0, 3).map((d) => {
              const { day, month } = dayMonth(d.publishedAt);
              return (
                <Link key={d.slug} href="/diary" className="card lift diary-card">
                  <span className="date-badge">
                    <b>{day}</b>
                    <small>{month}</small>
                  </span>
                  <span className="stack" style={{ gap: 4 }}>
                    <span style={{ font: "500 18px/1.3 var(--serif)" }}>{d.title}</span>
                    <span className="private">
                      <Icon name="lock" size={13} />
                      Private
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

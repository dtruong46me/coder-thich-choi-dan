import Link from "next/link";
import { dayMonth, isoDate } from "@ctcd/core/format";
import { visibleProfileLinks } from "@ctcd/core/profile-links";
import { Icon } from "@ctcd/ui/Icon";
import { CollectionIcon, collectionHref } from "@/components/CollectionIcon";
import { FeaturedPost, PostRow, Tag } from "@/components/PostList";
import { IntentLink } from "@/components/IntentLink";
import { Terminal } from "@/components/Terminal";
import { getCollections, getDiary, getPosts, getSettings, getTags } from "@/lib/data";
import { typingRhythm, type ShellData } from "@/lib/shell-files";

export default async function HomePage() {
  const [posts, collections, diary, tags, settings] = await Promise.all([getPosts(), getCollections(), getDiary(), getTags(), getSettings()]);
  const [featured, ...rest] = posts;
  const { site, home, profile, currently } = settings;
  const practicing = currently.items.find((i) => /practic/i.test(i.label))?.value;

  // Shown by the terminal's `python -m main`. Facts named "Project" are listed as projects there.
  const isProject = (label: string) => /^(projects?|dự án|building)$/i.test(label.trim());
  const facts = profile.facts.filter((fact) => fact.visible !== false);
  const now = currently.show ? currently.items : [];
  const pairs = (rows: { label: string; value: string }[]) => rows.map(({ label, value }): [string, string] => [label, value]);
  const shellData: ShellData = {
    site: site.name,
    siteDescription: site.description,
    name: profile.fullName || profile.author,
    about: [profile.intro, ...profile.bio.split(/\n{2,}/)].filter((text) => text.trim()),
    facts: [...pairs(facts.filter((fact) => !isProject(fact.label))), ...(profile.topics.length ? [["Writes about", profile.topics.join(", ")] as [string, string]] : [])],
    projects: pairs([...facts, ...now].filter((row) => isProject(row.label))),
    now: pairs(now.filter((item) => !isProject(item.label))),
    contact: [...(profile.email ? [["Email", profile.email] as [string, string]] : []), ...pairs(visibleProfileLinks(profile.links).filter((link) => link.service !== "rss").map(({ label, url }) => ({ label, value: url })))],
    posts: posts.filter((post) => post.type !== "diary").slice(0, 30).map(({ slug, title, excerpt, publishedAt, minutes, collection }) => ({ slug, title, excerpt, date: isoDate(publishedAt), minutes, collection: collection?.name ?? "" })),
  };

  const showActions = home.showLatestPost || home.showCv;
  const useProfile = home.showTerminal && !home.showHeadline && !(home.showIntro && home.intro);
  const headline = home.showHeadline ? home.headline.trim() || site.name : useProfile ? site.name : "";
  const intro = useProfile ? profile.intro || site.description : home.showIntro ? home.intro : "";
  const showIntroPanel = !!(headline || intro || showActions);

  return (
    <main>
      {!headline && <h1 className="sr-only">{site.name}</h1>}
      {(showIntroPanel || home.showTerminal) && (
        <section className={home.showTerminal && showIntroPanel ? "container hero" : "container hero hero--compact"}>
          {showIntroPanel && (
            <div className="hero__profile">
              {headline && (
                <>
                  <div className="hero__eyebrow">
                    <svg width="54" height="24" viewBox="0 0 54 24" aria-hidden="true">
                      {[4, 10, 6, 16, 22, 12, 6, 14, 20, 8, 4, 10, 4].map((h, i) =>
                        <rect key={i} x={i * 4 + 1} y={12 - h / 2} width="2.4" height={h} rx="1.2" fill="currentColor" />)}
                    </svg>
                    Code &amp; music
                  </div>
                  <h1 className="hero__title">{headline}</h1>
                </>
              )}
              {intro && <p className="hero__lead">{intro}</p>}
              {showActions && (
                <div className="hero__actions">
                  {home.showLatestPost && <Link href={featured ? `/blog/${featured.slug}` : "/blog"} className="btn btn--primary btn--lg">
                    {featured ? "View latest post" : "View posts"}
                    <Icon name="arrowRight" />
                  </Link>}
                  {home.showCv && <Link href="/cv" className="btn btn--lg"><Icon name="file" size={16} /> My CV</Link>}
                </div>
              )}
            </div>
          )}
          {home.showTerminal && (
            <Terminal
              data={shellData}
              practicing={practicing}
              rhythm={typingRhythm()}
            />
          )}
        </section>
      )}

      <section className="container split home-feed">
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
                  <IntentLink key={c.slug} href={collectionHref(c)} className="card lift coll-mini">
                    <CollectionIcon icon={c.icon} />
                    <b>{c.name}</b>
                    {c.visibility === "private" && <Icon name="lock" size={12} label="Private" />}
                    <Icon name="chevronRight" />
                  </IntentLink>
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
                <Link key={d.slug} href={d.listed || d.locked ? `/blog/${d.slug}` : "/diary"} prefetch={false} className="card lift diary-card">
                  <span className="date-badge">
                    <b>{day}</b>
                    <small>{month}</small>
                  </span>
                  <span className="stack" style={{ gap: 4 }}>
                    <span style={{ font: "500 18px/1.3 var(--serif)" }}>{d.title}</span>
                    {!d.listed && <span className="private">
                      <Icon name="lock" size={13} />
                      {d.locked ? "Private" : "Title only"}
                    </span>}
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

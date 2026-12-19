import type { Metadata } from "next";
import Link from "next/link";
import { visibleProfileLinks } from "@ctcd/core/profile-links";
import { Icon } from "@ctcd/ui/Icon";
import { getPosts, getSettings } from "@/lib/data";

export const metadata: Metadata = { title: "CV" };

export default async function CvPage() {
  const [{ profile }, posts] = await Promise.all([getSettings(), getPosts()]);
  const facts = profile.facts.filter((fact) => fact.visible !== false);
  const github = visibleProfileLinks(profile.links).find(({ service }) => service === "github");
  const writing = posts.filter((post) => post.type === "article" || post.type === "tutorial").slice(0, 4);

  return (
    <main className="container cv-page">
      <header className="page-head">
        <h1 className="page-title">{profile.fullName || profile.author}</h1>
        {profile.intro && <p className="page-lead">{profile.intro}</p>}
        <div className="row-wrap cv-contact">
          {profile.email && <a className="btn btn--sm" href={`mailto:${profile.email}`}><Icon name="mail" size={15} /> Email</a>}
          {github && <a className="btn btn--sm" href={github.url} rel="me noopener"><Icon name="github" size={15} /> GitHub</a>}
        </div>
      </header>
      <div className="cv-details">
        {(facts.length > 0 || profile.topics.length > 0) && (
          <section className="card cv-panel">
            <h2 className="h2">Profile</h2>
            {facts.length > 0 && <dl>
              {facts.map((fact, index) => (
                <div key={index}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.kind === "link" && /^https:\/\/[^\s]+$/i.test(fact.value) ? <a className="accent" href={fact.value}>{fact.value}</a> : fact.value}</dd>
                </div>
              ))}
            </dl>}
            {profile.topics.length > 0 && <div className="topic-chips">{profile.topics.map((topic) => <span key={topic}>{topic}</span>)}</div>}
          </section>
        )}
        {writing.length > 0 && (
          <section className="card cv-panel">
            <h2 className="h2">Selected writing</h2>
            <ul>
              {writing.map((post) => <li key={post.slug}><Link href={`/blog/${post.slug}`}>{post.title}</Link></li>)}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

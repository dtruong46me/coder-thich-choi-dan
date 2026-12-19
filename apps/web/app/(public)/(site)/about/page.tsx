import type { Metadata } from "next";
import { visibleProfileLinks } from "@ctcd/core/profile-links";
import { Icon } from "@ctcd/ui/Icon";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = { title: "About" };

export default async function AboutPage() {
  const { profile, site } = await getSettings();
  const facts = profile.facts.filter((fact) => fact.visible !== false);
  const links = visibleProfileLinks(profile.links);
  const firstName = profile.author.split(" ").at(-1) ?? profile.author;
  return (
    <main className="container">
      <div className="page-head">
        <h1 className="page-title">Hi, I&apos;m {firstName}.</h1>
      </div>
      <div className="about-layout">
        <div className="about-body">
          {profile.intro && <p className="lead">{profile.intro}</p>}
          {profile.bio.split(/\n{2,}/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
          {profile.topics.length > 0 && (
            <>
              <h2>What I write about</h2>
              <div className="topic-chips">
                {profile.topics.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </>
          )}
          {profile.email && (
            <>
              <h2>Contact</h2>
              <p>Email is the best way to reach me. I read everything and reply slowly but surely.</p>
              <div style={{ fontFamily: "var(--sans)" }}>
                <a href={`mailto:${profile.email}`} className="btn btn--primary btn--lg">
                  <Icon name="mail" />
                  {profile.email}
                </a>
              </div>
            </>
          )}
        </div>

        <aside className="card profile">
          <span aria-hidden="true" className="profile__avatar">
            {profile.author[0] ?? "?"}
          </span>
          <h2>{profile.fullName || profile.author}</h2>
          <p className="muted" style={{ marginTop: 4, fontSize: 14 }}>
            {site.name}
          </p>
          {facts.length > 0 && (
            <dl>
              {facts.map((f, i) => (
                <div key={i} style={{ display: "contents" }}>
                  <dt>{f.label}</dt>
                  <dd>{f.kind === "link" && /^https:\/\/[^\s]+$/i.test(f.value) ? <a className="accent" href={f.value}>{f.value}</a>
                    : f.kind === "badge" ? <span className="badge">{f.value}</span> : f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {links.length > 0 && (
            <nav className="row-wrap profile__links" aria-label="Profile links">
              {links.map(({ url, label, icon }, index) => (
                <a key={index} href={url} aria-label={label} title={label} className="icon-btn" rel="me noopener">
                  <Icon name={icon} size={17} />
                </a>
              ))}
            </nav>
          )}
        </aside>
      </div>
    </main>
  );
}

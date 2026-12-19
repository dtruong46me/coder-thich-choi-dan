import Link from "next/link";
import { visibleProfileLinks } from "@ctcd/core/profile-links";
import type { Settings } from "@ctcd/core/types";
import { Brand } from "@ctcd/ui/Brand";
import { Icon } from "@ctcd/ui/Icon";

export function SiteFooter({ settings }: { settings: Settings }) {
  const { site, profile } = settings;
  const links = visibleProfileLinks(profile.links);
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="stack" style={{ gap: 12 }}>
            <Brand name={site.name} />
            <p className="muted" style={{ maxWidth: 360, fontSize: 14 }}>
              {site.description}
            </p>
          </div>
          <div>
            <h2>Read</h2>
            <nav aria-label="Footer">
              <Link href="/blog">Blog</Link>
              <Link href="/collections">Collections</Link>
              <Link href="/diary">Diary</Link>
              <Link href="/about">About</Link>
            </nav>
          </div>
          {(profile.email || links.length > 0) && <div>
            <h2>Elsewhere</h2>
            <nav aria-label="Elsewhere">
              {profile.email && (
                <a href={`mailto:${profile.email}`} className="row">
                  <Icon name="mail" size={14} /> Email
                </a>
              )}
              {links.map(({ url, label, icon }, index) => (
                <a key={index} href={url} className="row" rel="me noopener">
                  <Icon name={icon} size={14} /> {label}
                </a>
              ))}
            </nav>
          </div>}
        </div>
        <div className="site-footer__bottom">
          <span className="mono">
            © {new Date().getFullYear()} {profile.author}
          </span>
          <span className="row">
            <kbd className="kbd">⌘K</kbd> search
            <span style={{ width: 8 }} />
            <kbd className="kbd">/</kbd> search
          </span>
        </div>
      </div>
    </footer>
  );
}

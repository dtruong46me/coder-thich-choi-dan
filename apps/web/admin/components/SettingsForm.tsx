"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PERMISSIONS } from "@ctcd/core/auth/roles";
import { withHomeSettings } from "@ctcd/core/home-settings";
import { SPACINGS, type Permission, type Settings, type Spacing, type TeamMember, type TeamRole } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { proseSpacing } from "@ctcd/ui/spacing";
import { api } from "@/admin/lib/client";
import { TeamSettings } from "./TeamSettings";
import { ProfileLinksForm } from "./ProfileLinksForm";

type Account = { email: string; role: string; roleName: string; permissions: Permission[]; adminUrl: string; google: boolean; emailLogin: boolean; devLogin: boolean; webUrl: string; revalidate: boolean };
type Pair = { label: string; value: string };

type SectionId = keyof Settings | "account" | "team" | "connections";
const SECTIONS: { id: SectionId; label: string; icon: IconName }[] = [
  { id: "site", label: "Site", icon: "globe" },
  { id: "home", label: "Home", icon: "dashboard" },
  { id: "profile", label: "About & author", icon: "user" },
  { id: "currently", label: "Currently", icon: "music" },
  { id: "team", label: "Team access", icon: "shield" },
  { id: "account", label: "My account", icon: "user" },
  { id: "connections", label: "Connections", icon: "link" },
];

export function SettingsForm({ initial, collections, account, members, roles }: {
  initial: Settings | null;
  collections: { slug: string; name: string }[];
  account: Account;
  members: TeamMember[];
  roles: TeamRole[];
}) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [draft, setS] = useState(initial);
  const [savedSettings, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [selectedSection, setActive] = useState<SectionId>(initial ? "site" : "account");
  const s = draft && withHomeSettings(draft);
  const saved = savedSettings && withHomeSettings(savedSettings);
  const groups = s && saved ? (Object.keys(s) as (keyof Settings)[]).filter((key) =>
    JSON.stringify(s[key]) !== JSON.stringify(saved[key]),
  ) : [];
  const sections = SECTIONS.filter(({ id }) => {
    if (id === "account") return true;
    if (id === "team") return account.role === "owner";
    return initial !== null;
  });
  const active = sections.some(({ id }) => id === selectedSection) ? selectedSection : "account";
  const group = groups.find((key) => key === active);

  const set = <G extends keyof Settings, K extends keyof Settings[G]>(g: G, k: K, v: Settings[G][K]) =>
    setS((prev) => {
      if (!prev) return prev;
      const settings = withHomeSettings(prev);
      return { ...settings, [g]: { ...settings[g], [k]: v } };
    });

  const save = async () => {
    if (!s || !group) return;
    setBusy(true);
    try {
      const fresh = await api<Settings>("/settings", "PATCH", { [group]: s[group] });
      setS({
        ...fresh,
        ...Object.fromEntries(groups.filter((key) => key !== group).map((key) => [key, s[key]])),
      });
      setSaved(fresh);
      toast("Settings saved");
      router.refresh();
    } catch (error) {
      toast((error as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-layout" data-section={active}>
      <nav className="settings-nav" aria-label="Settings sections">
        {sections.map(({ id, label, icon }) => (
          <button key={id} type="button" disabled={busy} aria-current={active === id ? "page" : undefined} onClick={() => setActive(id)}>
            <Icon name={icon} size={16} />
            <span>{label}</span>
            {groups.some((key) => key === id) && <span className="settings-nav__dirty" aria-label="Unsaved changes" />}
          </button>
        ))}
      </nav>
      <div className="settings-content">
        <fieldset className="settings-fields" disabled={busy}>
          {s && active === "site" && (
            <Section id="site" title="Site" sub="Brand and defaults shown on the public site.">
              <div className="form-grid">
                <Field label="Site name" hint="Navigation header, footer, browser tab titles and RSS feed." required>
                  <input className="input" value={s.site.name} onChange={(e) => set("site", "name", e.target.value)} />
                </Field>
              </div>
              <Field label="Description" hint="Shown in the footer, site metadata and RSS feed.">
                <textarea className="input" rows={2} value={s.site.description} onChange={(e) => set("site", "description", e.target.value)} />
              </Field>
              <div className="form-grid">
                <Field label="Default language" hint="Language declared for public pages.">
                  <select className="input" value={s.site.defaultLang} onChange={(e) => set("site", "defaultLang", e.target.value as "vi" | "en")}>
                    <option value="en">English</option>
                    <option value="vi">Tiếng Việt</option>
                  </select>
                </Field>
                <Field label="Default theme" hint="Initial appearance for visitors who have not chosen a theme.">
                  <select className="input" value={s.site.defaultTheme} onChange={(e) => set("site", "defaultTheme", e.target.value as "dark" | "light")}>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </Field>
                <Field label="Posts per page" hint="Number of posts per page in the Blog list.">
                  <input className="input" type="number" min={1} max={100} value={s.site.postsPerPage} onChange={(e) => set("site", "postsPerPage", Number(e.target.value))} />
                </Field>
                {([["lineSpacing", "Line spacing", "Between lines of text, in every post."], ["paragraphSpacing", "Paragraph spacing", "Between paragraphs, in every post."]] as const).map(([key, label, hint]) => (
                  <Field key={key} label={label} hint={hint}>
                    <select className="input" value={s.site[key]} onChange={(e) => set("site", key, e.target.value as Spacing)}>
                      {SPACINGS.map((value) => <option key={value} value={value}>{value[0]!.toUpperCase() + value.slice(1)}</option>)}
                    </select>
                  </Field>
                ))}
                <Field label="Featured series" hint="Series card above the Blog list.">
                  <select className="input" value={s.site.featuredCollection} onChange={(e) => set("site", "featuredCollection", e.target.value)}>
                    <option value="">None</option>
                    {collections.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </Section>
          )}

          {s && active === "home" && (
            <Section id="home" title="Home" sub="Choose what appears at the top of the homepage.">
              <div>
                <Toggle title="Show headline" hint="Add a title above the introduction and buttons." checked={s.home.showHeadline} onChange={(value) => set("home", "showHeadline", value)} />
                {s.home.showHeadline && (
                  <Field label="Headline" hint="Leave blank to use the site name.">
                    <input className="input" maxLength={200} value={s.home.headline} onChange={(event) => set("home", "headline", event.target.value)} />
                  </Field>
                )}
                <Toggle title="Show introduction" hint="Add a short description for visitors on Home." checked={s.home.showIntro} onChange={(value) => set("home", "showIntro", value)} />
                {s.home.showIntro && (
                  <Field label="Introduction">
                    <textarea className="input" rows={2} maxLength={500} value={s.home.intro} onChange={(event) => set("home", "intro", event.target.value)} />
                  </Field>
                )}
                <Toggle title="Show View latest post" hint="Link directly to your most recent public post." checked={s.home.showLatestPost} onChange={(value) => set("home", "showLatestPost", value)} />
                <Toggle title="Show My CV" hint="Link to your CV page." checked={s.home.showCv} onChange={(value) => set("home", "showCv", value)} />
                <Toggle title="Show terminal" hint="When both text fields are hidden, the site name and profile introduction appear beside the terminal." checked={s.home.showTerminal} onChange={(value) => set("home", "showTerminal", value)} />
              </div>
            </Section>
          )}

          {s && active === "profile" && (
            <Section id="profile" title="About & author" sub="Your public profile and the default byline on articles.">
              <div className="form-grid">
                <Field label="Display name" hint="About greeting, footer copyright and fallback author name." required>
                  <input className="input" value={s.profile.author} onChange={(e) => set("profile", "author", e.target.value)} />
                </Field>
                <Field label="Full name" hint="Profile card on About.">
                  <input className="input" value={s.profile.fullName} onChange={(e) => set("profile", "fullName", e.target.value)} />
                </Field>
                <Field label="Handle" hint="Default article byline when a post has no author of its own.">
                  <input className="input" value={s.profile.handle} onChange={(e) => set("profile", "handle", e.target.value)} />
                </Field>
                <Field label="Public email" hint="Contact links on About and in the footer." required>
                  <input className="input" type="email" value={s.profile.email} onChange={(e) => set("profile", "email", e.target.value)} />
                </Field>
              </div>
              <ProfileLinksForm links={s.profile.links} onChange={(links) => set("profile", "links", links)} />
              <Field label="Intro" hint="Opening paragraph on About and the homepage terminal (python -m main).">
                <textarea className="input" rows={2} value={s.profile.intro} onChange={(e) => set("profile", "intro", e.target.value)} />
              </Field>
              <Field label="Bio" hint="Main text on About. Use an empty line between paragraphs.">
                <textarea className="input" rows={4} value={s.profile.bio} onChange={(e) => set("profile", "bio", e.target.value)} />
              </Field>
              <Field label="Topics" hint="Topic chips on About, separated by commas.">
                <input
                  className="input"
                  value={s.profile.topics.join(", ")}
                  onChange={(e) =>
                    set(
                      "profile",
                      "topics",
                      e.target.value.split(",").map((t) => t.trimStart()),
                    )
                  }
                  onBlur={() => set("profile", "topics", s.profile.topics.map((t) => t.trim()).filter(Boolean))}
                />
              </Field>
              <div className="field">
                <h3>Custom information</h3>
                <p className="hint">Choose what appears in the profile card on the About page.</p>
                {s.profile.facts.map((fact, i) => {
                  const update = (next: Partial<typeof fact>) => set("profile", "facts", s.profile.facts.map((row, n) => n === i ? { ...row, ...next } : row));
                  return <div key={i} className="custom-fact">
                    <label className="field">Label<input className="input" value={fact.label} onChange={(e) => update({ label: e.target.value })} /></label>
                    <label className="field">Value<input className="input" value={fact.value} placeholder={fact.kind === "link" ? "https://…" : undefined} onChange={(e) => update({ value: e.target.value })} /></label>
                    <label className="field">Display<select className="input" value={fact.kind ?? "text"} onChange={(e) => update({ kind: e.target.value as typeof fact.kind })}>
                      <option value="text">Text</option><option value="link">Link</option><option value="badge">Badge</option>
                    </select></label>
                    <label className="check"><input type="checkbox" checked={fact.visible !== false} onChange={(e) => update({ visible: e.target.checked })} /> Show on About</label>
                    <button type="button" className="btn btn--sm" onClick={() => set("profile", "facts", s.profile.facts.filter((_, n) => n !== i))}>Remove</button>
                  </div>;
                })}
                <button type="button" className="btn btn--sm" disabled={s.profile.facts.length >= 12}
                  onClick={() => set("profile", "facts", [...s.profile.facts, { label: "", value: "", visible: true, kind: "text" }])}>Add custom field</button>
              </div>
            </Section>
          )}

          {s && active === "currently" && (
            <Section id="currently" title="Currently" sub="The short list on the home page about what you are into right now.">
              <Pairs label="Rows" rows={s.currently.items} onChange={(rows) => set("currently", "items", rows)} placeholder={["Reading", "A good book"]} />
              <Toggle title="Show on the home page" hint="Hide it when there is nothing worth listing." checked={s.currently.show} onChange={(v) => set("currently", "show", v)} />
            </Section>
          )}

          {active === "account" && (
            <Section id="account" title="My account" sub="Check which account you’re using and manage where it’s signed in.">
              <dl className="account-details">
                <div>
                  <dt>Signed-in email</dt>
                  <dd>{account.email}</dd>
                </div>
                <div>
                  <dt>Workspace role</dt>
                  <dd><span className="badge badge--ok">{account.roleName}</span></dd>
                </div>
              </dl>
              {account.role === "owner" ? (
                <div className="row-wrap">
                  <span className="hint">The Owner can manage members, permissions and ownership.</span>
                  <button className="btn btn--sm" type="button" onClick={() => setActive("team")}>Manage team access</button>
                </div>
              ) : (
                <p className="hint">{PERMISSIONS.filter(({ id }) => account.permissions.includes(id)).map(({ label }) => label).join(", ") || "Account access only."}</p>
              )}
              <div className="account-sessions">
                <h3>Sign-in sessions</h3>
                <div className="account-sessions__row">
                  <div>
                    <b>This browser</b>
                    <p className="hint">Sign out here to switch to another Google account.</p>
                  </div>
                  <form method="post" action="/api/admin/auth/logout">
                    <button type="submit" className="btn btn--sm">
                      <Icon name="logout" size={14} /> Sign out here
                    </button>
                  </form>
                </div>
                <div className="account-sessions__row">
                  <div>
                    <b>Other browsers and devices</b>
                    <p className="hint">End your other sessions and stay signed in here.</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={async () => {
                      if (!(await confirm({ title: "Sign out of other devices?", body: "Every other session of yours ends. This one stays signed in.", confirmLabel: "Sign out others" }))) return;
                      try {
                        await api("/auth/sessions", "DELETE");
                        toast("Signed out of other devices");
                      } catch (e) {
                        toast((e as Error).message, "bad");
                      }
                    }}
                  >
                    Sign out of other devices
                  </button>
                </div>
              </div>
            </Section>
          )}

          {active === "connections" && (
            <Section id="connections" title="Connections" sub="Read from .env.local. Restart the apps after changing it.">
              <ul className="list">
                <Status ok={account.google} label="Google sign-in" detail={account.google ? "GOOGLE_CLIENT_ID and SECRET are set" : "Not configured yet: see docs/GOOGLE_AUTH.md"} />
                <Status ok={account.emailLogin} label="Email sign-in codes" detail={account.emailLogin ? "SMTP_USER and SMTP_PASS are set" : "Not configured yet: see docs/EMAIL_LOGIN.md"} />
                <Status ok={!account.devLogin} warn label="Developer sign-in" detail={account.devLogin ? "On (AUTH_DEV_LOGIN=true). Turn off before deploying." : "Off"} />
                <Status ok={account.revalidate} label="Public site cache refresh" detail={account.revalidate ? `Changes refresh ${account.webUrl} immediately` : "REVALIDATE_SECRET missing: the site updates within 5 minutes"} />
              </ul>
            </Section>
          )}

          {account.role === "owner" && (
            <div hidden={active !== "team"}>
              <Section id="team" title="Team access" sub="Grant and manage access to the admin workspace by Google account email.">
                <TeamSettings initial={members} initialRoles={roles} loginUrl={`${account.adminUrl}/login`} onOwnershipTransferred={() => {
                  setActive("account");
                  router.refresh();
                }} />
              </Section>
            </div>
          )}
        </fieldset>
        {group && (
          <div className="settings-save card" role="region" aria-label="Unsaved changes">
            <span>Unsaved changes in <b>{sections.find(({ id }) => id === active)?.label}</b></span>
            <div className="row">
              <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setS((prev) => prev && saved && ({ ...prev, [group]: saved[group] }))}>Discard</button>
              <button type="button" className="btn btn--sm btn--primary" onClick={save} disabled={busy}>Save changes</button>
            </div>
          </div>
        )}
      </div>
      {s && <SettingsImpact section={active} settings={s} webUrl={account.webUrl} />}
    </div>
  );
}

function SettingsImpact({ section, settings, webUrl }: { section: SectionId; settings: Settings; webUrl: string }) {
  const { site, home, profile, currently } = settings;
  if (section === "account" || section === "connections" || section === "team") return null;
  const destinations = {
    site: [["Home", "/"], ["Blog", "/blog"]],
    home: [["Home", "/"]],
    profile: [["About", "/about"], ["Blog", "/blog"]],
    currently: [["Home", "/"]],
    comments: [["Blog", "/blog"]],
  }[section];

  return (
    <aside className="card panel settings-impact" aria-label="Where changes appear">
      <h2>Where changes appear</h2>
      {section === "site" && (
        <div className="settings-preview">
          <span className="settings-preview__label">Site identity</span>
          <span className="settings-preview__brand"><Icon name="music" size={14} /> {site.name}</span>
          <p>{site.description}</p>
        </div>
      )}
      {section === "site" && (
        <div className="settings-preview">
          <span className="settings-preview__label">Post spacing</span>
          <div className="prose prose--compact" style={proseSpacing(site)}>
            <p>Mỗi tối sau giờ làm, mình ngồi xuống với cây đàn và một cửa sổ terminal.</p>
            <p>Every post uses this spacing, old and new.</p>
            <p>こんにちは、<ruby>漢字<rt>かんじ</rt></ruby>。</p>
          </div>
        </div>
      )}
      {section === "home" && (
        <div className="settings-preview">
          <span className="settings-preview__label">Homepage preview</span>
          {home.showTerminal && !home.showHeadline && !(home.showIntro && home.intro) && (
            <>
              <strong className="settings-preview__headline">{site.name}</strong>
              <p>{profile.intro || site.description}</p>
            </>
          )}
          {home.showHeadline && <strong className="settings-preview__headline">{home.headline.trim() || site.name}</strong>}
          {home.showIntro && home.intro && <p>{home.intro}</p>}
          {(home.showLatestPost || home.showCv) && (
            <div className="row-wrap">
              {home.showLatestPost && <span className="btn btn--sm btn--primary">View latest post</span>}
              {home.showCv && <span className="btn btn--sm">My CV</span>}
            </div>
          )}
          {home.showTerminal && <code className="hint">Interactive terminal</code>}
          {!home.showHeadline && !(home.showIntro && home.intro) && !home.showLatestPost && !home.showCv && !home.showTerminal && (
            <p>The top section is hidden.</p>
          )}
        </div>
      )}
      {section === "profile" && (
        <div className="settings-preview">
          <span className="settings-preview__label">About preview</span>
          <strong className="settings-preview__headline">{profile.fullName || profile.author}</strong>
          <p>{profile.intro}</p>
          {profile.email && <span className="hint">{profile.email}</span>}
        </div>
      )}
      {section === "currently" && (
        <div className="settings-preview">
          <span className="settings-preview__label">Homepage sidebar preview</span>
          {currently.show ? (
            <>
              <strong>Currently</strong>
              {currently.items.map((item, index) => item.label && item.value && (
                <div key={index} className="between"><span className="hint">{item.label}</span><span>{item.value}</span></div>
              ))}
            </>
          ) : <p>Hidden on the homepage.</p>}
        </div>
      )}
      <div className="row-wrap">
        {destinations.map(([label, path]) => (
          <a key={path} className="btn btn--sm" href={webUrl + path} target="_blank" rel="noopener">
            {label} <Icon name="external" size={13} />
          </a>
        ))}
      </div>
    </aside>
  );
}

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={id} className="card panel" style={{ scrollMarginTop: 24 }}>
      <div>
        <h2>{title}</h2>
        <p className="panel__sub">{sub}</p>
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">
        {label}
        {required && <span className="req">*</span>}
      </span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

function Toggle({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>
        <span style={{ display: "block", fontSize: 14, fontWeight: 500 }}>{title}</span>
        <span className="hint">{hint}</span>
      </span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </label>
  );
}

function Pairs({ label, rows, onChange, placeholder }: { label: string; rows: Pair[]; onChange: (rows: Pair[]) => void; placeholder: [string, string] }) {
  const update = (i: number, key: keyof Pair, v: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: v } : r)));
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="stack" style={{ gap: 8 }}>
        {rows.map((r, i) => (
          <div key={i} className="kv-row">
            <input className="input" aria-label={`${label} ${i + 1} label`} placeholder={placeholder[0]} value={r.label} onChange={(e) => update(i, "label", e.target.value)} />
            <input className="input" aria-label={`${label} ${i + 1} value`} placeholder={placeholder[1]} value={r.value} onChange={(e) => update(i, "value", e.target.value)} />
            <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(rows.filter((_, n) => n !== i))}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
      <div>
        <button type="button" className="btn btn--xs" onClick={() => onChange([...rows, { label: "", value: "" }])}>
          <Icon name="plus" size={13} /> Add row
        </button>
      </div>
    </div>
  );
}

function Status({ ok, warn, label, detail }: { ok: boolean; warn?: boolean; label: string; detail: string }) {
  return (
    <li>
      <span className={ok ? "badge badge--ok" : warn ? "badge badge--warn" : "badge badge--bad"}>{ok ? "OK" : warn ? "Check" : "Missing"}</span>
      <span className="grow">
        <b className="small">{label}</b>
        <span className="hint" style={{ display: "block" }}>
          {detail}
        </span>
      </span>
    </li>
  );
}

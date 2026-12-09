"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Settings } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/lib/client";

type Account = { email: string; adminEmails: string[]; google: boolean; devLogin: boolean; webUrl: string; revalidate: boolean };
type Pair = { label: string; value: string };

export function SettingsForm({ initial, collections, account }: { initial: Settings; collections: { slug: string; name: string }[]; account: Account }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const groups = (Object.keys(s) as (keyof Settings)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(saved[k]));

  const set = <G extends keyof Settings, K extends keyof Settings[G]>(g: G, k: K, v: Settings[G][K]) =>
    setS((prev) => ({ ...prev, [g]: { ...prev[g], [k]: v } }));

  const save = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(groups.map((g) => [g, s[g]]));
      const fresh = await api<Settings>("/settings", "PATCH", body);
      setS(fresh);
      setSaved(fresh);
      toast("Settings saved. The public site is updated.");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <a href="#site">Site</a>
        <a href="#profile">Profile & About</a>
        <a href="#currently">Currently</a>
        <a href="#comments">Comments & likes</a>
        <a href="#account">Account</a>
        <a href="#connections">Connections</a>
      </nav>

      <div className="stack">
        <Section id="site" title="Site" sub="Name, home page text and defaults for visitors.">
          <div className="form-grid">
            <Field label="Site name" required>
              <input className="input" value={s.site.name} onChange={(e) => set("site", "name", e.target.value)} />
            </Field>
            <Field label="Domain">
              <input className="input input--mono" value={s.site.domain} placeholder="example.com" onChange={(e) => set("site", "domain", e.target.value)} />
            </Field>
          </div>
          <Field label="Tagline" hint="Home page headline. Text after the comma gets the accent colour.">
            <input className="input" value={s.site.tagline} onChange={(e) => set("site", "tagline", e.target.value)} />
          </Field>
          <Field label="Description" hint="Under the headline, in the footer and in search results.">
            <textarea className="input" rows={2} value={s.site.description} onChange={(e) => set("site", "description", e.target.value)} />
          </Field>
          <div className="form-grid">
            <Field label="Default language">
              <select className="input" value={s.site.defaultLang} onChange={(e) => set("site", "defaultLang", e.target.value as "vi" | "en")}>
                <option value="en">English</option>
                <option value="vi">Tiếng Việt</option>
              </select>
            </Field>
            <Field label="Default theme" hint="Visitors can still switch.">
              <select className="input" value={s.site.defaultTheme} onChange={(e) => set("site", "defaultTheme", e.target.value as "dark" | "light")}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </Field>
            <Field label="Posts per page">
              <input className="input" type="number" min={1} max={100} value={s.site.postsPerPage} onChange={(e) => set("site", "postsPerPage", Number(e.target.value))} />
            </Field>
            <Field label="Series on the Blog page">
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

        <Section id="profile" title="Profile & About page" sub="Shown on the About page and next to your posts.">
          <div className="form-grid">
            <Field label="Display name" required>
              <input className="input" value={s.profile.author} onChange={(e) => set("profile", "author", e.target.value)} />
            </Field>
            <Field label="Full name">
              <input className="input" value={s.profile.fullName} onChange={(e) => set("profile", "fullName", e.target.value)} />
            </Field>
            <Field label="Handle" hint="Shown as the post byline.">
              <input className="input" value={s.profile.handle} onChange={(e) => set("profile", "handle", e.target.value)} />
            </Field>
            <Field label="Public email" required>
              <input className="input" type="email" value={s.profile.email} onChange={(e) => set("profile", "email", e.target.value)} />
            </Field>
          </div>
          <Field label="GitHub URL">
            <input className="input input--mono" value={s.profile.github} onChange={(e) => set("profile", "github", e.target.value)} />
          </Field>
          <Field label="Intro" hint="The large first paragraph on About (also the terminal's whoami).">
            <textarea className="input" rows={2} value={s.profile.intro} onChange={(e) => set("profile", "intro", e.target.value)} />
          </Field>
          <Field label="Bio" hint="Separate paragraphs with an empty line.">
            <textarea className="input" rows={4} value={s.profile.bio} onChange={(e) => set("profile", "bio", e.target.value)} />
          </Field>
          <Field label="Topics" hint="Comma separated.">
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

        <Section id="currently" title="Currently" sub="The short list on the home page about what you are into right now.">
          <Pairs label="Rows" rows={s.currently.items} onChange={(rows) => set("currently", "items", rows)} placeholder={["Reading", "A good book"]} />
          <Toggle title="Show on the home page" hint="Hide it when there is nothing worth listing." checked={s.currently.show} onChange={(v) => set("currently", "show", v)} />
        </Section>

        <Section id="comments" title="Comments & likes" sub="How readers can respond to posts.">
          <div>
            <Toggle title="Allow comments" hint="Turn off to close comments on every post." checked={s.comments.allow} onChange={(v) => set("comments", "allow", v)} />
            <Toggle title="Allow anonymous comments" hint="Readers can comment without a name." checked={s.comments.anonymous} onChange={(v) => set("comments", "anonymous", v)} />
            <Toggle title="Hold new comments for review" hint="Comments appear only after you approve them." checked={s.comments.review} onChange={(v) => set("comments", "review", v)} />
            <Toggle title="Allow likes" hint="One like per visitor per post." checked={s.comments.likes} onChange={(v) => set("comments", "likes", v)} />
          </div>
        </Section>

        <Section id="account" title="Account" sub="Who can sign in to this admin.">
          <div className="notice notice--info">
            <Icon name="shield" size={18} />
            <div>
              Signed in as <b>{account.email}</b>. Admins are the Google accounts in <code className="mono">ADMIN_EMAILS</code> (
              {account.adminEmails.join(", ") || "none set"}). Change that list in <code className="mono">.env.local</code> and restart.
            </div>
          </div>
          <div className="row-wrap">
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
            <form method="post" action="/api/auth/logout">
              <button type="submit" className="btn btn--sm btn--ghost">
                <Icon name="logout" size={14} /> Sign out
              </button>
            </form>
          </div>
        </Section>

        <Section id="connections" title="Connections" sub="Read from .env.local. Restart the apps after changing it.">
          <ul className="list">
            <Status ok={account.google} label="Google sign-in" detail={account.google ? "GOOGLE_CLIENT_ID and SECRET are set" : "Not configured yet: see docs/GOOGLE_AUTH.md"} />
            <Status ok={!account.devLogin} warn label="Developer sign-in" detail={account.devLogin ? "On (AUTH_DEV_LOGIN=true). Turn off before deploying." : "Off"} />
            <Status ok={account.revalidate} label="Public site cache refresh" detail={account.revalidate ? `Changes refresh ${account.webUrl} immediately` : "REVALIDATE_SECRET missing: the site updates within 5 minutes"} />
          </ul>
        </Section>

        {groups.length > 0 && (
          <div className="save-bar" role="region" aria-label="Unsaved changes">
            <span className="small">
              <b>Unsaved changes</b> <span className="muted">in {groups.join(", ")}</span>
            </span>
            <div className="row">
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => setS(saved)}>
                Discard
              </button>
              <button type="button" className="btn btn--sm btn--primary" onClick={save} disabled={busy}>
                {busy && <span className="spinner" />} Save changes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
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

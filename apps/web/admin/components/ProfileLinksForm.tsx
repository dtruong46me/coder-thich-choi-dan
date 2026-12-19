"use client";

import { PROFILE_LINK_SERVICES, type ProfileLink } from "@ctcd/core/profile-links";
import { Icon } from "@ctcd/ui/Icon";

export function ProfileLinksForm({ links, onChange }: { links: ProfileLink[]; onChange: (links: ProfileLink[]) => void }) {
  const update = (index: number, link: ProfileLink) => {
    onChange(index < 0 ? [...links, link] : links.map((current, i) => i === index ? link : current));
  };

  return (
    <section className="field profile-link-settings" aria-labelledby="profile-link-settings-title">
      <h3 id="profile-link-settings-title">Profile links</h3>
      <p className="hint">Add a URL and turn on Show to display it on About and in the footer.</p>
      {PROFILE_LINK_SERVICES.map(({ id, label, icon }) => {
        const index = links.findIndex((link) => link.service === id);
        const link = links[index] ?? { service: id, url: "", visible: false };
        return (
          <div key={id} className="profile-link-settings__row">
            <label className="profile-link-settings__label" htmlFor={`profile-link-${id}`}>
              <Icon name={icon} size={16} /> {label}
            </label>
            <input id={`profile-link-${id}`} className="input input--mono" inputMode="url" maxLength={500}
              placeholder={id === "rss" ? "/rss.xml" : "https://…"} value={link.url}
              onChange={(event) => update(index, { ...link, url: event.target.value })} />
            <label className="check">
              <input type="checkbox" aria-label={`Show ${label}`} checked={link.visible}
                onChange={(event) => update(index, { ...link, visible: event.target.checked })} />
              Show
            </label>
          </div>
        );
      })}
      {links.map((link, index) => link.service === "custom" && (
        <div key={index} className="profile-link-settings__row profile-link-settings__row--custom">
          <input className="input" aria-label="Custom link name" placeholder="Link name" maxLength={60} value={link.label ?? ""}
            onChange={(event) => update(index, { ...link, label: event.target.value })} />
          <input className="input input--mono" aria-label={`URL for ${link.label || "custom link"}`} inputMode="url"
            placeholder="https://…" maxLength={500} value={link.url} onChange={(event) => update(index, { ...link, url: event.target.value })} />
          <label className="check">
            <input type="checkbox" aria-label={`Show ${link.label || "custom link"}`} checked={link.visible}
              onChange={(event) => update(index, { ...link, visible: event.target.checked })} />
            Show
          </label>
          <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Remove ${link.label || "custom link"}`}
            onClick={() => onChange(links.filter((_, i) => i !== index))}><Icon name="trash" size={15} /></button>
        </div>
      ))}
      <button type="button" className="btn btn--sm" disabled={links.filter((link) => link.service === "custom").length >= 8}
        onClick={() => onChange([...links, { service: "custom", label: "", url: "", visible: false }])}>
        <Icon name="plus" size={14} /> Add custom link
      </button>
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Icon } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";

const LANGS = [
  { code: "EN", label: "English" },
  { code: "VI", label: "Tiếng Việt" },
] as const;

/**
 * Interface language picker. Remembers the choice; translated interface text is not
 * built yet (README › "Not built yet").
 */
export function LangMenu() {
  const [lang, setLang] = useState<"EN" | "VI">("EN");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("lang");
      if (saved === "EN" || saved === "VI") setLang(saved);
    } catch {}
  }, []);

  return (
    <Menu
      trigger={(p) => (
        <button type="button" className="lang-btn" aria-label="Language" {...p}>
          <Icon name="globe" size={15} />
          <span>{lang}</span>
          <Icon name="chevronDown" size={12} stroke={2.4} />
        </button>
      )}
    >
      {(close) =>
        LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            role="menuitemradio"
            aria-checked={l.code === lang}
            className="menu-item"
            onClick={() => {
              setLang(l.code);
              try {
                localStorage.setItem("lang", l.code);
              } catch {}
              close();
            }}
          >
            <span className="mono muted" style={{ fontSize: 11, fontWeight: 600, width: 22 }}>{l.code}</span>
            <span className="grow">{l.label}</span>
            {l.code === lang && <Icon name="check" size={15} stroke={2.4} style={{ color: "var(--ac)" }} />}
          </button>
        ))
      }
    </Menu>
  );
}

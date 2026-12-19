"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fold } from "@ctcd/core/format";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { setTheme } from "@ctcd/ui/Theme";

type Command = {
  id: string;
  label: string;
  icon: IconName;
  keywords?: string;
} & ({ href: string } | { theme: "light" | "dark" });

const COMMANDS: Command[] = [
  { id: "home", label: "Go to Home", icon: "arrowLeft", href: "/", keywords: "trang chủ" },
  { id: "blog", label: "Go to Blog", icon: "file", href: "/blog", keywords: "posts bài viết" },
  { id: "collections", label: "Go to Collections", icon: "folder", href: "/collections", keywords: "bộ sưu tập" },
  { id: "diary", label: "Go to Diary", icon: "lock", href: "/diary", keywords: "nhật ký" },
  { id: "about", label: "Go to About", icon: "user", href: "/about" },
  { id: "cv", label: "Open My CV", icon: "file", href: "/cv", keywords: "resume" },
  { id: "light", label: "Switch to light theme", icon: "sun", theme: "light", keywords: "sáng giao diện" },
  { id: "dark", label: "Switch to dark theme", icon: "moon", theme: "dark", keywords: "tối giao diện" },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const tokens = fold(query).split(" ").filter(Boolean);
  const matches = COMMANDS.filter((command) =>
    tokens.every((token) => fold(`${command.id} ${command.label} ${command.keywords ?? ""}`).includes(token)),
  );
  const selected = matches[active];

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setQuery("");
      setActive(0);
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selected?.id, open]);

  const run = (command: Command) => {
    dialog.current?.close();
    onClose();
    if ("href" in command) router.push(command.href);
    else setTheme(command.theme);
  };

  return (
    <dialog ref={dialog} className="search-dialog command-palette" aria-label="Site shortcuts" onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="command-palette__heading">Site shortcuts</div>
      <div className="search-dialog__input">
        <span className="command-palette__prompt" aria-hidden="true">:</span>
        <input
          autoFocus
          role="combobox"
          aria-label="Find a site shortcut"
          aria-expanded={open}
          aria-controls="site-command-results"
          aria-activedescendant={selected ? `site-command-${selected.id}` : undefined}
          placeholder="Find a shortcut…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActive((index) => Math.max(0, Math.min(index + step, matches.length - 1)));
            } else if (event.key === "Enter" && selected) {
              event.preventDefault();
              run(selected);
            }
          }}
        />
        <kbd className="kbd">Esc</kbd>
      </div>
      <ul ref={list} id="site-command-results" className="search-results" role="listbox" aria-label="Matching shortcuts">
        {matches.map((command, index) => (
          <li key={command.id} role="presentation">
            <button id={`site-command-${command.id}`} type="button" role="option" tabIndex={-1}
              aria-selected={index === active} className="command-palette__option" onClick={() => run(command)}>
              <Icon name={command.icon} size={17} />
              <span>{command.label}</span>
              <kbd className="kbd">:{command.id}</kbd>
            </button>
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p className="empty" role="status">No shortcuts match.</p>}
      <div className="search-dialog__foot">
        <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> move</span>
        <span><kbd className="kbd">Enter</kbd> run</span>
      </div>
    </dialog>
  );
}

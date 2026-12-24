"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { slugify } from "@ctcd/core/format";
import { Icon } from "@ctcd/ui/Icon";

/** Tags as chips, with a list of the existing ones to pick from while typing. */
export function TagInput({ id, value, known, onChange }: {
  id: string;
  value: string[];
  known: string[];
  onChange: (tags: string[]) => void;
}) {
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const typed = slugify(text);
  const matches = known.filter((tag) => !value.includes(tag) && tag.includes(typed));
  const isNew = !!typed && !known.includes(typed) && !value.includes(typed);
  const options = isNew ? [...matches, typed] : matches;
  const shown = open && options.length > 0;

  const add = (tag: string) => {
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setText("");
    setActive(-1);
  };

  // In the top layer, so the scrolling panel cannot cut it off. Opens upward when there is more room there.
  useLayoutEffect(() => {
    const el = list.current;
    if (!shown || !el || !box.current) return;
    el.showPopover?.();
    const place = () => {
      const r = box.current!.getBoundingClientRect();
      const view = window.visualViewport; // what the on-screen keyboard leaves visible
      const top = view?.offsetTop ?? 0;
      const below = top + (view?.height ?? innerHeight) - r.bottom - 14;
      const above = r.top - top - 14;
      const up = below < 180 && above > below;
      Object.assign(el.style, {
        left: `${r.left}px`,
        width: `${r.width}px`,
        maxHeight: `${Math.max(90, Math.min(300, up ? above : below))}px`,
        top: up ? "auto" : `${r.bottom + 6}px`,
        bottom: up ? `${innerHeight - r.top + 6}px` : "auto",
      });
    };
    place();
    const resized = new ResizeObserver(place); // a new chip may add a line
    resized.observe(box.current);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [shown]);

  const move = (to: number) => {
    setOpen(true);
    if (!options.length) return;
    const next = (to + options.length) % options.length;
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="tag-input" ref={box} onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}>
      {value.map((tag) => (
        <span key={tag} className="tag-chip">
          <span className="tag__hash">#</span>
          {tag}
          <button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onChange(value.filter((x) => x !== tag))}>
            <Icon name="x" size={11} stroke={2.6} />
          </button>
        </span>
      ))}
      <input
        ref={input}
        id={id}
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        placeholder="Add a tag"
        value={text}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => { setOpen(false); add(typed); }}
        onChange={(e) => { setText(e.target.value); setActive(-1); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(e.key === "Enter" && shown && active >= 0 ? options[active] : typed);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            move(active + 1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            move(active < 0 ? -1 : active - 1);
          } else if (e.key === "Escape" && shown) {
            e.stopPropagation(); // closes the list, not the panel
            setOpen(false);
            setActive(-1);
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
      />
      {shown && (
        // Pressing an option must not take the focus, or the field would close the list first.
        <div ref={list} id={listId} role="listbox" aria-label="Tags" popover="manual" className="tag-list" onMouseDown={(e) => e.preventDefault()}>
          {options.map((tag, i) => (
            <div key={tag} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={isNew && i === options.length - 1 ? "option-new" : undefined} onClick={() => add(tag)}>
              {isNew && i === options.length - 1 ? `+ New tag “${tag}”` : <><span className="tag__hash">#</span>{tag}</>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

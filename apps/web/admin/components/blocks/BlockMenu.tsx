"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKey, type Ref, useImperativeHandle } from "react";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { findBlocks, type BlockItem } from "./catalog";
import { Popover, type Anchor } from "./Popover";

export type MenuKeys = { key: (e: { key: string; preventDefault: () => void }) => boolean };

/** Touch screens: no automatic focus on the search box, which would open the keyboard over the list. */
export const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export const BlockIcon = ({ icon }: { icon: BlockItem["icon"] }) =>
  /^H\d$/.test(icon) ? <span className="bk-h" aria-hidden="true">{icon}</span> : <Icon name={icon as IconName} size={17} />;

/** The block list. With `query` it follows text typed after "/" in the post; without, it has its own search box. */
export function BlockMenu({ anchor, query, onPick, onClose, ref }: {
  anchor: Anchor;
  query?: string;
  onPick: (item: BlockItem) => void;
  onClose: () => void;
  ref?: Ref<MenuKeys>;
}) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const items = findBlocks(query ?? search);
  const index = Math.min(active, items.length - 1);

  useEffect(() => setActive(0), [query, search]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [index]);

  const key: MenuKeys["key"] = (e) => {
    if (e.key === "Escape") onClose();
    else if (!items.length) return false;
    else if (e.key === "ArrowDown") setActive((index + 1) % items.length);
    else if (e.key === "ArrowUp") setActive((index + items.length - 1) % items.length);
    else if (e.key === "Enter" || e.key === "Tab") onPick(items[index]);
    else return false;
    e.preventDefault();
    return true;
  };
  useImperativeHandle(ref, () => ({ key }));

  if (query !== undefined && !items.length) return null;
  return (
    <Popover anchor={anchor} onClose={onClose} onKeyDown={query === undefined ? (e: ReactKey) => { if (!e.nativeEvent.isComposing) key(e); } : undefined}>
      {query === undefined && <input autoFocus={!TOUCH} value={search} placeholder="Insert block…" aria-label="Search blocks" onChange={(e) => setSearch(e.target.value)} />}
      <div ref={list} role="listbox" aria-label="Blocks">
        {items.map((item, i) => (
          <div key={item.id}>
            {item.section !== items[i - 1]?.section && <div className="bk-menu__section">{item.section}</div>}
            <button type="button" role="option" aria-selected={i === index} tabIndex={-1} onPointerMove={() => i !== index && setActive(i)}
              onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(item)}>
              <BlockIcon icon={item.icon} /> {item.label}
            </button>
          </div>
        ))}
        {!items.length && <p className="bk-menu__section">No matching block</p>}
      </div>
    </Popover>
  );
}

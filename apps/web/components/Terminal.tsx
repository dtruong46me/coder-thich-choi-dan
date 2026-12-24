"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createShell, HOME, tilde, type Line } from "@/lib/shell";
import type { ShellData } from "@/lib/shell-files";

const BOOT_COMMAND = "hello";
const Prompt = ({ cwd }: { cwd: string }) => (
  <span>
    <span className="terminal__user">dinhtruong@ctcd</span>
    :<span className="terminal__path">{tilde(cwd)}</span>$
  </span>
);

/** Turns addresses inside plain text into links. */
function linked(text: string): ReactNode[] {
  return text.split(/(https?:\/\/[^\s"'),]+|\/blog\/[^\s"'),]+)/).map((part, i) => {
    if (i % 2 === 0) return part;
    return part.startsWith("/") ? <Link key={i} href={part} prefetch={false}>{part}</Link> : <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>;
  });
}
const Output = ({ line }: { line: Line }) => (
  <div>
    {line.map(({ text, kind, href }, i) => (
      <span key={i} className={kind && `terminal__${kind}`}>{href ? <Link href={href} prefetch={false}>{text}</Link> : linked(text)}</span>
    ))}
    {line.every(({ text }) => !text) && <br />}
  </div>
);

type Props = {
  data: ShellData;
  practicing?: string;
  /** When each key of "hello" is hit, and last when Enter is: milliseconds after the page appears. */
  rhythm: number[];
};

export function Terminal({ data, practicing = "", rhythm }: Props) {
  const router = useRouter();
  const shell = useMemo(() => createShell(data, practicing), [data, practicing]);
  const [lines, setLines] = useState<{ id: number; node: ReactNode }[]>([]);
  const [history, setHistory] = useState<string[]>([BOOT_COMMAND]);
  const [cursor, setCursor] = useState(-1);
  const [greeting, setGreeting] = useState<Line[] | null>(() => shell.run(BOOT_COMMAND, HOME, HOME, []).lines);
  const [skipped, setSkipped] = useState(false);
  const [cwd, setCwd] = useState(HOME);
  const previousCwd = useRef(HOME);
  const nextId = useRef(0);
  const screen = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const pinned = useRef(true);
  const previousFocus = useRef<HTMLElement | null>(null);

  const focusTerminal = useCallback(() => {
    if (!input.current) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== input.current) previousFocus.current = active;
    input.current.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, dialog[open]"))) return;
      event.preventDefault();
      focusTerminal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusTerminal]);

  const leaveTerminal = () => {
    input.current?.blur();
    previousFocus.current?.focus({ preventScroll: true });
    previousFocus.current = null;
  };

  const push = (...nodes: ReactNode[]) => setLines((ls) => [...ls, ...nodes.map((node) => ({ id: nextId.current++, node }))]);

  const clear = () => {
    setGreeting(null);
    setLines([]);
  };

  const run = (raw: string) => {
    const command = raw.trim();
    push(<div><Prompt cwd={cwd} /> {command}</div>);
    setCursor(-1);
    if (!command) return;
    const past = [command, ...history].slice(0, 50);
    setHistory(past);
    const result = shell.run(command, cwd, previousCwd.current, past.toReversed());
    if (result.clear) clear();
    push(...result.lines.map((line) => <Output line={line} />));
    if (result.cwd !== cwd) {
      previousCwd.current = cwd;
      setCwd(result.cwd);
    }
    if (result.open) router.push(result.open);
  };

  // The input and its block cursor are moved by hand, not through React state. All reads, then all writes, once
  // per frame: typing never makes the browser lay the page out twice.
  const caretFrame = useRef(0);
  const syncCaret = useCallback(() => {
    if (caretFrame.current) return;
    caretFrame.current = requestAnimationFrame(() => {
      caretFrame.current = 0;
      const field = input.current;
      const block = caret.current;
      if (!field || !block) return;
      const at = field.selectionStart ?? field.value.length;
      const scroll = field.scrollLeft;
      const under = field.value[at] ?? "";
      const selection = at !== field.selectionEnd;
      for (const blink of block.getAnimations()) blink.currentTime = 0; // solid while typing
      block.style.transform = `translate(calc(${at}ch - ${scroll}px), -50%)`;
      if (block.textContent !== under) block.textContent = under;
      if (block.hidden !== selection) block.hidden = selection;
    });
  }, []);
  const setValue = (value: string) => {
    if (!input.current) return;
    input.current.value = value;
    input.current.setSelectionRange(value.length, value.length);
    input.current.scrollLeft = input.current.scrollWidth;
    syncCaret();
  };

  useEffect(() => {
    const onSelection = () => { if (document.activeElement === input.current) syncCaret(); };
    document.addEventListener("selectionchange", onSelection);
    onSelection(); // typed in before the scripts were ready
    return () => document.removeEventListener("selectionchange", onSelection);
  }, [syncCaret]);

  const toBottom = () => {
    const pane = screen.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  };
  useLayoutEffect(toBottom, [lines]);

  // Keep the prompt visible after rotation, unless the reader is browsing history.
  useEffect(() => {
    const pane = screen.current!;
    const track = () => { pinned.current = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 2; };
    const observer = new ResizeObserver(() => {
      if (pinned.current) pane.scrollTop = pane.scrollHeight;
    });
    observer.observe(pane);
    pane.addEventListener("scroll", track, { passive: true });
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", track);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const { value, selectionStart, selectionEnd } = e.currentTarget;
    // Typing after scrolling up comes back to the prompt.
    if (!pinned.current && e.key.length === 1 && !e.ctrlKey && !e.metaKey) toBottom();
    if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      clear();
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && selectionStart === selectionEnd) {
      e.preventDefault();
      push(<div><Prompt cwd={cwd} /> {value}^C</div>);
      setValue("");
      setCursor(-1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setCursor(-1);
      leaveTerminal();
    } else if (e.key === "Enter" && !e.altKey) {
      run(value);
      setValue("");
    } else if (e.key === "Tab" && !e.shiftKey && value.trim()) {
      // An empty line leaves Tab alone, so the keyboard can always move on.
      e.preventDefault();
      const { value: next, choices } = shell.complete(value, cwd);
      setValue(next);
      if (choices.length) push(<div><Prompt cwd={cwd} /> {value}</div>, <div>{choices.join("  ")}</div>);
    } else if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      const i = Math.min(cursor + 1, history.length - 1);
      setCursor(i);
      setValue(history[i]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const i = cursor - 1;
      setCursor(i);
      setValue(i >= 0 ? history[i] : "");
    }
  };

  return (
    <div className="terminal-widget">
      <section aria-label="Interactive terminal" className="terminal" data-skipped={skipped || undefined}>
        <div className="terminal__bar">
          <span aria-hidden="true" className="terminal__glyph">&gt;_</span>
          <span className="terminal__caption">dinhtruong@ctcd: {tilde(cwd)}</span>
          <span>bash</span>
        </div>
        <div className="terminal__screen" ref={screen} onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) return;
          if (!window.getSelection()?.isCollapsed) return;
          input.current?.focus({ preventScroll: true });
        }}>
          {/* Typed by CSS, so it starts with the first paint instead of waiting for the scripts. */}
          {greeting && (
            <>
              <div>
                <Prompt cwd={HOME} /> {[...BOOT_COMMAND].map((key, i) => <span key={i} className="terminal__key" style={{ animationDelay: `${rhythm[i]}ms` }}>{key}</span>)}
                <span className="terminal__block terminal__typing" style={{ animationDelay: `${rhythm.at(-1)}ms` }} aria-hidden="true" />
              </div>
              <div className="terminal__late" style={{ animationDelay: `${rhythm.at(-1)}ms` }}>{greeting.map((line, i) => <Output key={i} line={line} />)}</div>
            </>
          )}
          {lines.map((l) => (
            <div key={l.id}>{l.node}</div>
          ))}
          <label className="terminal__input-row terminal__late" style={{ animationDelay: `${rhythm.at(-1)}ms` }}>
            <Prompt cwd={cwd} />
            <span className="sr-only">Terminal command</span>
            <span className="terminal__input-wrap">
              <input
                ref={input}
                className="terminal__input"
                data-site-terminal=""
                aria-keyshortcuts="Alt+Enter"
                onInput={syncCaret}
                onKeyDown={onKeyDown}
                onScroll={syncCaret}
                onFocus={() => {
                  setSkipped(true);
                  toBottom();
                  syncCaret();
                }}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <span ref={caret} className="terminal__block terminal__block--input" aria-hidden="true" />
            </span>
          </label>
        </div>
      </section>
    </div>
  );
}

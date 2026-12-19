"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const BOOT_COMMAND = "hello";
const GREETING = "Hi, I'm Dinh Truong Phan, a coder who likes playing music.";
const BOOT_LENGTH = BOOT_COMMAND.length + GREETING.length;

const Prompt = () => (
  <span>
    <span className="terminal__user">dinhtruong@ctcd</span>
    :<span className="terminal__path">~</span>$
  </span>
);

type Props = {
  posts: { slug: string; title: string }[];
  whoami: string;
  practicing?: string;
};

export function Terminal({ posts, whoami, practicing }: Props) {
  const [lines, setLines] = useState<{ id: number; node: ReactNode }[]>([]);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [bootLength, setBootLength] = useState(0);
  const [showIntro, setShowIntro] = useState(true);
  const [caret, setCaret] = useState({ position: 0, scroll: 0, selection: false });
  const nextId = useRef(0);
  const bootTimer = useRef<number | undefined>(undefined);
  const screen = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const booting = bootLength < BOOT_LENGTH;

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

  useEffect(() => {
    let length = 0;
    const type = () => {
      length += 1;
      setBootLength(length);
      if (length < BOOT_LENGTH) {
        const delay = length < BOOT_COMMAND.length ? 105 : length === BOOT_COMMAND.length ? 230 : 18;
        bootTimer.current = window.setTimeout(type, delay);
      }
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bootTimer.current = window.setTimeout(reducedMotion ? () => setBootLength(BOOT_LENGTH) : type, reducedMotion ? 0 : 180);
    return () => window.clearTimeout(bootTimer.current);
  }, []);

  const finishBoot = () => {
    if (!booting) return;
    window.clearTimeout(bootTimer.current);
    setBootLength(BOOT_LENGTH);
  };

  const syncCaret = (element: HTMLInputElement) => {
    const position = element.selectionStart ?? element.value.length;
    const scroll = element.scrollLeft;
    const selection = position !== element.selectionEnd;
    setCaret((previous) => previous.position === position && previous.scroll === scroll && previous.selection === selection
      ? previous
      : { position, scroll, selection });
  };

  useLayoutEffect(() => {
    if (input.current) syncCaret(input.current);
  }, [value]);

  useLayoutEffect(() => {
    const pane = screen.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [lines, value, booting]);

  // Keep the prompt visible after rotation, unless the reader is browsing history.
  useEffect(() => {
    const pane = screen.current!;
    let pinned = true;
    const track = () => { pinned = pane.scrollHeight - pane.clientHeight - pane.scrollTop < 2; };
    const observer = new ResizeObserver(() => {
      if (pinned) pane.scrollTop = pane.scrollHeight;
    });
    observer.observe(pane);
    pane.addEventListener("scroll", track, { passive: true });
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", track);
    };
  }, []);

  const push = (...nodes: ReactNode[]) => setLines((ls) => [...ls, ...nodes.map((node) => ({ id: nextId.current++, node }))]);

  const run = (raw: string) => {
    const cmd = raw.trim();
    push(
      <div>
        <Prompt /> {cmd}
      </div>,
    );
    if (cmd) setHistory((h) => [cmd, ...h].slice(0, 50));
    setCursor(-1);
    switch (cmd) {
      case "":
        return;
      case "hello":
        return push(<div>{GREETING}</div>);
      case "help":
        return push(
          <div className="terminal__dim">
            <div>Commands</div>
            <div><span className="terminal__command">hello</span> Show the greeting</div>
            <div><span className="terminal__command">ls posts</span> List recent blog posts</div>
            <div><span className="terminal__command">whoami</span> About the author</div>
            <div><span className="terminal__command">play</span> Show what I’m practicing</div>
            <div><span className="terminal__command">clear</span> Clear the terminal</div>
            <div>Esc        Leave the terminal</div>
            <div>Alt+Enter  Focus the terminal</div>
            <div>:          Site shortcuts (outside the terminal)</div>
          </div>,
        );
      case "ls":
      case "ls posts":
        return push(
          ...(posts.length ? posts.slice(0, 5) : []).map((p) => (
            <div>
              <span className="terminal__dim">-rw-r--r-- </span>
              <Link href={`/blog/${p.slug}`} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
                {p.title}
              </Link>
            </div>
          )),
          ...(posts.length ? [] : [<div className="terminal__dim">no posts yet</div>]),
        );
      case "whoami":
        return push(<div>{whoami}</div>);
      case "play":
        return push(<div className="terminal__command">♪ {practicing || "Something on the guitar"}. Imagine it, the speakers are off.</div>);
      case "clear":
        setShowIntro(false);
        return setLines([]);
      default:
        return push(
          <div className="terminal__dim">
            bash: {cmd}: command not found. Try <span className="terminal__command">help</span>.
          </div>,
        );
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      setShowIntro(false);
      setLines([]);
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && !caret.selection) {
      e.preventDefault();
      push(<div><Prompt /> {value}^C</div>);
      setValue("");
      setCursor(-1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setCursor(-1);
      leaveTerminal();
    } else if (e.key === "Enter" && !e.altKey) {
      run(value);
      setValue("");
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
      <section aria-label="Interactive terminal" className="terminal">
        <div className="terminal__bar">
          <span aria-hidden="true" className="terminal__glyph">&gt;_</span>
          <span className="terminal__caption">dinhtruong@ctcd: ~</span>
          <span>bash</span>
        </div>
        <div className="terminal__screen" ref={screen} onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) return;
          if (!window.getSelection()?.isCollapsed) return;
          input.current?.focus({ preventScroll: true });
        }}>
          {showIntro && (
            <>
              <div>
                <Prompt /> {BOOT_COMMAND.slice(0, bootLength)}
                {bootLength <= BOOT_COMMAND.length && <span className="terminal__block" aria-hidden="true" />}
              </div>
              {bootLength > BOOT_COMMAND.length && (
                <div>
                  {GREETING.slice(0, bootLength - BOOT_COMMAND.length)}
                  {booting && <span className="terminal__block" aria-hidden="true" />}
                </div>
              )}
              {!booting && <div className="terminal__dim">Type <span className="terminal__command">help</span> for commands.</div>}
            </>
          )}
          {lines.map((l) => (
            <div key={l.id}>{l.node}</div>
          ))}
          <label className="terminal__input-row" data-booting={booting || undefined}>
            <Prompt />
            <span className="sr-only">Terminal command</span>
            <span className="terminal__input-wrap">
              <input
                ref={input}
                className="terminal__input"
                data-site-terminal=""
                aria-keyshortcuts="Alt+Enter"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={onKeyDown}
                onSelect={(e) => syncCaret(e.currentTarget)}
                onScroll={(e) => syncCaret(e.currentTarget)}
                onFocus={(e) => {
                  finishBoot();
                  if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
                  syncCaret(e.currentTarget);
                }}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              {!caret.selection && (
                <span className="terminal__block terminal__block--input" aria-hidden="true" style={{ left: `calc(${caret.position}ch - ${caret.scroll}px)` }}>
                  {value[caret.position]}
                </span>
              )}
            </span>
          </label>
        </div>
        <div className="terminal-commands" role="group" aria-label="Quick commands">
          {["whoami", "ls posts", "play", "help"].map(command => (
            <button key={command} type="button" onClick={() => { finishBoot(); run(command); }}>
              <span aria-hidden="true">$ </span>{command}
            </button>
          ))}
          <button className="terminal-focus" type="button" onClick={focusTerminal}
            aria-label="Focus terminal" aria-keyshortcuts="Alt+Enter" title="Focus terminal (Alt + Enter)">
            Alt ↵
          </button>
        </div>
      </section>
    </div>
  );
}

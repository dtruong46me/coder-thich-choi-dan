"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createShell, HOME, tilde, type Line } from "@/lib/shell";
import type { ShellData } from "@/lib/shell-files";

const BOOT_COMMAND = "hello";
/** Typed the way a person does: "he", a pause, a quick "ll", "o", then Enter. Milliseconds before each key. */
const BOOT_DELAYS = [600, 130, 480, 75, 210, 420];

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

export function Terminal({ data, practicing = "" }: { data: ShellData; practicing?: string }) {
  const router = useRouter();
  const shell = useMemo(() => createShell(data, practicing), [data, practicing]);
  const [lines, setLines] = useState<{ id: number; node: ReactNode }[]>([]);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [typed, setTyped] = useState(0);
  const [booting, setBooting] = useState(true);
  const [cwd, setCwd] = useState(HOME);
  const previousCwd = useRef(HOME);
  const [caret, setCaret] = useState({ position: 0, scroll: 0, selection: false });
  const nextId = useRef(0);
  const bootTimer = useRef<number | undefined>(undefined);
  const screen = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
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

  const run = (raw: string) => {
    const command = raw.trim();
    push(<div><Prompt cwd={cwd} /> {command}</div>);
    setCursor(-1);
    if (!command) return;
    const past = [command, ...history].slice(0, 50);
    setHistory(past);
    const result = shell.run(command, cwd, previousCwd.current, past.toReversed());
    if (result.clear) setLines([]);
    push(...result.lines.map((line) => <Output line={line} />));
    if (result.cwd !== cwd) {
      previousCwd.current = cwd;
      setCwd(result.cwd);
    }
    if (result.open) router.push(result.open);
  };

  const finishBoot = () => {
    if (!booting) return;
    window.clearTimeout(bootTimer.current);
    setBooting(false);
    run(BOOT_COMMAND);
  };
  const boot = useEffectEvent(finishBoot);

  useEffect(() => {
    let step = 0;
    const next = () => {
      step += 1;
      if (step > BOOT_COMMAND.length) return boot();
      setTyped(step);
      bootTimer.current = window.setTimeout(next, BOOT_DELAYS[step]);
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bootTimer.current = window.setTimeout(reducedMotion ? () => boot() : next, reducedMotion ? 0 : BOOT_DELAYS[0]);
    return () => window.clearTimeout(bootTimer.current);
  }, []);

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

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      setLines([]);
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && !caret.selection) {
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
      <section aria-label="Interactive terminal" className="terminal">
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
          {booting && (
            <div>
              <Prompt cwd={cwd} /> {BOOT_COMMAND.slice(0, typed)}<span className="terminal__block" aria-hidden="true" />
            </div>
          )}
          {lines.map((l) => (
            <div key={l.id}>{l.node}</div>
          ))}
          <label className="terminal__input-row" data-booting={booting || undefined}>
            <Prompt cwd={cwd} />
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
      </section>
    </div>
  );
}

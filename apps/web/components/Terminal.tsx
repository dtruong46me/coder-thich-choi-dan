"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

const BANNER = String.raw` _          _ _
| |__   ___| | | ___
| '_ \ / _ \ | |/ _ \
| | | |  __/ | | (_) |
|_| |_|\___|_|_|\___/`;

const Prompt = () => (
  <span>
    <span className="terminal__user">dinhtruong@ctcd</span>
    <span className="terminal__dim">:~$</span>
  </span>
);

type Props = {
  posts: { slug: string; title: string }[];
  whoami: string;
  practicing?: string;
};

/** The home page terminal: type a command or tap one of the buttons. */
export function Terminal({ posts, whoami, practicing }: Props) {
  const [lines, setLines] = useState<{ id: number; node: ReactNode }[]>([]);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const nextId = useRef(0);
  const screen = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    screen.current?.scrollTo({ top: screen.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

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
      case "help":
        return push(
          <div className="terminal__dim">
            commands: <span className="tk-ty">help</span> · <span className="tk-ty">ls posts</span> · <span className="tk-ty">whoami</span> ·{" "}
            <span className="tk-ty">play</span> · <span className="tk-ty">clear</span>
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
        return push(<div className="tk-ty">♪ {practicing || "Something on the guitar"}. Imagine it, the speakers are off.</div>);
      case "clear":
        return setLines([]);
      default:
        return push(
          <div className="terminal__dim">
            zsh: command not found: {cmd}. Try <span className="tk-ty">help</span>.
          </div>,
        );
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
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
    <section aria-label="Interactive terminal" className="terminal">
      <div className="terminal__bar">
        <div aria-hidden="true" className="terminal__lights">
          <span style={{ background: "#e0684b" }} />
          <span style={{ background: "#e0b04b" }} />
          <span style={{ background: "#6db36a" }} />
        </div>
        <span style={{ flex: 1, textAlign: "center" }}>dinhtruong@coderthichchoidan: ~</span>
        <span>zsh</span>
      </div>
      <div className="terminal__screen" ref={screen} onClick={() => input.current?.focus({ preventScroll: true })}>
        <div>
          <Prompt /> hello
        </div>
        <pre>{BANNER}</pre>
        <div>Hi, I&apos;m Dinh Truong Phan, a coder who likes playing music.</div>
        <div className="terminal__dim">
          Type <span className="tk-ty">help</span> for commands, or tap the buttons below.
        </div>
        {lines.map((l) => (
          <div key={l.id}>{l.node}</div>
        ))}
        <label className="terminal__input-row">
          <Prompt />
          <span className="sr-only">Terminal command</span>
          <input
            ref={input}
            className="terminal__input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
      </div>
      <div className="terminal__tray">
        <span className="terminal__dim" style={{ fontSize: 12, alignSelf: "center", marginRight: 4 }}>
          Try:
        </span>
        {["help", "ls posts", "play", "whoami"].map((c) => (
          <button key={c} type="button" onClick={() => run(c)}>
            {c}
          </button>
        ))}
      </div>
    </section>
  );
}

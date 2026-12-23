"use client";

import { useEffect, useId, useRef, useState } from "react";

let queue: Promise<unknown> = Promise.resolve(); // mermaid.initialize is global: draw one at a time

async function draw(id: string, source: string): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    fontFamily: css.getPropertyValue("--sans") || "sans-serif",
    themeVariables: {
      darkMode: document.documentElement.dataset.theme !== "light",
      background: v("--sf"), primaryColor: v("--sf2"), primaryTextColor: v("--ink"), primaryBorderColor: v("--mu"),
      secondaryColor: v("--acs"), tertiaryColor: v("--gds"), lineColor: v("--mu"), textColor: v("--ink"),
      noteBkgColor: v("--gds"), noteTextColor: v("--ink"), noteBorderColor: v("--gd"), edgeLabelBackground: v("--sf"),
      clusterBkg: v("--bg-elev"), clusterBorder: v("--ln2"),
    },
  });
  return (await mermaid.render(id, source)).svg;
}

/** Diagram drawn in the browser. The library (large) loads only when a diagram is near the screen. */
export function Mermaid({ source }: { source: string }) {
  const box = useRef<HTMLDivElement>(null);
  const id = "m" + useId().replace(/\W/g, "");
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState("");
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: "400px" });
    seen.observe(box.current!);
    const read = () => setTheme(document.documentElement.dataset.theme ?? "");
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    read();
    return () => {
      seen.disconnect();
      watch.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!visible || !source.trim()) return;
    let current = true;
    const timer = setTimeout(() => {
      queue = queue.then(async () => {
        if (!current) return;
        try {
          const next = await draw(id, source);
          if (current) {
            setSvg(next);
            setError("");
          }
        } catch (e) {
          if (current) setError((e as Error).message.split("\n").slice(0, 4).join("\n"));
        }
      });
    }, svg ? 300 : 0); // wait for a pause while the source is being edited
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, source, theme, id]);

  return (
    <div ref={box} className="diagram">
      {error && <p className="diagram__error" role="status">Diagram error: {error}</p>}
      {/* SVG from mermaid's strict mode, which sanitises labels */}
      {svg ? <div role="img" aria-label="Diagram" data-stale={!!error || undefined} dangerouslySetInnerHTML={{ __html: svg }} /> : <pre>{source}</pre>}
    </div>
  );
}

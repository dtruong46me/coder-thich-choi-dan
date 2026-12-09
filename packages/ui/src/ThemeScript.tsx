/**
 * Inline script for <head>: applies the saved theme (or the site default) before the
 * first paint, so there is no flash of the wrong theme.
 */
export function ThemeScript({ fallback = "dark" }: { fallback?: "dark" | "light" }) {
  const js = `try{var t=localStorage.getItem("theme");document.documentElement.dataset.theme=t==="light"||t==="dark"?t:${JSON.stringify(fallback)}}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}

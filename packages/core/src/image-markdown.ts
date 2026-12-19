export type ImageFields = { url: string; alt: string; caption: string };

export function imageMarkdown({ url, alt, caption }: ImageFields) {
  const text = alt.replace(/[\\\]]/g, "\\$&");
  const src = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
  const title = caption ? ' "' + caption.replace(/["\\]/g, "\\$&") + '"' : "";
  return "![" + text + "](" + src + title + ")";
}

export function readImage(line: string): ImageFields | null {
  const match = /^!\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)(?:\s+"((?:\\.|[^"\\])*)")?\)\s*$/.exec(line);
  if (!match) return null;
  return {
    url: match[2],
    alt: match[1].replace(/\\([\\\]])/g, "$1"),
    caption: (match[3] ?? "").replace(/\\(["\\])/g, "$1"),
  };
}

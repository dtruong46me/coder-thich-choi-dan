export const IMAGE_WIDTHS = [25, 50, 75] as const; // percent of the text column; none = full width
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];
export type ImageAlign = "left" | "right"; // none = centred
export type ImageLayout = { width?: ImageWidth; align?: ImageAlign };
export type ImageFields = { url: string; alt: string; caption: string } & ImageLayout;

export function imageMarkdown({ url, alt, caption, width, align }: ImageFields) {
  const text = alt.replace(/[\\\]]/g, "\\$&");
  const src = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
  const title = caption ? ' "' + caption.replace(/["\\]/g, "\\$&") + '"' : "";
  const layout = [width && `width=${width}%`, align && `align=${align}`].filter(Boolean).join(" ");
  return "![" + text + "](" + src + title + ")" + (layout && `{${layout}}`);
}

export function readImage(line: string): ImageFields | null {
  const match = /^!\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)(?:\s+"((?:\\.|[^"\\])*)")?\)(?:\{(?:width=(25|50|75)%)?\s*(?:align=(left|right))?\})?\s*$/.exec(line);
  if (!match) return null;
  return {
    url: match[2],
    alt: match[1].replace(/\\([\\\]])/g, "$1"),
    caption: (match[3] ?? "").replace(/\\(["\\])/g, "$1"),
    ...(match[4] ? { width: Number(match[4]) as ImageWidth } : {}),
    ...(match[5] ? { align: match[5] as ImageAlign } : {}),
  };
}

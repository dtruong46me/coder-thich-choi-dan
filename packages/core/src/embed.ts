/** Sites that may be shown in a frame. Anything else becomes a plain link card. */
export function embedFrame(input: string): { src: string; ratio?: string; height?: number } | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  const video = host === "youtu.be" ? parts[0]
    : ["youtube.com", "music.youtube.com"].includes(host)
      ? url.searchParams.get("v") ?? (["shorts", "embed", "live"].includes(parts[0]) ? parts[1] : undefined) : undefined;
  if (video && /^[\w-]{6,20}$/.test(video)) {
    const start = Number.parseInt(url.searchParams.get("t") ?? "", 10);
    return { src: `https://www.youtube-nocookie.com/embed/${video}${start > 0 ? `?start=${start}` : ""}`, ratio: "16 / 9" };
  }
  if (host === "vimeo.com" && /^\d+$/.test(parts[0] ?? "")) return { src: `https://player.vimeo.com/video/${parts[0]}`, ratio: "16 / 9" };
  if (host === "open.spotify.com") {
    const at = parts.findIndex((p) => ["track", "album", "playlist", "episode", "show", "artist"].includes(p));
    if (at >= 0 && /^\w+$/.test(parts[at + 1] ?? "")) {
      return { src: `https://open.spotify.com/embed/${parts[at]}/${parts[at + 1]}`, height: parts[at] === "track" ? 152 : 352 };
    }
  }
  if (host === "soundcloud.com" && parts.length >= 2) {
    return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.origin + url.pathname)}`, height: 166 };
  }
  if (host === "codepen.io" && parts[1] === "pen" && parts[2]) {
    return { src: `https://codepen.io/${encodeURIComponent(parts[0])}/embed/${encodeURIComponent(parts[2])}?default-tab=result`, height: 420 };
  }
  return null;
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

import { embedFrame, hostOf } from "@ctcd/core/embed";
import { Icon } from "./Icon";

export function Embed({ url, title }: { url: string; title: string }) {
  const frame = embedFrame(url);
  if (!frame) {
    return (
      <a className="embed-link" href={/^https?:/i.test(url) ? url : "#"} target="_blank" rel="noopener noreferrer">
        <Icon name="link" size={18} />
        <span><b>{title || url}</b><small>{hostOf(url)}</small></span>
        <Icon name="external" size={15} />
      </a>
    );
  }
  return (
    <figure className="embed">
      <iframe src={frame.src} title={title || hostOf(url)} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms"
        style={{ aspectRatio: frame.ratio, height: frame.height }} />
      {title && <figcaption>{title}</figcaption>}
    </figure>
  );
}

import { STATUS_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import type { PostStatus, Visibility } from "@ctcd/core/types";
import { Icon, type IconName } from "@ctcd/ui/Icon";

const TONE: Record<PostStatus, string> = { published: "badge badge--ok", draft: "badge badge--warn", archived: "badge badge--muted" };
const VIS_ICON: Record<Visibility, IconName> = { public: "globe", unlisted: "link", private: "lock" };

export const StatusBadge = ({ status }: { status: PostStatus }) => <span className={TONE[status]}>{STATUS_LABEL[status]}</span>;

const STATUS_ICON: Record<PostStatus, [icon: IconName, color: string]> = { published: ["check", "var(--ok)"], draft: ["pencil", "var(--gd)"], archived: ["archive", "var(--mu)"] };

/** The status as one coloured icon, for phones. */
export const StatusIcon = ({ status, edited }: { status: PostStatus; edited: boolean }) => {
  const [icon, color] = STATUS_ICON[status];
  return (
    <>
      <span className="sr-only">{STATUS_LABEL[status]}{edited && ", edits not published yet"}</span>
      <Icon name={icon} size={15} style={{ color }} />
      {edited && <Icon name="history" size={14} style={{ color: "var(--gd)" }} />}
    </>
  );
};

export const VisibilityLabel = ({ visibility }: { visibility: Visibility }) => (
  <span className="row" style={{ gap: 6 }}>
    <Icon name={VIS_ICON[visibility]} size={14} />
    <span>{VISIBILITY_LABEL[visibility]}</span>
  </span>
);

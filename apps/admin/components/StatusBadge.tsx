import { STATUS_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import type { PostStatus, Visibility } from "@ctcd/core/types";
import { Icon, type IconName } from "@ctcd/ui/Icon";

const TONE: Record<PostStatus, string> = { published: "badge badge--ok", draft: "badge badge--warn", archived: "badge badge--muted" };
const VIS_ICON: Record<Visibility, IconName> = { public: "globe", unlisted: "link", private: "lock" };

export const StatusBadge = ({ status }: { status: PostStatus }) => <span className={TONE[status]}>{STATUS_LABEL[status]}</span>;

export const VisibilityLabel = ({ visibility }: { visibility: Visibility }) => (
  <span className="row" style={{ gap: 6 }}>
    <Icon name={VIS_ICON[visibility]} size={14} />
    {VISIBILITY_LABEL[visibility]}
  </span>
);

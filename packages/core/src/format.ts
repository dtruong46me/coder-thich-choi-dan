// Formatting helpers that run on the server and in the browser. Dates are formatted
// in one fixed time zone so the two always agree.
import type { CommentStatus, Lang, PostStatus, PostType, Visibility } from "./types";

const TZ = "Asia/Ho_Chi_Minh";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...o });
const longF = fmt({ month: "short", day: "numeric", year: "numeric" });
const shortF = fmt({ month: "short", day: "numeric" });
const monthYearF = fmt({ month: "long", year: "numeric" });
const monthF = fmt({ month: "short" });
const dayF = fmt({ day: "2-digit" });
const timeF = fmt({ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

const d = (iso: string) => new Date(iso);

/** Nov 18, 2026 */
export const formatDate = (iso: string) => longF.format(d(iso));
/** Nov 18 */
export const formatShortDate = (iso: string) => shortF.format(d(iso));
/** November 2026 */
export const formatMonthYear = (iso: string) => monthYearF.format(d(iso));
/** Nov 24, 21:40 */
export const formatDateTime = (iso: string) => timeF.format(d(iso));
/** { day: "08", month: "NOV" } */
export const dayMonth = (iso: string) => ({ day: dayF.format(d(iso)), month: monthF.format(d(iso)).toUpperCase() });
/** yyyy-mm-dd, for <time dateTime> */
export const isoDate = (iso: string) => new Date(iso).toISOString().slice(0, 10);

/** "2 h ago", "Yesterday", or a short date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.round((now - d(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return "Yesterday";
  return formatShortDate(iso);
}

/** "Học Rust qua nhạc" → "hoc-rust-qua-nhac" */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

/** Lower-case and strip Vietnamese diacritics, for accent-insensitive search. */
export const fold = (s: string) => slugify(s).replace(/-/g, " ");

export const readingMinutes = (md: string) => Math.max(1, Math.round(md.split(/\s+/).filter(Boolean).length / 220));

export const TYPE_LABEL: Record<PostType, string> = {
  article: "Technical article",
  tutorial: "Tutorial",
  essay: "Personal essay",
  note: "Note",
  diary: "Diary",
};
export const LANG_LABEL: Record<Lang, string> = { vi: "Tiếng Việt", en: "English" };
export const STATUS_LABEL: Record<PostStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };
export const VISIBILITY_LABEL: Record<Visibility, string> = { public: "Public", unlisted: "Unlisted", private: "Private" };
export const COMMENT_STATUS_LABEL: Record<CommentStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  hidden: "Hidden",
  spam: "Spam",
};

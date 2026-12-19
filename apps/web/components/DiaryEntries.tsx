import Link from "next/link";
import { Fragment } from "react";
import { formatMonthYear, formatShortDate } from "@ctcd/core/format";
import type { DiaryEntry } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";

export function DiaryEntries({ entries }: { entries: DiaryEntry[] }) {
  return (
    <ol className="diary-list">
      {entries.map((entry, index) => {
        const month = formatMonthYear(entry.publishedAt);
        const content = (
          <>
            <time className="diary-list__date" dateTime={entry.publishedAt}>{formatShortDate(entry.publishedAt)}</time>
            <span className="diary-list__title">{entry.title}</span>
            {!entry.listed && <span className="private"><Icon name="lock" size={13} /> {entry.locked ? "Private" : "Title only"}</span>}
          </>
        );
        return (
          <Fragment key={entry.slug}>
            {(index === 0 || formatMonthYear(entries[index - 1].publishedAt) !== month) && (
              <li className="diary-list__month">{month}</li>
            )}
            <li className="diary-list__item">
              {entry.listed || entry.locked ? (
                <Link className="diary-list__row" href={`/blog/${entry.slug}`} prefetch={false}>{content}</Link>
              ) : <span className="diary-list__row">{content}</span>}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

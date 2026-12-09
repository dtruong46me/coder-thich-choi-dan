import type { Metadata } from "next";
import { Fragment } from "react";
import { formatMonthYear, formatShortDate } from "@ctcd/core/format";
import { Icon } from "@ctcd/ui/Icon";
import { getDiary } from "@/lib/data";

export const metadata: Metadata = { title: "Diary" };

export default async function DiaryPage() {
  const entries = await getDiary();
  return (
    <main className="container">
      <div className="page-head">
        <h1 className="page-title">Diary</h1>
        <p className="page-lead">Notes after guitar practice, half-finished code days, and sometimes nothing in particular.</p>
      </div>
      <div className="notice" style={{ maxWidth: 720 }}>
        <Icon name="lock" size={18} />
        Titles and dates are public. Only I can read the entries.
      </div>
      {entries.length === 0 && (
        <div className="empty">
          <b>No entries yet</b>
        </div>
      )}
      <ol className="diary-list">
        {entries.map((e, i) => {
          const month = formatMonthYear(e.publishedAt);
          const newMonth = i === 0 || formatMonthYear(entries[i - 1].publishedAt) !== month;
          return (
            <Fragment key={e.slug}>
              {newMonth && (
                <li className="diary-list__month" aria-hidden="true">
                  {month}
                </li>
              )}
              <li className="diary-list__item">
                <time className="diary-list__date" dateTime={e.publishedAt}>
                  {formatShortDate(e.publishedAt)}
                </time>
                <span className="diary-list__title">{e.title}</span>
                <span className="private">
                  <Icon name="lock" size={13} />
                  Private
                </span>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </main>
  );
}

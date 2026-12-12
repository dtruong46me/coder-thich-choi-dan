import type { Metadata } from "next";
import Link from "next/link";
import { fold, formatMonthYear, slugify } from "@ctcd/core/format";
import { Icon } from "@ctcd/ui/Icon";
import { DiaryEntries } from "@/components/DiaryEntries";
import { hasPermission } from "@ctcd/core/auth/roles";
import { listDiary } from "@ctcd/core/queries/public";
import { getCollections, getDiary } from "@/lib/data";
import { getAdmin } from "@/lib/viewer";

export const metadata: Metadata = { title: "Diary" };

type Filters = Promise<Record<"q" | "month" | "collection", string | string[] | undefined>>;

export default async function DiaryPage({ searchParams }: { searchParams: Filters }) {
  const user = await getAdmin();
  const privateDiary = user && (hasPermission(user, "read_diary") || hasPermission(user, "manage_diary"));
  const [filters, entries, collections] = await Promise.all([searchParams, privateDiary ? listDiary(true) : getDiary(), getCollections()]);
  const query = typeof filters.q === "string" ? filters.q.trim().slice(0, 100) : "";
  const month = typeof filters.month === "string" ? filters.month : "";
  const collection = typeof filters.collection === "string" ? filters.collection : "";
  const needle = fold(query);
  const months = [...new Set(entries.map(({ publishedAt }) => formatMonthYear(publishedAt)))];
  const entryCollections = new Set(entries.map(({ collectionSlug }) => collectionSlug));
  const options = collections.filter(({ slug }) => entryCollections.has(slug));
  const filtered = Boolean(query || month || collection);
  const visible = entries.filter((entry) =>
    (!needle || fold(entry.title).includes(needle)) &&
    (!month || slugify(formatMonthYear(entry.publishedAt)) === month) &&
    (!collection || entry.collectionSlug === collection),
  );
  return (
    <main className="container">
      <div className="page-head">
        <div className="diary-heading">
          <h1 className="page-title">Diary</h1>
          <details key={JSON.stringify([query, month, collection])} className="diary-filter">
            <summary className="btn btn--xs diary-filter__trigger" data-active={filtered || undefined}>
              {filtered ? "Filter active" : "Filter"}
              <Icon name="chevronDown" size={13} />
            </summary>
            <form action="/diary" method="get" className="card diary-filters">
              <div className="diary-filters__fields">
                <label className="field">
                  <span className="label">Search by title</span>
                  <input className="input" type="search" name="q" placeholder="Search diary entries…" defaultValue={query} maxLength={100} />
                </label>
                <label className="field">
                  <span className="label">Month</span>
                  <select className="input" name="month" defaultValue={month}>
                    <option value="">All months</option>
                    {months.map((label) => <option key={label} value={slugify(label)}>{label}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="label">Collection</span>
                  <select className="input" name="collection" defaultValue={collection}>
                    <option value="">All collections</option>
                    {options.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
                  </select>
                </label>
              </div>
              <div className="row-wrap diary-filters__actions">
                {filtered && <Link className="btn btn--sm btn--ghost" href="/diary">Clear filters</Link>}
                <button className="btn btn--sm btn--primary" type="submit">Apply filters</button>
              </div>
            </form>
          </details>
        </div>
        <p className="page-lead">Notes after guitar practice, half-finished code days, and sometimes nothing in particular.</p>
      </div>
      {entries.some((entry) => entry.locked) && <div className="notice diary-notice">
        <Icon name="lock" size={18} />
        Private entries show their title and date. Sign in with an account that has access to read them.
      </div>}
      {visible.length ? <DiaryEntries entries={visible} /> : (
        <div className="empty diary-notice">
          <b>{filtered ? "No entries match your filters" : "No entries yet"}</b>
        </div>
      )}
    </main>
  );
}

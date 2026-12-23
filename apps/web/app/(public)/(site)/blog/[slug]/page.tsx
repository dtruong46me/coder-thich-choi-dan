import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "@ctcd/core/env";
import { loginUrl } from "@ctcd/core/auth/login-destination";
import { formatDate, STATUS_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import { headings, parseMarkdown } from "@ctcd/core/markdown";
import { getMemberPost, getPostPreview } from "@ctcd/core/queries/public";
import { Icon } from "@ctcd/ui/Icon";
import { ArticleContent } from "@ctcd/ui/ArticleContent";
import { readSource } from "@ctcd/core/post-source";
import { collectionHref } from "@/components/CollectionIcon";
import { IntentLink } from "@/components/IntentLink";
import { CopyLinkButton } from "@/components/PostActions";
import { Tag } from "@/components/PostList";
import { ReadingProgress, Toc } from "@/components/Reading";
import { getArticle, getLockedDiaryEntry, getOlderPost, getPost, getSettings } from "@/lib/data";
import { getAdmin } from "@/lib/viewer";

type Params = Promise<{ slug: string }>;

/** The live post, or for the signed-in owner, the current draft (preview). */
async function load(slug: string) {
  const [admin, published] = await Promise.all([getAdmin(), getArticle(slug)]);
  const editable = admin ? await getPostPreview(slug, admin) : null;
  if (editable?.preview?.draft) return { post: editable, canEdit: true, older: undefined };
  if (published) return { ...published, canEdit: !!editable };
  return { post: admin ? await getMemberPost(slug, admin) : null, canEdit: !!editable, older: undefined };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    const entry = await getLockedDiaryEntry(slug);
    return entry ? { title: entry.title, robots: { index: false } } : { title: "Not found" };
  }
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: { title: post.title, description: post.excerpt, type: "article", images: post.cover ? [post.cover.url] : [] },
  };
}

export default async function PostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const { post, canEdit, older } = await load(slug);
  if (!post) {
    const entry = await getLockedDiaryEntry(slug);
    if (!entry) notFound();
    const signedIn = !!(await getAdmin());
    return (
      <main className="container">
        <header className="page-head">
          <h1 className="page-title">{entry.title}</h1>
          <p className="page-lead"><time dateTime={entry.publishedAt}>{formatDate(entry.publishedAt)}</time></p>
        </header>
        <section className="card locked-entry" aria-labelledby="locked-entry-heading">
          <Icon name="lock" size={22} />
          <div className="stack">
            <h2 id="locked-entry-heading" className="h2">{signedIn ? "This entry is private" : "Sign in to read this entry"}</h2>
            <p className="muted">
              {signedIn ? "Your account doesn’t have access to this entry. Ask the site owner for access." : "Use the Google account that has been given access to Diary."}
            </p>
            <div className="row-wrap">
              {!signedIn && <a className="btn btn--primary" href={loginUrl(slug).href}>Sign in</a>}
              <Link className="btn" href="/diary">Back to Diary</Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const isPreview = !!post.preview;
  const { profile } = await getSettings();
  const source = readSource(post.bodyMd);
  const markdown = source?.markdown ?? post.bodyMd;
  const blocks = parseMarkdown(markdown);
  const sections = headings(blocks);
  const toc = sections.length ? sections : [{ id: "article", text: "Article" }];

  return (
    <>
      <ReadingProgress targetId="article" />
      <main className="container">
        {isPreview && (
          <div className="notice notice--info preview-banner">
            <Icon name="eye" size={18} />
            <div>
              <b>Preview of your draft.</b> Status: {STATUS_LABEL[post.preview!.status]}, {VISIBILITY_LABEL[post.preview!.visibility]}. Visitors{" "}
              {post.preview!.status === "published" ? "still see the last published version" : "cannot see this post"}.{" "}
              <a href={`${env.adminUrl}/posts/${post.id}`} className="accent" style={{ fontWeight: 600 }}>
                Open in the editor
              </a>
            </div>
          </div>
        )}
        <div className="article-layout" style={{ paddingTop: isPreview ? 24 : undefined }}>
          <Toc items={toc} />
          <article className="article" id="article">
            <ArticleContent title={post.title} subtitle={post.excerpt} date={source?.date || post.publishedAt}
              author={source?.author || profile.handle || profile.author} markdown={markdown} parsed={blocks} cover={post.cover}
              collection={post.collection && <Link href={collectionHref(post.collection)}>{post.collection.name}</Link>} />

            {post.tags.length > 0 && (
              <div className="tags" style={{ marginTop: 32 }}>
                {post.tags.map((t) => (
                  <Tag key={t} name={t} href={`/blog?tag=${t}`} />
                ))}
              </div>
            )}

            <div className="article__actions">
              <div className="row">
                {canEdit && (
                  <a href={`${env.adminUrl}/posts/${post.id}`} className="btn">
                    <Icon name="pencil" /> Edit
                  </a>
                )}
                <CopyLinkButton />
              </div>
            </div>

            <Suspense fallback={null}>
              <OlderPost publishedAt={post.publishedAt} cached={older} />
            </Suspense>
          </article>
        </div>
      </main>
    </>
  );
}

async function OlderPost({ publishedAt, cached }: {
  publishedAt: string;
  cached?: { slug: string; title: string } | null;
}) {
  // Drafts and private articles have no public navigation result.
  const older = cached === undefined ? await getOlderPost(publishedAt) : cached;
  return older ? (
    <nav aria-label="More posts" className="more-posts">
      <IntentLink href={`/blog/${older.slug}`} className="card lift">
        <small>
          <Icon name="chevronLeft" size={14} />
          Older post
        </small>
        <b>{older.title}</b>
      </IntentLink>
    </nav>
  ) : null;
}

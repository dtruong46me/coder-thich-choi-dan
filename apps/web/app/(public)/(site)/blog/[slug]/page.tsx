import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "@ctcd/core/env";
import { loginUrl } from "@ctcd/core/auth/login-destination";
import { formatDate, STATUS_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import { headings, parseMarkdown } from "@ctcd/core/markdown";
import { hasLiked } from "@ctcd/core/mutations/public";
import { getMemberPost, getPostPreview } from "@ctcd/core/queries/public";
import type { PublicComment } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";
import { ArticleContent } from "@ctcd/ui/ArticleContent";
import { readSource } from "@ctcd/core/post-source";
import { CommentForm } from "@/components/CommentForm";
import { collectionHref } from "@/components/CollectionIcon";
import { CopyLinkButton, LikeButton } from "@/components/PostActions";
import { Tag } from "@/components/PostList";
import { ReadingProgress, Toc } from "@/components/Reading";
import { getComments, getLockedDiaryEntry, getOlderPost, getPost, getSettings } from "@/lib/data";
import { getAdmin, getVisitorId } from "@/lib/viewer";

type Params = Promise<{ slug: string }>;

/** The live post, or for the signed-in owner, the current draft (preview). */
async function load(slug: string) {
  const admin = await getAdmin();
  const editable = admin ? await getPostPreview(slug, admin) : null;
  if (editable?.preview?.draft) return { post: editable, canEdit: true, protectedPost: true };
  const published = await getPost(slug);
  if (published) return { post: published, canEdit: !!editable, protectedPost: false };
  return { post: admin ? await getMemberPost(slug, admin) : null, canEdit: !!editable, protectedPost: true };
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
  const { post, canEdit, protectedPost } = await load(slug);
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
  const [settings, comments, older, visitor] = await Promise.all([
    getSettings(),
    protectedPost ? Promise.resolve<PublicComment[]>([]) : getComments(slug, post.id),
    getOlderPost(post.publishedAt),
    getVisitorId(),
  ]);
  const liked = visitor && !protectedPost ? await hasLiked(post.id, visitor) : false;
  const source = readSource(post.bodyMd);
  const markdown = source?.markdown ?? post.bodyMd;
  const blocks = parseMarkdown(markdown);
  const sections = headings(blocks);
  const toc = [
    ...(sections.length ? sections : [{ id: "article", text: "Article" }]),
    ...(protectedPost ? [] : [{ id: "comments", text: "Comments" }]),
  ];
  const top = comments.filter((c) => !c.parentId);
  const { comments: cs, profile } = settings;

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
              author={source?.author || profile.handle || profile.author} markdown={markdown} cover={post.cover}
              collection={post.collection && <Link href={collectionHref(post.collection)}>{post.collection.name}</Link>} />

            {post.tags.length > 0 && (
              <div className="tags" style={{ marginTop: 32 }}>
                {post.tags.map((t) => (
                  <Tag key={t} name={t} href={`/blog?tag=${t}`} />
                ))}
              </div>
            )}

            <div className="article__actions">
              {!protectedPost && <LikeButton slug={post.slug} count={post.likes} liked={liked} enabled={cs.likes} />}
              <div className="row">
                {canEdit && (
                  <a href={`${env.adminUrl}/posts/${post.id}`} className="btn">
                    <Icon name="pencil" /> Edit
                  </a>
                )}
                <CopyLinkButton />
              </div>
            </div>

            {older && (
              <nav aria-label="More posts" className="more-posts">
                <Link href={`/blog/${older.slug}`} className="card lift">
                  <small>
                    <Icon name="chevronLeft" size={14} />
                    Older post
                  </small>
                  <b>{older.title}</b>
                </Link>
              </nav>
            )}

            {!protectedPost && (
              <section id="comments" aria-labelledby="ct" className="comments">
                <h2 id="ct">
                  {comments.length} {comments.length === 1 ? "comment" : "comments"}
                </h2>
                {top.map((c) => (
                  <div key={c.id}>
                    <CommentItem c={c} />
                    {comments
                      .filter((r) => r.parentId === c.id)
                      .map((r) => (
                        <CommentItem key={r.id} c={r} reply />
                      ))}
                  </div>
                ))}
                {cs.allow ? (
                  <CommentForm slug={post.slug} allowAnonymous={cs.anonymous} />
                ) : (
                  <p className="notice" style={{ marginTop: 20 }}>
                    Comments are closed.
                  </p>
                )}
              </section>
            )}
          </article>
        </div>
      </main>
    </>
  );
}

function CommentItem({ c, reply = false }: { c: PublicComment; reply?: boolean }) {
  return (
    <div className={reply ? "comment comment--reply" : "comment"}>
      <span aria-hidden="true" className={c.isAuthor ? "avatar avatar--accent" : "avatar"}>
        {c.authorName ? c.authorName[0].toUpperCase() : "?"}
      </span>
      <div>
        <div className="comment__head">
          {c.authorName ?? <i>Anonymous</i>}
          {c.isAuthor && <span className="badge badge--accent badge--plain">Author</span>}
          <time dateTime={c.createdAt}>{formatDate(c.createdAt)}</time>
        </div>
        <p>{c.body}</p>
      </div>
    </div>
  );
}

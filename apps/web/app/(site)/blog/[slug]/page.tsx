import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "@ctcd/core/env";
import { formatDate, STATUS_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import { headings, parseMarkdown } from "@ctcd/core/markdown";
import { hasLiked } from "@ctcd/core/mutations/public";
import { getPostPreview } from "@ctcd/core/queries/public";
import type { PublicComment } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";
import { ArticleContent } from "@ctcd/ui/ArticleContent";
import { readSource } from "@ctcd/core/post-source";
import { CommentForm } from "@/components/CommentForm";
import { CopyLinkButton, LikeButton } from "@/components/PostActions";
import { Tag } from "@/components/PostList";
import { ReadingProgress, Toc } from "@/components/Reading";
import { getComments, getOlderPost, getPost, getSettings } from "@/lib/data";
import { getAdmin, getVisitorId } from "@/lib/viewer";

type Params = Promise<{ slug: string }>;

/** The live post, or for the signed-in owner, the current draft (preview). */
async function load(slug: string) {
  const admin = await getAdmin();
  if (admin) {
    const preview = await getPostPreview(slug);
    // show the draft only if it differs from what's public (or nothing is public)
    if (preview?.preview?.draft) return { post: preview, admin };
  }
  return { post: await getPost(slug), admin };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return { title: "Not found" };
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: { title: post.title, description: post.excerpt, type: "article", images: post.cover ? [post.cover.url] : [] },
  };
}

export default async function PostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const { post, admin } = await load(slug);
  if (!post) notFound();

  const isPreview = !!post.preview;
  const [settings, comments, older, visitor] = await Promise.all([
    getSettings(),
    isPreview ? Promise.resolve<PublicComment[]>([]) : getComments(slug, post.id),
    getOlderPost(post.publishedAt),
    getVisitorId(),
  ]);
  const liked = visitor && !isPreview ? await hasLiked(post.id, visitor) : false;
  const source = readSource(post.bodyMd);
  const markdown = source?.markdown ?? post.bodyMd;
  const blocks = parseMarkdown(markdown);
  const toc = headings(blocks);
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
          <article className="article" id="article">
            <nav aria-label="Path" className="crumbs">
              <Link href="/">~</Link>
              <span className="crumbs__sep">/</span>
              <Link href="/blog">blog</Link>
              <span className="crumbs__sep">/</span>
              <span aria-current="page">{post.slug}</span>
            </nav>

            <ArticleContent title={post.title} subtitle={post.excerpt} date={source?.date || post.publishedAt}
              author={source?.author || profile.handle || profile.author} markdown={markdown} cover={post.cover}
              collection={post.collection && <Link href={`/blog?collection=${post.collection.slug}`}>{post.collection.name}</Link>} />

            {post.tags.length > 0 && (
              <div className="tags" style={{ marginTop: 32 }}>
                {post.tags.map((t) => (
                  <Tag key={t} name={t} href={`/blog?tag=${t}`} />
                ))}
              </div>
            )}

            <div className="article__actions">
              <LikeButton slug={post.slug} count={post.likes} liked={liked} enabled={cs.likes && !isPreview} />
              <div className="row">
                {admin && (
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

            {!isPreview && (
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

          <Toc items={[...toc, ...(isPreview ? [] : [{ id: "comments", text: "Comments" }])]} />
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

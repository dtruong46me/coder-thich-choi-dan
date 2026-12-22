import Link from "next/link";
import { ArticleLink } from "./ArticleLink";
import { formatDate } from "@ctcd/core/format";
import type { PublicPost } from "@ctcd/core/types";

export function Tag({ name, href }: { name: string; href?: string }) {
  const inner = (
    <>
      <span className="tag__hash">#</span>
      {name}
    </>
  );
  return href ? (
    <Link href={href} className="tag">
      {inner}
    </Link>
  ) : (
    <span className="tag">{inner}</span>
  );
}

export function PostMeta({ post, lang = true }: { post: PublicPost; lang?: boolean }) {
  return (
    <div className="meta">
      <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
      <span aria-hidden="true" className="dot" />
      <span>{post.minutes} min read</span>
      {lang && (
        <>
          <span aria-hidden="true" className="dot" />
          <span>{post.lang.toUpperCase()}</span>
        </>
      )}
    </div>
  );
}

export function PostRow({ post }: { post: PublicPost }) {
  return (
    <ArticleLink href={`/blog/${post.slug}`} className="post-row">
      <div className="post-row__body">
        <h3>{post.title}</h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        <div className="post-row__foot">
          <PostMeta post={post} />
          <div className="tags">
            {post.tags.map((t) => (
              <Tag key={t} name={t} />
            ))}
          </div>
        </div>
      </div>
      {post.cover && (
        <div className="post-row__thumb">
          <img src={post.cover.url} alt="" loading="lazy" />
        </div>
      )}
    </ArticleLink>
  );
}

export function FeaturedPost({ post }: { post: PublicPost }) {
  return (
    <ArticleLink href={`/blog/${post.slug}`} className="card lift featured">
      {post.cover && <div className="featured__img"><img src={post.cover.url} alt="" /></div>}
      <div className="featured__body">
        <span className="pill-new">Latest</span>
        <h3>{post.title}</h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        <div style={{ marginTop: "auto" }}>
          <PostMeta post={post} lang={false} />
        </div>
      </div>
    </ArticleLink>
  );
}

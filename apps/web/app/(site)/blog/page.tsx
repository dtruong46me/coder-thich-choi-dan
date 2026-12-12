import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@ctcd/ui/Icon";
import { hasPermission } from "@ctcd/core/auth/roles";
import { listPrivateBlogPosts } from "@ctcd/core/queries/public";
import { BlogExplorer } from "@/components/BlogExplorer";
import { collectionHref } from "@/components/CollectionIcon";
import { PostRow } from "@/components/PostList";
import { getCollections, getPosts, getSettings, getTags } from "@/lib/data";
import { getAdmin } from "@/lib/viewer";

export const metadata: Metadata = { title: "Blog" };

type Search = Promise<{ tag?: string; collection?: string; q?: string }>;

export default async function BlogPage({ searchParams }: { searchParams: Search }) {
  const privatePosts = getAdmin().then((user) => user && hasPermission(user, "private_posts") ? listPrivateBlogPosts(user) : []);
  const [sp, posts, tags, collections, settings, memberPosts] = await Promise.all([searchParams, getPosts(), getTags(), getCollections(), getSettings(), privatePosts]);

  // series card: the featured collection's posts, oldest first
  const series = collections.find((c) => c.slug === settings.site.featuredCollection);
  const parts = series ? posts.filter((p) => p.collection?.slug === series.slug).reverse() : [];

  const aside = (
    <>
      {series && parts.length > 0 && (
        <div className="card series">
          <p className="eyebrow" style={{ marginBottom: 8 }}>Series</p>
          <h2>{series.name}</h2>
          <p className="muted" style={{ fontSize: 14 }}>
            {series.description}
          </p>
          <ol>
            {parts.slice(0, 6).map((p, i) => (
              <li key={p.slug}>
                <span className="series__n">{i + 1}</span>
                <Link href={`/blog/${p.slug}`}>{p.title}</Link>
              </li>
            ))}
          </ol>
          <Link href={collectionHref(series)} className="link">
            See the whole series
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>
      )}
      <div className="notice">
        <Icon name="lock" size={18} />
        <div>
          The diary has its own page and only shows titles.{" "}
          <Link href="/diary" className="accent" style={{ fontWeight: 500 }}>
            Open the diary
          </Link>
        </div>
      </div>
    </>
  );

  return (
    <main className="container">
      <div className="page-head" style={{ paddingBottom: 0 }}>
        <h1 className="page-title">Blog</h1>
        <p className="page-lead">Every post in one place. Filter by tag, type or language.</p>
        <BlogExplorer
          key={`${sp.tag ?? ""}|${sp.collection ?? ""}`}
          posts={posts}
          tags={tags}
          collections={collections.map(({ slug, name }) => ({ slug, name }))}
          initial={{ tag: sp.tag, collection: sp.collection, q: sp.q }}
          aside={aside}
          pageSize={settings.site.postsPerPage}
        />
      </div>
      {memberPosts.length > 0 && (
        <section className="member-posts" aria-labelledby="private-posts">
          <h2 className="h2" id="private-posts">Private posts</h2>
          {memberPosts.map((post) => <PostRow key={post.id} post={post} />)}
        </section>
      )}
    </main>
  );
}

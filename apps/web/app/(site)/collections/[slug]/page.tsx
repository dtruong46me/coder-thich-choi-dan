import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@ctcd/ui/Icon";
import { CollectionIcon } from "@/components/CollectionIcon";
import { DiaryEntries } from "@/components/DiaryEntries";
import { PostRow } from "@/components/PostList";
import { getCollections, getDiary, getPosts } from "@/lib/data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const collection = (await getCollections()).find((item) => item.slug === slug);
  return collection ? { title: collection.name, description: collection.description } : { title: "Collection not found" };
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params;
  const collection = (await getCollections()).find((item) => item.slug === slug);
  if (!collection) notFound();

  const isDiary = collection.slug === "diary";
  const [allPosts, diary] = await Promise.all([
    !isDiary && collection.visibility === "public" ? getPosts() : [],
    getDiary(),
  ]);
  const posts = allPosts.filter((post) => post.collection?.slug === collection.slug).reverse();
  const entries = isDiary ? diary : diary.filter((entry) => entry.collectionSlug === collection.slug && !entry.listed);

  return (
    <main className="container collection-detail">
      <header className="page-head">
        <div className="collection-detail__heading">
          <CollectionIcon icon={collection.icon} large />
          <h1 className="page-title">{collection.name}</h1>
        </div>
        {collection.description && <p className="page-lead">{collection.description}</p>}
      </header>
      <div className="collection-detail__body">
        {posts.length > 0 && (
          <section aria-labelledby="collection-posts">
            <h2 className="h2" id="collection-posts">Posts</h2>
            {posts.map((post) => <PostRow key={post.id} post={post} />)}
          </section>
        )}
        {entries.length > 0 && (
          <section aria-labelledby="collection-diary">
            <div className="section-head">
              <h2 className="h2" id="collection-diary">Diary entries</h2>
              {isDiary && <Link href="/diary" className="link">Filter diary <Icon name="arrowRight" size={15} /></Link>}
            </div>
            <DiaryEntries entries={entries} />
          </section>
        )}
        {!posts.length && !entries.length && <div className="empty"><b>No entries to show yet</b></div>}
      </div>
    </main>
  );
}

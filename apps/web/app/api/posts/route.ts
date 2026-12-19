// GET /api/posts?tag=rust&collection=programming&q=hoc+rust
// Public, listed posts (newest first). Used by the ⌘K search and available to anyone.
import { fold } from "@ctcd/core/format";
import { handle } from "@ctcd/core/http";
import { getPosts } from "@/lib/data";

export function GET(request: Request) {
  return handle(async () => {
    const url = new URL(request.url);
    const tag = url.searchParams.get("tag");
    const collection = url.searchParams.get("collection");
    const q = fold(url.searchParams.get("q") ?? "");
    const posts = (await getPosts()).filter(
      (p) =>
        (!tag || p.tags.includes(tag)) &&
        (!collection || p.collection?.slug === collection) &&
        (!q || fold(`${p.title} ${p.excerpt} ${p.tags.join(" ")}`).includes(q)),
    );
    return { posts };
  });
}

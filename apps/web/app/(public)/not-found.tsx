import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container" style={{ minHeight: "70vh", display: "grid", placeItems: "center" }}>
      <div style={{ textAlign: "center" }}>
        <p className="mono accent" style={{ marginBottom: 14 }}>
          zsh: no such file or directory
        </p>
        <h1 className="page-title">Page not found</h1>
        <p className="page-lead" style={{ margin: "14px auto 0" }}>
          The link may be old, or the post may be private.
        </p>
        <div className="row" style={{ justifyContent: "center", marginTop: 28 }}>
          <Link href="/" className="btn btn--primary">
            Go home
          </Link>
          <Link href="/blog" className="btn">
            Browse the blog
          </Link>
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "80vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="stack" style={{ alignItems: "center", textAlign: "center", gap: 10 }}>
        <p className="mono accent">404</p>
        <h1 style={{ font: "500 34px var(--serif)" }}>Not found</h1>
        <p className="muted">This page or record does not exist (maybe it was deleted).</p>
        <Link href="/admin" className="btn btn--primary" style={{ marginTop: 10 }}>
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}

import { one } from "@ctcd/core/db";
import { env } from "@ctcd/core/env";
import { Shell } from "@/components/Shell";
import { requireAdmin } from "@/lib/session";

// Every page under (panel) needs a signed-in admin; others go to /login.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const counts = (await one<{ posts: number; pending: number }>(
    `SELECT (SELECT count(*) FROM posts) AS posts, (SELECT count(*) FROM comments WHERE status = 'pending') AS pending`,
  ))!;
  return (
    <Shell admin={admin} webUrl={env.webUrl} counts={counts}>
      {children}
    </Shell>
  );
}

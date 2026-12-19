import { canManageAllContent } from "@ctcd/core/auth/roles";
import { requireAdmin } from "@/admin/lib/session";
import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { listAdminComments } from "@ctcd/core/queries/admin";
import { CommentQueue } from "@/admin/components/CommentQueue";
import { PageHeader } from "@/admin/components/PageHeader";

export const metadata: Metadata = { title: "Comments" };

export default async function CommentsPage() {
  const admin = await requireAdmin("moderate_comments");
  const comments = await listAdminComments(undefined, canManageAllContent(admin));
  return (
    <>
      <PageHeader title="Comments" description="New comments wait in Pending until you approve them (change this in Settings)." />
      <div style={{ maxWidth: 900 }}>
        <CommentQueue comments={comments} webUrl={env.webUrl} />
      </div>
    </>
  );
}

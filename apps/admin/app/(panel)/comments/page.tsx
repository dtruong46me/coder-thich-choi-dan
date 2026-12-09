import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { listAdminComments } from "@ctcd/core/queries/admin";
import { CommentQueue } from "@/components/CommentQueue";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Comments" };

export default async function CommentsPage() {
  const comments = await listAdminComments();
  return (
    <>
      <PageHeader title="Comments" description="New comments wait in Pending until you approve them (change this in Settings)." />
      <div style={{ maxWidth: 900 }}>
        <CommentQueue comments={comments} webUrl={env.webUrl} />
      </div>
    </>
  );
}

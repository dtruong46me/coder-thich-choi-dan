"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { COMMENT_STATUS_LABEL, timeAgo } from "@ctcd/core/format";
import { COMMENT_STATUSES, type AdminComment, type CommentStatus } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

export function CommentQueue({ comments, webUrl }: { comments: AdminComment[]; webUrl: string }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [tab, setTab] = useState<CommentStatus>("pending");
  const [replying, setReplying] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  // the author's own replies show under the comment they answer
  const readers = comments.filter((c) => !c.isAuthor);
  const repliesTo = (id: number) => comments.filter((c) => c.isAuthor && c.parentId === id);
  const list = readers.filter((c) => c.status === tab);

  const run = async (c: AdminComment, label: string, work: () => Promise<unknown>) => {
    setBusy(c.id);
    try {
      await work();
      toast(label);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  };
  const setStatus = (c: AdminComment, status: CommentStatus, label: string) => run(c, label, () => api(`/comments/${c.id}`, "PATCH", { status }));

  return (
    <>
      <div role="tablist" aria-label="Comment status" className="tabs">
        {COMMENT_STATUSES.map((s) => (
          <button key={s} type="button" role="tab" className="tab" aria-selected={tab === s} onClick={() => setTab(s)}>
            {COMMENT_STATUS_LABEL[s]}
            <span className="tab__n">{readers.filter((c) => c.status === s).length}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {list.map((c) => (
          <article key={c.id} className="mod-item" style={{ opacity: busy === c.id ? 0.5 : 1 }}>
            <span aria-hidden="true" className="avatar" style={{ width: 38, height: 38, fontSize: 14 }}>
              {c.authorName ? c.authorName[0].toUpperCase() : "?"}
            </span>
            <div className="grow">
              <div className="mod-item__head">
                <b>{c.authorName ?? <i>Anonymous</i>}</b>
                <span className="muted">
                  on{" "}
                  <a href={`${webUrl}/blog/${c.postSlug}#comments`} target="_blank" rel="noopener">
                    {c.postTitle}
                  </a>
                </span>
                <span className="cell-mono">{timeAgo(c.createdAt)}</span>
              </div>
              <p className="mod-item__body">{c.body}</p>
              {repliesTo(c.id).map((r) => (
                <p key={r.id} className="mod-item__reply">
                  <b>You replied:</b> {r.body}
                </p>
              ))}

              {replying === c.id && (
                <form
                  className="stack"
                  style={{ gap: 8, marginBottom: 12 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(c, c.status === "pending" ? "Reply posted and comment approved" : "Reply posted", () => api(`/comments/${c.id}/reply`, "POST", { body: reply })).then(() => {
                      setReplying(null);
                      setReply("");
                    });
                  }}
                >
                  <label htmlFor={`reply-${c.id}`} className="sr-only">
                    Reply
                  </label>
                  <textarea id={`reply-${c.id}`} className="input" rows={3} required autoFocus value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Your reply, shown as the author" />
                  <div className="row">
                    <button type="submit" className="btn btn--xs btn--primary">
                      <Icon name="send" size={13} /> Post reply
                    </button>
                    <button type="button" className="btn btn--xs btn--ghost" onClick={() => setReplying(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="row-wrap" style={{ gap: 6 }}>
                {c.status === "pending" && (
                  <button type="button" className="btn btn--xs btn--primary" onClick={() => setStatus(c, "approved", "Approved: now visible on the post")}>
                    <Icon name="check" size={13} /> Approve
                  </button>
                )}
                {(c.status === "pending" || c.status === "approved") && replying !== c.id && (
                  <button type="button" className="btn btn--xs" onClick={() => setReplying(c.id)}>
                    <Icon name="reply" size={13} /> Reply
                  </button>
                )}
                {(c.status === "pending" || c.status === "approved") && (
                  <button type="button" className="btn btn--xs" onClick={() => setStatus(c, "hidden", "Hidden")}>
                    Hide
                  </button>
                )}
                {c.status === "pending" && (
                  <button type="button" className="btn btn--xs" onClick={() => setStatus(c, "spam", "Marked as spam")}>
                    Spam
                  </button>
                )}
                {(c.status === "hidden" || c.status === "spam") && (
                  <button type="button" className="btn btn--xs" onClick={() => setStatus(c, "pending", "Moved back to Pending")}>
                    <Icon name="refresh" size={13} /> Move to pending
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--xs btn--ghost btn--danger"
                  onClick={async () => {
                    if (await confirm({ title: "Delete this comment?", body: "Replies to it are deleted too.", confirmLabel: "Delete", danger: true })) {
                      run(c, "Comment deleted", () => api(`/comments/${c.id}`, "DELETE"));
                    }
                  }}
                >
                  <Icon name="trash" size={13} /> Delete
                </button>
                <span className="cell-mono" style={{ marginLeft: "auto", fontSize: 11.5 }} title="Anonymous visitor id: same id = same browser">
                  visitor {c.visitorId ? c.visitorId.slice(0, 6) : "—"}
                </span>
              </div>
            </div>
          </article>
        ))}
        {list.length === 0 && (
          <div className="empty">
            <div className="empty__icon">
              <Icon name="comment" size={22} />
            </div>
            <b>Nothing here</b>
            <span>{tab === "pending" ? "All caught up. New comments will wait here." : `No ${COMMENT_STATUS_LABEL[tab].toLowerCase()} comments.`}</span>
          </div>
        )}
      </div>
    </>
  );
}

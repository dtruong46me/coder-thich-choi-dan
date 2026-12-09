import { env } from "@ctcd/core/env";
import type { AdminUser } from "@ctcd/core/types";
import { Icon } from "@ctcd/ui/Icon";

/** Thin bar shown only to the signed-in owner: links into the admin. */
export function OwnerBar({ admin, editPostId }: { admin: AdminUser; editPostId?: number }) {
  return (
    <div className="owner-bar">
      <div className="container">
        <Icon name="shield" size={14} style={{ color: "var(--ac)" }} />
        <span>
          Signed in as <b>{admin.name || admin.email}</b>
        </span>
        <span className="grow" />
        {editPostId && (
          <a href={`${env.adminUrl}/posts/${editPostId}`}>
            <Icon name="pencil" size={13} /> Edit this post
          </a>
        )}
        <a href={env.adminUrl}>
          <Icon name="dashboard" size={13} /> Admin
        </a>
      </div>
    </div>
  );
}

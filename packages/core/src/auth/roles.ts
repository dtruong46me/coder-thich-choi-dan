import type { AdminUser, Permission } from "../types";

export const PERMISSIONS = [
  { id: "write_posts", label: "Write posts", detail: "Create and edit your own blog drafts." },
  { id: "manage_posts", label: "Edit blog posts", detail: "Edit other people’s blog posts and drafts." },
  { id: "publish_posts", label: "Publish and archive", detail: "Change the publication status of posts or Diary entries you can edit." },
  { id: "delete_posts", label: "Delete posts", detail: "Delete posts or Diary entries you can edit." },
  { id: "private_posts", label: "Access private blog posts", detail: "Read published private posts. With Edit blog posts, also edit private drafts and posts." },
  { id: "read_diary", label: "Read Diary", detail: "Open published Diary entries, including entries with private content." },
  { id: "manage_diary", label: "Edit Diary", detail: "Read, create and edit Diary entries and drafts." },
  { id: "manage_collections", label: "Manage collections and tags", detail: "Requires editing blog posts and Diary, access to private blog posts, and publishing permission." },
  { id: "moderate_comments", label: "Moderate comments", detail: "Moderate comments on published public blog posts. Full editorial access also allows moderation on protected posts." },
  { id: "manage_settings", label: "Manage site settings", detail: "Change the site profile, homepage and reader settings." },
] as const satisfies readonly { id: Permission; label: string; detail: string }[];

export type Access = Permission | "member" | "owner" | "posts" | "collections" | "dashboard";
export const hasPermission = (user: AdminUser, permission: Permission) => user.permissions.includes(permission);
export const canCreate = (user: AdminUser) => hasPermission(user, "write_posts") || hasPermission(user, "manage_diary");
export const canManageAllContent = (user: AdminUser) =>
  hasPermission(user, "manage_posts") && hasPermission(user, "private_posts") && hasPermission(user, "manage_diary");

export function canAccess(user: AdminUser, access: Access): boolean {
  switch (access) {
    case "member": return true;
    case "owner": return user.role === "owner";
    case "posts": return canCreate(user) || hasPermission(user, "manage_posts");
    case "collections": return hasPermission(user, "manage_collections") && hasPermission(user, "publish_posts") && canManageAllContent(user);
    case "dashboard": return canManageAllContent(user) && hasPermission(user, "moderate_comments");
    default: return hasPermission(user, access);
  }
}

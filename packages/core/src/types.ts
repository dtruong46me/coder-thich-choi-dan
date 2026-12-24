// Shared domain types. Values match the CHECK constraints in db/migrations.
import type { ProfileLink } from "./profile-links";

export type Lang = "vi" | "en";
/** The name of a type from the admin's list, "" for none, or the built-in "diary". */
export type PostType = string;
export type PostStatus = "draft" | "published" | "archived";
export type Visibility = "public" | "unlisted" | "private";
export type CommentStatus = "pending" | "approved" | "hidden" | "spam";
export type CollectionIcon = "code" | "graph" | "music" | "book" | "folder";

export const POST_STATUSES: PostStatus[] = ["draft", "published", "archived"];
export const VISIBILITIES: Visibility[] = ["public", "unlisted", "private"];
export const COMMENT_STATUSES: CommentStatus[] = ["pending", "approved", "hidden", "spam"];
export const COLLECTION_ICONS: CollectionIcon[] = ["code", "graph", "music", "book", "folder"];

/** A post as the public site sees it (content from the published copy). */
export type PublicPost = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  type: PostType;
  lang: Lang;
  publishedAt: string; // ISO
  minutes: number;
  tags: string[];
  collection: { slug: string; name: string } | null;
  cover: { url: string; alt: string; caption: string } | null;
};

export type PublicPostFull = PublicPost & {
  bodyMd: string;
  /** Set when an admin previews a post that is not public. */
  preview?: { status: PostStatus; visibility: Visibility; draft: boolean };
};

export type DiaryEntry = {
  slug: string;
  title: string;
  publishedAt: string;
  collectionSlug: string | null;
  listed: boolean;
  locked: boolean;
};

export type PublicCollection = {
  slug: string;
  name: string;
  description: string;
  icon: CollectionIcon;
  visibility: "public" | "private";
  titlesPublic: boolean;
  count: number;
  updatedAt: string;
};


/** A post as the admin sees it (the working draft plus publishing state). */
export type AdminPost = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  bodyMd: string;
  coverUrl: string | null;
  coverAlt: string;
  coverCaption: string;
  type: PostType;
  lang: Lang;
  status: PostStatus;
  visibility: Visibility;
  metaPublic: boolean;
  collectionId: number | null;
  collectionName: string | null;
  /** The post is private because its collection is. */
  collectionPrivate: boolean;
  tags: string[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Draft differs from the published copy. */
  hasUnpublishedChanges: boolean;
  comments: number;
  likes: number;
};

export type AdminCollection = {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: CollectionIcon;
  visibility: "public" | "private";
  titlesPublic: boolean;
  position: number;
  posts: number;
  updatedAt: string;
};

export type AdminTag = { id: number; slug: string; posts: number };
export type AdminPostType = { id: number; name: string; posts: number };

export type AdminComment = {
  id: number;
  postId: number;
  postSlug: string;
  postTitle: string;
  parentId: number | null;
  authorName: string | null;
  isAuthor: boolean;
  body: string;
  status: CommentStatus;
  visitorId: string;
  createdAt: string;
};

export const SPACINGS = ["compact", "normal", "relaxed"] as const;
export type Spacing = (typeof SPACINGS)[number];
export type SiteSettings = {
  name: string;
  tagline: string;
  description: string;
  domain: string;
  defaultLang: Lang;
  defaultTheme: "dark" | "light";
  postsPerPage: number;
  /** Space between lines and between paragraphs, the same in every post. */
  lineSpacing: Spacing;
  paragraphSpacing: Spacing;
  /** Collection shown as a series card on the Blog page ("" = none). */
  featuredCollection: string;
};
export type ProfileFact = { label: string; value: string; visible?: boolean; kind?: "text" | "link" | "badge" };
export type ProfileSettings = {
  author: string;
  fullName: string;
  handle: string;
  email: string;
  links: ProfileLink[];
  intro: string;
  bio: string;
  facts: ProfileFact[];
  topics: string[];
};
export type CurrentlySettings = { show: boolean; items: { label: string; value: string }[] };
export type CommentSettings = { allow: boolean; anonymous: boolean; review: boolean; likes: boolean };

export type HomeSettings = {
  headline: string;
  intro: string;
  showHeadline: boolean;
  showIntro: boolean;
  showLatestPost: boolean;
  showCv: boolean;
  showTerminal: boolean;
};

export type Settings = {
  site: SiteSettings;
  home: HomeSettings;
  profile: ProfileSettings;
  currently: CurrentlySettings;
  comments: CommentSettings;
};

export type Permission =
  | "write_posts" | "manage_posts" | "publish_posts" | "delete_posts" | "private_posts"
  | "read_diary" | "manage_diary" | "manage_collections" | "moderate_comments" | "manage_settings";
export type TeamRole = { id: string; name: string; permissions: Permission[] };
export type TeamMember = { email: string; role: string };
export type AdminUser = TeamMember & { name: string; picture: string; roleName: string; permissions: Permission[] };

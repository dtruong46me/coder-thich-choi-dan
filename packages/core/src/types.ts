// Shared domain types. Values match the CHECK constraints in db/migrations.

export type Lang = "vi" | "en";
export type PostType = "article" | "tutorial" | "essay" | "note" | "diary";
export type PostStatus = "draft" | "published" | "archived";
export type Visibility = "public" | "unlisted" | "private";
export type CommentStatus = "pending" | "approved" | "hidden" | "spam";
export type CollectionIcon = "code" | "graph" | "music" | "book" | "folder";

export const POST_TYPES: PostType[] = ["article", "tutorial", "essay", "note", "diary"];
export const POST_STATUSES: PostStatus[] = ["draft", "published", "archived"];
export const VISIBILITIES: Visibility[] = ["public", "unlisted", "private"];
export const COMMENT_STATUSES: CommentStatus[] = ["pending", "approved", "hidden", "spam"];
export const COLLECTION_ICONS: CollectionIcon[] = ["code", "graph", "music", "book", "folder"];

/** A post as the public site sees it (content from the live revision). */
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
  likes: number;
  /** Set when an admin previews a post that is not public. */
  preview?: { status: PostStatus; visibility: Visibility; draft: boolean };
};

export type DiaryEntry = { slug: string; title: string; publishedAt: string };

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

export type PublicComment = {
  id: number;
  parentId: number | null;
  authorName: string | null;
  isAuthor: boolean;
  body: string;
  createdAt: string;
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
  tags: string[];
  liveVersion: number | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Draft differs from the live revision. */
  hasUnpublishedChanges: boolean;
  comments: number;
  likes: number;
};

export type Revision = { version: number; title: string; publishedAt: string; live: boolean };

export type AdminCollection = {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: CollectionIcon;
  parentId: number | null;
  visibility: "public" | "private";
  titlesPublic: boolean;
  position: number;
  posts: number;
  depth: number;
  updatedAt: string;
};

export type AdminTag = { id: number; slug: string; posts: number };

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

export type SiteSettings = {
  name: string;
  tagline: string;
  description: string;
  domain: string;
  defaultLang: Lang;
  defaultTheme: "dark" | "light";
  postsPerPage: number;
  /** Collection shown as a series card on the Blog page ("" = none). */
  featuredCollection: string;
};
export type ProfileFact = { label: string; value: string; visible?: boolean; kind?: "text" | "link" | "badge" };
export type ProfileSettings = {
  author: string;
  fullName: string;
  handle: string;
  email: string;
  github: string;
  intro: string;
  bio: string;
  facts: ProfileFact[];
  topics: string[];
};
export type CurrentlySettings = { show: boolean; items: { label: string; value: string }[] };
export type CommentSettings = { allow: boolean; anonymous: boolean; review: boolean; likes: boolean };

export type Settings = {
  site: SiteSettings;
  profile: ProfileSettings;
  currently: CurrentlySettings;
  comments: CommentSettings;
};

export type AdminUser = { email: string; name: string; picture: string };

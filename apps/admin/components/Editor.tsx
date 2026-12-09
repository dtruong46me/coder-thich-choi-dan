"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDateTime, readingMinutes, slugify, TYPE_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import { POST_TYPES, VISIBILITIES, type AdminPost, type Lang, type PostType, type Revision, type Visibility } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";
import { ArticleContent } from "@ctcd/ui/ArticleContent";
import { writeSource, readSource } from "@ctcd/core/post-source";
import { api } from "@/lib/client";
import { StatusBadge } from "./StatusBadge";

type Draft = {
  title: string;
  slug: string;
  bodyMd: string;
  type: PostType;
  lang: Lang;
  visibility: Visibility;
  metaPublic: boolean;
  collectionId: number | null;
  tags: string[];
  coverUrl: string;
  coverAlt: string;
  coverCaption: string;
};

const EMPTY: Draft = {
  title: "",
  slug: "",
  bodyMd: writeSource({ title: "", subtitle: "", date: "", author: "" }, ""),
  type: "article",
  lang: "vi",
  visibility: "public",
  metaPublic: false,
  collectionId: null,
  tags: [],
  coverUrl: "",
  coverAlt: "",
  coverCaption: "",
};

const fromPost = (p: AdminPost): Draft => ({
  title: p.title,
  slug: p.slug,
  bodyMd: writeSource({ title: p.title, subtitle: p.excerpt, date: readSource(p.bodyMd)?.date ?? "",
    author: readSource(p.bodyMd)?.author ?? "" }, readSource(p.bodyMd)?.markdown ?? p.bodyMd),
  type: p.type,
  lang: p.lang,
  visibility: p.visibility,
  metaPublic: p.metaPublic,
  collectionId: p.collectionId,
  tags: p.tags,
  coverUrl: p.coverUrl ?? "",
  coverAlt: p.coverAlt,
  coverCaption: p.coverCaption,
});

const VIS_HELP: Record<Visibility, string> = {
  public: "Listed on the site and in search once published.",
  unlisted: "Not listed anywhere. Anyone with the link can read it.",
  private: "Only you can read it. Diary entries can still show their title and date.",
};

type SaveState = "saved" | "dirty" | "saving" | "error";

// Markdown toolbar: wrap the selection or insert at the start of the line.
const TOOLS: { label: string; icon: IconName; wrap?: [string, string]; line?: string; block?: string }[] = [
  { label: "Heading", icon: "heading", line: "## " },
  { label: "Bold", icon: "bold", wrap: ["**", "**"] },
  { label: "Italic", icon: "italic", wrap: ["*", "*"] },
  { label: "Inline code", icon: "code", wrap: ["`", "`"] },
  { label: "Link", icon: "link", wrap: ["[", "](https://)"] },
  { label: "Quote", icon: "quote", line: "> " },
  { label: "List", icon: "list", line: "- " },
  { label: "Tip box", icon: "bulb", block: "> [!TIP] Title\n> Text of the tip." },
  { label: "Code block", icon: "file", block: "```rust file.rs\n\n```" },
  { label: "Image", icon: "image", block: '![Alt text](/images/your-image.jpg "Caption")' },
];

export function Editor({
  post,
  revisions,
  collections,
  knownTags,
  webUrl,
  author,
}: {
  post: AdminPost | null;
  revisions: Revision[];
  collections: { id: number; name: string }[];
  knownTags: string[];
  webUrl: string;
  author: string;
}) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [draft, setDraft] = useState<Draft>(post ? fromPost(post) : EMPTY);
  const [updatedAt, setUpdatedAt] = useState(post?.updatedAt);
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState("");
  const [slugTouched, setSlugTouched] = useState(!!post?.liveVersion);
  const [mode, setMode] = useState<"write" | "split" | "preview">("write");
  const [tagDraft, setTagDraft] = useState("");
  const [publishing, setPublishing] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const isNew = !post;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value, ...(key === "title" && !slugTouched ? { slug: slugify(String(value)) } : {}) }));
    setState("dirty");
  };

  // ---------------------------------------------------------- saving
  const save = useCallback(async (): Promise<boolean> => {
    if (saving.current) return saving.current;
    setState("saving");
    const work = (async () => {
      try {
        const source = readSource(draft.bodyMd);
        if (!source?.title) throw new Error("Enter a title and check the four metadata fields. Use YYYY-MM-DD for the date.");
        const body = { ...draft, title: source.title, excerpt: source.subtitle, coverUrl: draft.coverUrl || null, slug: draft.slug || undefined,
          bodyMd: source.date || source.author ? writeSource({ ...source, title: "", subtitle: "" }, source.markdown) : source.markdown };
        if (isNew) {
          const created = await api<{ id: number }>("/posts", "POST", body);
          // the rest of the fields are saved by the editor of the new post
          await api(`/posts/${created.id}`, "PATCH", { ...body, slug: undefined });
          router.replace(`/posts/${created.id}`);
          toast("Draft created");
          return true;
        }
        const res = await api<{ updatedAt: string }>(`/posts/${post.id}`, "PATCH", { ...body, updatedAt });
        setUpdatedAt(res.updatedAt);
        setState("saved");
        setError("");
        return true;
      } catch (e) {
        setState("error");
        setError((e as Error).message);
        return false;
      }
    })();
    saving.current = work;
    const saved = await work;
    saving.current = null;
    return saved;
  }, [draft, isNew, post, updatedAt, router, toast]);

  // autosave existing posts 1.5 s after the last change
  useEffect(() => {
    if (isNew || state !== "dirty") return;
    const t = setTimeout(save, 1500);
    return () => clearTimeout(t);
  }, [draft, state, isNew, save]);

  // Ctrl/⌘+S saves; warn before leaving with unsaved changes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "s" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (state === "dirty" || state === "saving") e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, state]);

  // ---------------------------------------------------------- actions
  const publish = async () => {
    if (!readSource(draft.bodyMd)?.title) return toast("Add a title before publishing.", "bad");
    setPublishing(true);
    try {
      if (state !== "saved" || isNew) {
        if (!(await save())) return;
        if (isNew) return; // the new post page opens; publish from there
      }
      const { version } = await api<{ version: number }>(`/posts/${post!.id}/publish`, "POST");
      toast(`Published v${version}. The public site is updated.`);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setPublishing(false);
    }
  };

  const action = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
      toast(label);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const remove = async () => {
    if (!post) return;
    const ok = await confirm({
      title: "Delete this post?",
      body: "The post, its published versions, comments and likes will be deleted. This cannot be undone.",
      confirmLabel: "Delete post",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/posts/${post.id}`, "DELETE");
      setState("saved");
      toast("Post deleted");
      router.push("/posts");
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const restore = async (v: Revision) => {
    if (!post) return;
    const ok = await confirm({
      title: `Restore version ${v.version}?`,
      body: "Its title, excerpt, body and cover replace the current draft. Nothing changes on the site until you publish.",
      confirmLabel: "Restore into draft",
    });
    if (!ok) return;
    try {
      await api(`/posts/${post.id}/revisions/${v.version}/restore`, "POST");
      const { post: fresh } = await api<{ post: AdminPost }>(`/posts/${post.id}`);
      setDraft(fromPost(fresh));
      setUpdatedAt(fresh.updatedAt);
      setState("saved");
      toast(`Version ${v.version} restored into the draft`);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  // ---------------------------------------------------------- markdown toolbar
  const applyTool = (t: (typeof TOOLS)[number]) => {
    const el = textarea.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    if (s < value.indexOf("\n---", 4) + 4) {
      toast("Place the cursor below the metadata to format the article.");
      return;
    }
    let next = value;
    let caret = s;
    if (t.wrap) {
      const sel = value.slice(s, e) || t.label.toLowerCase();
      next = value.slice(0, s) + t.wrap[0] + sel + t.wrap[1] + value.slice(e);
      caret = s + t.wrap[0].length + sel.length;
    } else if (t.line) {
      const lineStart = value.lastIndexOf("\n", s - 1) + 1;
      next = value.slice(0, lineStart) + t.line + value.slice(lineStart);
      caret = s + t.line.length;
    } else if (t.block) {
      const before = value.slice(0, s).replace(/\n*$/, "");
      const insert = `${before ? "\n\n" : ""}${t.block}\n\n`;
      next = before + insert + value.slice(e).replace(/^\n*/, "");
      caret = before.length + insert.length;
    }
    updateSource(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  const addTag = (raw: string) => {
    const t = slugify(raw);
    if (t && !draft.tags.includes(t)) set("tags", [...draft.tags, t]);
    setTagDraft("");
  };

  function updateSource(value: string) {
    const title = readSource(value)?.title;
    setDraft((d) => ({ ...d, bodyMd: value, ...(title !== undefined ? { title, ...(!slugTouched ? { slug: slugify(title) } : {}) } : {}) }));
    setState("dirty");
  }

  const source = readSource(draft.bodyMd);
  const words = (source?.markdown ?? "").split(/\s+/).filter(Boolean).length;
  const live = post?.liveVersion;
  const status = post?.status ?? "draft";

  return (
    <>
      <div className="editor-head">
        <div className="row" style={{ minWidth: 0 }}>
          <Link href="/posts" className="icon-btn icon-btn--ghost" aria-label="Back to posts">
            <Icon name="arrowLeft" />
          </Link>
          <StatusBadge status={status} />
          {live && <span className="cell-mono">live v{live}</span>}
          <SaveIndicator state={state} isNew={isNew} error={error} />
        </div>
        <div className="row-wrap">
          {!isNew && (
            <a href={`${webUrl}/blog/${draft.slug}`} target="_blank" rel="noopener" className="btn btn--sm">
              <Icon name="eye" size={14} /> Open on site
            </a>
          )}
          {isNew ? (
            <button type="button" className="btn btn--sm btn--primary" onClick={save} disabled={state === "saving"}>
              Create draft
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--sm" onClick={save} disabled={state === "saved" || state === "saving"} title="Ctrl/⌘ + S">
                Save
              </button>
              <button type="button" className="btn btn--sm btn--primary" onClick={publish} disabled={publishing}>
                {publishing && <span className="spinner" />}
                <Icon name="send" size={14} />
                {status === "published" ? "Publish changes" : "Publish"}
              </button>
              <Menu
                trigger={(t) => (
                  <button type="button" className="icon-btn icon-btn--ghost" aria-label="More actions" {...t}>
                    <Icon name="more" size={18} />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    {status === "published" && (
                      <button type="button" className="menu-item" onClick={() => (close(), action("Moved to drafts. It is no longer public.", () => api(`/posts/${post!.id}/status`, "POST", { status: "draft" })))}>
                        <Icon name="eye" /> Unpublish
                      </button>
                    )}
                    {status !== "archived" ? (
                      <button type="button" className="menu-item" onClick={() => (close(), action("Archived", () => api(`/posts/${post!.id}/status`, "POST", { status: "archived" })))}>
                        <Icon name="archive" /> Archive
                      </button>
                    ) : (
                      <button type="button" className="menu-item" onClick={() => (close(), action("Back in drafts", () => api(`/posts/${post!.id}/status`, "POST", { status: "draft" })))}>
                        <Icon name="refresh" /> Restore from archive
                      </button>
                    )}
                    <button
                      type="button"
                      className="menu-item"
                      onClick={async () => {
                        close();
                        try {
                          const { id } = await api<{ id: number }>(`/posts/${post!.id}/duplicate`, "POST");
                          toast("Duplicated as a private draft");
                          router.push(`/posts/${id}`);
                        } catch (e) {
                          toast((e as Error).message, "bad");
                        }
                      }}
                    >
                      <Icon name="copy" /> Duplicate
                    </button>
                    <div className="menu-sep" />
                    <button type="button" className="menu-item menu-item--danger" onClick={() => (close(), remove())}>
                      <Icon name="trash" /> Delete post
                    </button>
                  </>
                )}
              </Menu>
            </>
          )}
        </div>
      </div>

      <div className="editor-grid">
        {/* ------------------------------------------------ writing area */}
        <div className="stack" style={{ gap: 14 }}>
          <div><h1>{isNew ? "New post" : "Edit post"}</h1>
            <p className="hint">Fill in the fields between the two --- lines, then write below. Use YYYY-MM-DD for date, or leave date and author blank to use site defaults.</p>
          </div>
          <div className="md-editor">
            <div role="toolbar" aria-label="Formatting" className="md-toolbar">
              {TOOLS.map((t) => (
                <button key={t.label} type="button" aria-label={t.label} title={t.label} onClick={() => applyTool(t)} disabled={mode === "preview" || state === "saving"}>
                  <Icon name={t.icon} size={15} />
                </button>
              ))}
              <div role="radiogroup" aria-label="Editor view" className="segmented">
                {(["write", "split", "preview"] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="md-body" data-mode={mode}>
              {mode !== "preview" && (
                <textarea
                  ref={textarea}
                  className="md-textarea"
                  aria-label="Post source (Markdown and metadata)"
                  placeholder={"Write in Markdown.\n\n## A heading\n\nA paragraph with **bold**, *italic* and `code`."}
                  value={draft.bodyMd}
                  onChange={(e) => updateSource(e.target.value)}
                  readOnly={state === "saving"}
                  spellCheck={false}
                />
              )}
              {mode !== "write" && (
                <div className="md-preview" aria-label="Preview">
                  {source ? <ArticleContent title={source.title || "Untitled"} subtitle={source.subtitle}
                    date={source.date || post?.publishedAt || ""} author={source.author || author} markdown={source.markdown} assetOrigin={webUrl}
                    collection={collections.find((c) => c.id === draft.collectionId)?.name.replace(/^(— )+/, "")}
                    cover={draft.coverUrl ? { url: draft.coverUrl.startsWith("/") ? webUrl + draft.coverUrl : draft.coverUrl, alt: draft.coverAlt, caption: draft.coverCaption } : null} />
                    : <p role="status">Check the metadata fields and their format.</p>}
                </div>
              )}
            </div>
            <div className="md-foot">
              <span>
                {words} words · {readingMinutes(source?.markdown ?? "")} min read
              </span>
              <span>Markdown · Ctrl/⌘ + S to save</span>
            </div>
          </div>
        </div>

        {/* ------------------------------------------------ side panels */}
        <div className="editor-side" inert={state === "saving"}>
          <section className="card panel">
            <h2>Visibility</h2>
            <div role="radiogroup" aria-label="Visibility" className="segmented">
              {VISIBILITIES.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={draft.visibility === v} onClick={() => set("visibility", v)}>
                  {VISIBILITY_LABEL[v]}
                </button>
              ))}
            </div>
            <p className="hint">{VIS_HELP[draft.visibility]}</p>
            {draft.visibility === "private" && (
              <label className="check">
                <input type="checkbox" checked={draft.metaPublic} onChange={(e) => set("metaPublic", e.target.checked)} />
                <span>
                  Show title and date publicly
                  <small>Used by diary entries.</small>
                </span>
              </label>
            )}
            {draft.visibility === "unlisted" && !isNew && (
              <div className="row">
                <input className="input input--mono" readOnly value={`${webUrl}/blog/${draft.slug}`} aria-label="Share link" onFocus={(e) => e.target.select()} />
                <button
                  type="button"
                  className="icon-btn icon-btn--ghost"
                  aria-label="Copy share link"
                  onClick={() => navigator.clipboard.writeText(`${webUrl}/blog/${draft.slug}`).then(() => toast("Link copied"))}
                >
                  <Icon name="copy" />
                </button>
              </div>
            )}
          </section>

          <section className="card panel">
            <h2>Details</h2>
            <div className="field">
              <label htmlFor="slug" className="label">
                Slug<span className="req">*</span>
              </label>
              <input
                id="slug"
                className="input input--mono"
                value={draft.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", slugify(e.target.value));
                }}
              />
              <span className="hint" style={{ wordBreak: "break-all" }}>
                {webUrl.replace(/^https?:\/\//, "")}/blog/{draft.slug || "…"}
                {live && " · changing it breaks old links"}
              </span>
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div className="field">
                <label htmlFor="type" className="label">
                  Type
                </label>
                <select id="type" className="input" value={draft.type} onChange={(e) => set("type", e.target.value as PostType)}>
                  {POST_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="lang" className="label">
                  Language
                </label>
                <select id="lang" className="input" value={draft.lang} onChange={(e) => set("lang", e.target.value as Lang)}>
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="coll" className="label">
                Collection
              </label>
              <select id="coll" className="input" value={draft.collectionId ?? ""} onChange={(e) => set("collectionId", e.target.value ? Number(e.target.value) : null)}>
                <option value="">No collection</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tag-input" className="label">
                Tags
              </label>
              <div className="tag-input">
                {draft.tags.map((t) => (
                  <span key={t} className="tag-chip">
                    <span className="tag__hash">#</span>
                    {t}
                    <button type="button" aria-label={`Remove tag ${t}`} onClick={() => set("tags", draft.tags.filter((x) => x !== t))}>
                      <Icon name="x" size={11} stroke={2.6} />
                    </button>
                  </span>
                ))}
                <input
                  id="tag-input"
                  list="known-tags"
                  placeholder={draft.tags.length ? "Add…" : "Add a tag"}
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagDraft);
                    } else if (e.key === "Backspace" && !tagDraft && draft.tags.length) {
                      set("tags", draft.tags.slice(0, -1));
                    }
                  }}
                  onBlur={() => tagDraft && addTag(tagDraft)}
                />
                <datalist id="known-tags">
                  {knownTags.filter((t) => !draft.tags.includes(t)).map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
              <span className="hint">Enter or comma to add. New tags are created automatically.</span>
            </div>
          </section>

          <section className="card panel">
            <h2>Cover image</h2>
            {draft.coverUrl && <img src={draft.coverUrl.startsWith("/") ? webUrl + draft.coverUrl : draft.coverUrl} alt="" className="cover-preview" />}
            <div className="field">
              <label htmlFor="cover" className="label">
                Image URL <small>https://… or /images/…</small>
              </label>
              <input id="cover" className="input input--mono" value={draft.coverUrl} placeholder="/images/cover.jpg" onChange={(e) => set("coverUrl", e.target.value)} />
            </div>
            {draft.coverUrl && (
              <>
                <div className="field">
                  <label htmlFor="cover-alt" className="label">
                    Alt text <small>describes the image for screen readers</small>
                  </label>
                  <input id="cover-alt" className="input" value={draft.coverAlt} onChange={(e) => set("coverAlt", e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="cover-cap" className="label">
                    Caption
                  </label>
                  <input id="cover-cap" className="input" value={draft.coverCaption} onChange={(e) => set("coverCaption", e.target.value)} />
                </div>
              </>
            )}
          </section>

          {!isNew && (
            <section className="card panel">
              <div className="panel__head">
                <h2>Published versions</h2>
                <span className="cell-mono">{revisions.length}</span>
              </div>
              {revisions.length === 0 ? (
                <p className="hint">Not published yet. Each publish keeps a version you can restore.</p>
              ) : (
                <ul className="list versions">
                  {revisions.map((v) => (
                    <li key={v.version}>
                      <span className="mono" style={{ fontWeight: 600, width: 28 }}>
                        v{v.version}
                      </span>
                      <span className="grow muted">{formatDateTime(v.publishedAt)}</span>
                      {v.live ? (
                        <span className="badge badge--ok">Live</span>
                      ) : (
                        <button type="button" className="btn btn--xs" onClick={() => restore(v)}>
                          Restore
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function SaveIndicator({ state, isNew, error }: { state: SaveState; isNew: boolean; error: string }) {
  if (isNew && state === "saved") return <span className="save-state">Not saved yet</span>;
  if (state === "saving")
    return (
      <span className="save-state">
        <span className="spinner" style={{ width: 12, height: 12 }} /> Saving…
      </span>
    );
  if (state === "dirty") return <span className="save-state save-state--dirty">Unsaved changes</span>;
  if (state === "error")
    return (
      <span className="save-state save-state--error" title={error}>
        <Icon name="alert" size={14} /> {error.length > 60 ? "Not saved, see message" : error}
      </span>
    );
  return (
    <span className="save-state">
      <Icon name="check" size={14} /> Draft saved
    </span>
  );
}

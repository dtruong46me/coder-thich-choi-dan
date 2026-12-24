"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { readingMinutes, slugify, TYPE_LABEL, VISIBILITY_LABEL } from "@ctcd/core/format";
import { POST_TYPES, VISIBILITIES, type AdminPost, type Lang, type PostType, type Visibility } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";
import { writeSource, readSource } from "@ctcd/core/post-source";
import { api } from "@/admin/lib/client";
import { markStale, refreshBeforeLeaving } from "@/admin/lib/freshness";
import { imageMarkdown, readImage, type ImageFields } from "@ctcd/core/image-markdown";
import { AdminLink } from "./AdminLink";
import { ImageDialog, type ImageRequest } from "./ImageDialog";
import { Field } from "./blocks/Field";
import { StatusBadge } from "./StatusBadge";

const ArticleContent = dynamic(() => import("@ctcd/ui/ArticleContent").then((m) => m.ArticleContent), { ssr: false });
const BlockEditor = dynamic(() => import("./blocks/BlockEditor"), { ssr: false, loading: () => <div className="bk-page"><span className="spinner" /></div> });

type Mode = "visual" | "write" | "split" | "preview";
const MODES: [Mode, string][] = [["visual", "Editor"], ["write", "Markdown"], ["split", "Split"], ["preview", "Preview"]];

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
  bodyMd: "",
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
    author: readSource(p.bodyMd)?.author ?? "" }, readSource(p.bodyMd)?.markdown ?? p.bodyMd, true),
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

const VIS_ICON: Record<Visibility, IconName> = { public: "globe", unlisted: "link", private: "lock" };

function VisibilityMenu({ value, disabled, onChange }: {
  value: Visibility;
  disabled: boolean;
  onChange: (value: Visibility) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="post-audience">
      <Menu trigger={props => (
        <button type="button" className="btn btn--sm" ref={trigger} {...props}
          title={VISIBILITY_LABEL[value]} aria-label={`Post visibility: ${VISIBILITY_LABEL[value]}`} disabled={disabled}
          onKeyDown={e => {
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              props.onClick();
            }
          }}>
          <Icon name={VIS_ICON[value]} size={15} />
          <span>{VISIBILITY_LABEL[value]}</span>
          <Icon name="chevronDown" size={14} />
        </button>
      )}>
        {close => VISIBILITIES.map((v, index) => (
          <button key={v} type="button" className="menu-item" role="menuitemradio"
            aria-checked={value === v} autoFocus={value === v} tabIndex={-1}
            onKeyDown={e => {
              if (e.key === "Tab") { close(); return; }
              if (e.key === "Escape") { close(); trigger.current?.focus(); return; }
              const n = VISIBILITIES.length;
              const next = ({ ArrowDown: (index + 1) % n, ArrowUp: (index + n - 1) % n,
                Home: 0, End: n - 1 } as Record<string, number>)[e.key];
              if (next === undefined) return;
              e.preventDefault();
              e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
            }}
            onClick={() => {
              close();
              trigger.current?.focus();
              if (v !== value && !disabled) onChange(v);
            }}>
            <Icon name={VIS_ICON[v]} size={16} />
            <span className="grow">{VISIBILITY_LABEL[v]}</span>
            {value === v && <Icon name="check" size={16} />}
          </button>
        ))}
      </Menu>
    </div>
  );
}

/** Wide enough for the settings panel to sit beside the text. Below this it slides over the page. Same width in admin.css. */
const DOCKED = "(min-width: 900px)";
const PANEL_KEY = "admin.editor.panel";

/** Whether the settings panel is open. `undefined` until the page knows its width: the CSS decides until then. */
function usePanel() {
  const [open, setOpen] = useState<boolean>();
  useLayoutEffect(() => {
    const docked = matchMedia(DOCKED);
    const sync = () => {
      let hidden = false;
      try { hidden = localStorage.getItem(PANEL_KEY) === "hidden"; } catch { /* Storage may be disabled. */ }
      setOpen(docked.matches && !hidden);
    };
    sync();
    docked.addEventListener("change", sync);
    return () => docked.removeEventListener("change", sync);
  }, []);
  const change = useCallback((next: boolean) => {
    setOpen(next);
    if (!matchMedia(DOCKED).matches) return; // over the page: opened for one task, not a preference
    try { localStorage.setItem(PANEL_KEY, next ? "shown" : "hidden"); } catch { /* Keep it in memory. */ }
  }, []);
  return [open, change] as const;
}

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
];

export function Editor({
  post,
  collections,
  knownTags,
  webUrl,
  author,
  canPublish,
  canDelete,
  canDuplicate,
  canEditBlog,
  canEditDiary,
  defaultDate,
}: {
  post: AdminPost | null;
  collections: { id: number; name: string }[];
  knownTags: string[];
  webUrl: string;
  author: string;
  canPublish: boolean;
  canDelete: boolean;
  canDuplicate: boolean;
  canEditBlog: boolean;
  canEditDiary: boolean;
  defaultDate: string;
}) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [draft, setDraft] = useState<Draft>(() => post ? fromPost(post) : {
    ...EMPTY,
    type: canEditBlog ? "article" : "diary",
    visibility: canEditBlog ? "public" : "private",
    bodyMd: writeSource({ title: "", subtitle: "", date: defaultDate, author: "Dinh Truong" }, "", true),
  });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState("");
  const [slugTouched, setSlugTouched] = useState(!!post && (!!post.publishedAt || post.slug !== slugify(post.title)));
  const [mode, setMode] = useState<Mode>("visual");
  const [tagDraft, setTagDraft] = useState("");
  const [publishing, setPublishing] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const record = useRef({ id: post?.id, updatedAt: post?.updatedAt });
  const [postId, setPostId] = useState(post?.id);
  const [status, setStatus] = useState<AdminPost["status"]>(post?.status ?? "draft");
  const isNew = !postId;
  const revision = useRef(0);
  const [image, setImage] = useState<ImageRequest | null>(null);
  const [panel, setPanel] = usePanel();
  const panelToggle = useRef<HTMLButtonElement>(null);
  const closePanel = () => { setPanel(false); panelToggle.current?.focus(); };
  const imageOpen = image !== null;

  function changed() {
    revision.current++;
    setState("dirty");
    setError("");
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft(d => ({ ...d, [key]: value }));
    changed();
  };

  // Keep typing during a save. Only the exact revision sent can become clean.
  const save = useCallback(async (publish = false): Promise<boolean> => {
    const version = revision.current;
    while (saving.current) {
      if (!(await saving.current)) return false;
      if (revision.current !== version) return false;
    }
    const source = readSource(draft.bodyMd);
    if (!source) {
      setState("error");
      setError("Check the four metadata fields and use YYYY-MM-DD for the date.");
      return false;
    }
    setState("saving");
    const work = (async () => {
      try {
        const { id, updatedAt } = record.current;
        const body = { ...draft, title: source.title, excerpt: source.subtitle, publish, updatedAt,
          coverUrl: draft.coverUrl || null, slug: draft.slug || undefined,
          bodyMd: source.date || source.author ? writeSource({ ...source, title: "", subtitle: "" }, source.markdown) : source.markdown };
        const res = await api<{ id?: number; updatedAt: string; title: string; slug: string }>(
          id ? `/posts/${id}` : "/posts", id ? "PATCH" : "POST", body);
        record.current = { id: id ?? res.id, updatedAt: res.updatedAt };
        markStale();
        if (!id && res.id) {
          setPostId(res.id);
          // Preserve focus, selection and edits made during the first save.
          if (location.pathname === "/admin/posts/new")
            window.history.replaceState(null, "", `/admin/posts/${res.id}`);
        }
        if (publish) {
          setStatus("published");
          setSlugTouched(true);
          toast("Posted · " + VISIBILITY_LABEL[draft.visibility]);
        }
        if (version === revision.current) {
          if (!source.title) {
            const bodyMd = draft.bodyMd.replace(/^title:[ \t]*$/m, `title: ${res.title}`);
            const el = textarea.current;
            const end = draft.bodyMd.search(/^title:[ \t]*$/m);
            const delta = bodyMd.length - draft.bodyMd.length;
            const shift = (pos: number) => pos > end + 6 ? pos + delta : pos;
            const selection = el && [shift(el.selectionStart), shift(el.selectionEnd)];
            setDraft(d => ({ ...d, bodyMd, title: res.title, slug: res.slug }));
            if (el && selection) requestAnimationFrame(() => {
              if (el.value === bodyMd && document.activeElement === el)
                el.setSelectionRange(selection[0], selection[1]);
            });
          } else if (!draft.slug) setDraft(d => ({ ...d, slug: res.slug }));
          setState("saved");
          setError("");
        } else setState("dirty");
        return true;
      } catch (e) {
        setState("error");
        setError((e as Error).message);
        return false;
      }
    })();
    saving.current = work;
    try { return await work; } finally { saving.current = null; }
  }, [draft, toast]);

  useEffect(() => {
    if (state !== "dirty" || publishing) return;
    const timer = setTimeout(() => void save(), 1500);
    const flush = () => { if (document.hidden) void save(); };
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [draft, state, save, publishing]);

  // Only refresh a clean editor when returning from another device.
  useEffect(() => {
    if (!postId || state !== "saved" || imageOpen || publishing) return;
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      const version = revision.current;
      try {
        const { post: fresh } = await api<{ post: AdminPost }>(`/posts/${postId}`);
        if (!active || saving.current || revision.current !== version ||
            (fresh.updatedAt === record.current.updatedAt && fresh.status === status)) return;
        record.current.updatedAt = fresh.updatedAt;
        setDraft(fromPost(fresh));
        setStatus(fresh.status);
        setSlugTouched(!!fresh.publishedAt || fresh.slug !== slugify(fresh.title));
        toast("Latest changes loaded");
      } catch (e) { if (active) toast((e as Error).message, "bad"); }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [postId, state, status, imageOpen, publishing, toast]);

  // Ctrl/⌘+S saves; warn before leaving with unsaved changes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "s" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (!publishing && !imageOpen) void save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (state !== "saved" || imageOpen) e.preventDefault();
    };
    const onNavigate = (event: MouseEvent) => {
      if (state === "saved" && !imageOpen && !publishing) return;
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target || link.origin !== location.origin || link.hash) return;
      event.preventDefault();
      if (imageOpen || publishing) return;
      const version = revision.current;
      void save().then(ok => {
        if (!ok || version !== revision.current) return;
        refreshBeforeLeaving(router);
        router.push(link.pathname + link.search);
      });
    };
    document.addEventListener("click", onNavigate, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("click", onNavigate, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, state, imageOpen, publishing, router]);

  // ---------------------------------------------------------- actions
  const publish = async () => {
    if (publishing || imageOpen) return;
    setPublishing(true);
    try { await save(true); } finally { setPublishing(false); }
  };

  const chooseImage = (target: "body" | "cover", file?: File, link?: string) => {
    if (imageOpen || publishing) return;
    if (target === "cover") {
      setImage({ target, start: 0, end: 0, existing: draft.coverUrl
        ? { url: draft.coverUrl, alt: draft.coverAlt, caption: draft.coverCaption } : undefined });
      return;
    }
    const el = textarea.current;
    if (!el) return;
    const value = el.value;
    let start = el.selectionStart;
    let end = el.selectionEnd;
    const boundary = value.indexOf("\n---", 4);
    if (boundary < 0) return toast("Check the closing --- above your article.", "bad");
    if (start < boundary + 4) start = end = value.length;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = value.indexOf("\n", start);
    const line = value.slice(lineStart, lineEnd < 0 ? value.length : lineEnd);
    const existing = !file && !link && end <= lineStart + line.length ? readImage(line) : null;
    if (existing) {
      setImage({ target, start: lineStart, end: lineStart + line.length, existing });
    } else {
      const selected = value.slice(start, end).trim();
      const selectedUrl = /^https:\/\/\S+$/i.test(selected) ? selected : undefined;
      setImage({ target, file, link: link ?? selectedUrl, start, end: selectedUrl ? end : start });
    }
  };

  function insertImage(fields: ImageFields) {
    if (!image) return;
    setImage(null);
    if (image.apply) return image.apply(fields);
    if (image.target === "cover") {
      setDraft(d => ({ ...d, coverUrl: fields.url, coverAlt: fields.alt, coverCaption: fields.caption }));
      changed();
      return;
    }
    const before = draft.bodyMd.slice(0, image.start);
    const after = draft.bodyMd.slice(image.end);
    const block = imageMarkdown({ ...image.existing, ...fields }); // keeps size and alignment
    const prefix = image.existing ? before : before.replace(/\n*$/, "") + "\n\n";
    const suffix = image.existing ? after : "\n\n" + after.replace(/^\n*/, "");
    updateSource(prefix + block + suffix);
    const caret = prefix.length + block.length + (image.existing ? 0 : 2);
    requestAnimationFrame(() => {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(caret, caret);
    });
  }

  const action = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
      toast(label);
      window.location.reload();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const remove = async () => {
    if (!postId) return;
    const ok = await confirm({
      title: "Delete this post?",
      body: "The post, its comments and likes will be deleted. This cannot be undone.",
      confirmLabel: "Delete post",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/posts/${postId}`, "DELETE");
      setState("saved");
      toast("Post deleted");
      markStale();
      refreshBeforeLeaving(router);
      router.push("/admin/posts");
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
    setDraft((d) => ({ ...d, bodyMd: value, ...(title !== undefined ? { title, ...(!slugTouched && title !== d.title ? { slug: slugify(title) } : {}) } : {}) }));
    changed();
  }

  const source = readSource(draft.bodyMd);
  const setField = (field: "title" | "subtitle" | "date" | "author", value: string) => {
    if (source) updateSource(writeSource({ ...source, [field]: value }, source.markdown, true));
  };
  const modeTabs = (
    <div role="radiogroup" aria-label="Editor view" className="segmented">
      {MODES.map(([m, label]) => (
        <button key={m} type="button" role="radio" disabled={imageOpen} aria-checked={mode === m} onClick={() => setMode(m)}>{label}</button>
      ))}
    </div>
  );
  const words = (source?.markdown ?? "").split(/\s+/).filter(Boolean).length;
  const canChangePrivacy = status !== "published" || canPublish;

  return (
    <>
      <div className="editor-head">
        <div className="row" style={{ minWidth: 0 }}>
          <AdminLink href="/admin/posts" className="icon-btn icon-btn--ghost" aria-label="Back to posts">
            <Icon name="arrowLeft" />
          </AdminLink>
          <h1 className="mobile-editor-title sr-only">{isNew ? "New post" : "Edit post"}</h1>
          <StatusBadge status={status} />
          <div className="editor-save" aria-live="polite"><SaveIndicator state={state} isNew={isNew} error={error} /></div>
        </div>
        <div className="row-wrap post-actions">
          {!isNew && (
            <a href={`${webUrl}/blog/${draft.slug}`} target="_blank" rel="noopener" className="btn btn--sm open-post" aria-label="Open on site">
              <Icon name="eye" size={14} /> <span>Open on site</span>
            </a>
          )}
          <VisibilityMenu value={draft.visibility} disabled={!canChangePrivacy || publishing}
            onChange={v => set("visibility", v)} />
          <div className="post-buttons">
            <button type="button" className="btn btn--sm btn--primary" disabled={publishing || imageOpen}
              onClick={() => canPublish ? publish() : save()}>
              {publishing ? <span className="spinner" /> : <Icon name={canPublish ? "send" : "check"} size={15} />}
              {!canPublish ? "Save draft" : status === "published" ? <span><span className="publish-full">Publish changes</span><span className="publish-short">Update</span></span> : "Post"}
            </button>
            {canPublish && <Menu trigger={t => (
              <button type="button" className="btn btn--sm btn--primary" aria-label="Post options" disabled={publishing || imageOpen} {...t}>
                <Icon name="chevronDown" size={16} />
              </button>
            )}>
              {close => <button type="button" className="menu-item" onClick={() => { close(); void save(); }}>
                <Icon name="file" /> Save draft
              </button>}
            </Menu>}
          </div>
          {!isNew && (canPublish || canDelete || canDuplicate) && (
                <Menu
                  trigger={(t) => (
                    <button type="button" disabled={state !== "saved" || imageOpen} className="icon-btn icon-btn--ghost" aria-label="More actions" {...t}>
                      <Icon name="more" size={18} />
                    </button>
                  )}
                >
                  {(close) => (
                    <>
                      {canPublish && (
                        <>
                          {status === "published" && (
                            <button type="button" className="menu-item" onClick={() => (close(), action("Moved to drafts. It is no longer public.", () => api(`/posts/${postId}/status`, "POST", { status: "draft" })))}>
                              <Icon name="eye" /> Unpublish
                            </button>
                          )}
                          {status !== "archived" ? (
                            <button type="button" className="menu-item" onClick={() => (close(), action("Archived", () => api(`/posts/${postId}/status`, "POST", { status: "archived" })))}>
                              <Icon name="archive" /> Archive
                            </button>
                          ) : (
                            <button type="button" className="menu-item" onClick={() => (close(), action("Back in drafts", () => api(`/posts/${postId}/status`, "POST", { status: "draft" })))}>
                              <Icon name="refresh" /> Restore from archive
                            </button>
                          )}
                        </>
                      )}
                      {canDuplicate && (
                        <button
                          type="button"
                          className="menu-item"
                          onClick={async () => {
                            close();
                            try {
                              const { id } = await api<{ id: number }>(`/posts/${postId}/duplicate`, "POST");
                              toast("Duplicated as a private draft");
                              markStale();
                              router.push(`/admin/posts/${id}`);
                            } catch (e) {
                              toast((e as Error).message, "bad");
                            }
                          }}
                        >
                          <Icon name="copy" /> Duplicate
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" className="menu-item menu-item--danger" onClick={() => (close(), remove())}>
                          <Icon name="trash" /> Delete post
                        </button>
                      )}
                    </>
                  )}
                </Menu>
          )}
          <button ref={panelToggle} type="button" className="icon-btn icon-btn--ghost panel-toggle" aria-label="Post settings" title="Post settings"
            aria-expanded={panel ?? true} aria-controls="post-settings" onClick={() => setPanel(!panel)}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="M15 4v16" />
            </svg>
          </button>
        </div>
      </div>
      {error && <p className="notice notice--bad" role="alert">{error}</p>}
      {image && <ImageDialog request={image} onClose={() => setImage(null)} onInsert={insertImage} />}
      <div className="editor-grid" data-panel={panel === undefined ? undefined : panel ? "open" : "closed"}>
        {/* ------------------------------------------------ writing area */}
        <div className="stack" style={{ gap: 14 }}>
          <div className="editor-intro"><h1>{isNew ? "New post" : "Edit post"}</h1>
            <p className="hint">{mode === "visual" ? "Type / for blocks, or select text to format it. Leave date and author blank to use site defaults." : "Fill in the fields between the two --- lines, then write below. Use YYYY-MM-DD for date, or leave date and author blank to use site defaults."}</p>
          </div>
          <div className="md-editor" data-visual={mode === "visual" || undefined}>
            {mode === "visual" ? (source ? (
              <BlockEditor value={source.markdown} disabled={publishing || imageOpen} tabs={modeTabs}
                onChange={(markdown) => {
                  // Title fields may have changed since this render: always start from the latest draft.
                  const latest = readSource(draftRef.current.bodyMd);
                  if (latest) updateSource(writeSource(latest, markdown, true));
                }}
                onImage={(request, apply) => { if (!imageOpen && !publishing) setImage({ target: "body", start: 0, end: 0, ...request, apply }); }}
                header={
                  <div className="bk-header">
                    <Field multiline className="title-input" value={source.title} placeholder="Title" aria-label="Title" onValue={(v) => setField("title", v)} />
                    <Field multiline className="bk-subtitle" value={source.subtitle} placeholder="Subtitle or short summary" aria-label="Subtitle" onValue={(v) => setField("subtitle", v)} />
                    <div className="bk-meta">
                      <label>Date <input type="date" value={source.date} onChange={(e) => setField("date", e.target.value)} /></label>
                      <label>Author <Field value={source.author} maxLength={120} placeholder={author} onValue={(v) => setField("author", v)} /></label>
                    </div>
                  </div>
                } />
            ) : (
              <>
                <div className="md-toolbar">{modeTabs}</div>
                <p className="bk-page" role="status">The metadata between the two --- lines is not valid. Open Markdown to fix it.</p>
              </>
            )) : <>
            <div role="toolbar" aria-label="Formatting" className="md-toolbar">
              <div className="format-tools">
                {TOOLS.map((t) => (
                  <button key={t.label} type="button" aria-label={t.label} title={t.label} onClick={() => applyTool(t)} disabled={mode === "preview" || imageOpen || publishing}>
                    <Icon name={t.icon} size={15} />
                  </button>
                ))}
              </div>
              <button type="button" title="Insert or edit image" aria-label="Image" aria-haspopup="dialog" onClick={() => chooseImage("body")}
                disabled={mode === "preview" || imageOpen || publishing}><Icon name="image" size={16} /></button>
              {modeTabs}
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
                  onPaste={e => {
                    const file = e.clipboardData.files[0];
                    const text = e.clipboardData.getData("text/plain").trim();
                    if (file?.type.startsWith("image/")) {
                      e.preventDefault();
                      chooseImage("body", file);
                    } else if (/^https:\/\/\S+\.(?:png|jpe?g|webp|gif|avif)(?:[?#]\S*)?$/i.test(text)
                      && e.currentTarget.selectionStart >= draft.bodyMd.indexOf("\n---", 4) + 4) {
                      e.preventDefault();
                      chooseImage("body", undefined, text);
                    }
                  }}
                  onDragOver={e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
                  onDrop={e => {
                    const file = e.dataTransfer.files[0];
                    if (file) { e.preventDefault(); chooseImage("body", file); }
                  }}
                  readOnly={publishing || imageOpen}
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
            </>}
            <div className="md-foot">
              <span>
                {words} words · {readingMinutes(source?.markdown ?? "")} min read
              </span>
              <span>{mode === "visual" ? "Type / for blocks" : "Markdown"} · Ctrl/⌘ + S to save</span>
            </div>
          </div>
        </div>

        {/* ------------------------------------------------ side panels */}
        <div className="editor-scrim" onClick={closePanel} aria-hidden="true" />
        <aside id="post-settings" className="editor-side" aria-label="Post settings" inert={publishing || imageOpen}
          onKeyDown={(e) => { if (e.key === "Escape" && !matchMedia(DOCKED).matches) closePanel(); }}>
          <div className="editor-side__head">
            <b>Post settings</b>
            <button type="button" className="icon-btn icon-btn--ghost" aria-label="Close post settings" onClick={closePanel}><Icon name="x" size={16} /></button>
          </div>
          <section>
            <h2>Visibility</h2>
            <div role="radiogroup" aria-label="Visibility" className="segmented">
              {VISIBILITIES.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={draft.visibility === v} disabled={!canChangePrivacy} onClick={() => set("visibility", v)}>
                  {VISIBILITY_LABEL[v]}
                </button>
              ))}
            </div>
            <p className="hint">{canChangePrivacy ? VIS_HELP[draft.visibility] + (status === "published" ? " Changes apply on save." : "") : "Publishing permission is required to change who can see this post."}</p>
            {draft.visibility === "private" && (
              <label className="check">
                <input type="checkbox" checked={draft.metaPublic} disabled={!canChangePrivacy} onChange={(e) => set("metaPublic", e.target.checked)} />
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

          <section>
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
              <span className="hint" style={{ overflowWrap: "anywhere" }}>
                {webUrl.replace(/^https?:\/\//, "")}/blog/{draft.slug || "…"}
                {post?.publishedAt && " · changing it breaks old links"}
              </span>
            </div>
              <div className="field field--row">
                <label htmlFor="type" className="label">
                  Type
                </label>
                <select id="type" className="input" value={draft.type} disabled={!canChangePrivacy} onChange={(e) => set("type", e.target.value as PostType)}>
                  {POST_TYPES.filter((t) => t === "diary" ? canEditDiary : canEditBlog).map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field field--row">
                <label htmlFor="lang" className="label">
                  Language
                </label>
                <select id="lang" className="input" value={draft.lang} onChange={(e) => set("lang", e.target.value as Lang)}>
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>
            <div className="field field--row">
              <label htmlFor="coll" className="label">
                Collection
              </label>
              <select id="coll" className="input" value={draft.collectionId ?? ""} disabled={!canChangePrivacy} onChange={(e) => set("collectionId", e.target.value ? Number(e.target.value) : null)}>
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

          <section>
            <h2>Cover image</h2>
            <button type="button" className="btn btn--sm" onClick={() => chooseImage("cover")}>
              <Icon name="image" size={15} /> {draft.coverUrl ? "Edit cover" : "Add cover"}
            </button>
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
        </aside>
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
  if (state === "dirty") return <span className="save-state save-state--dirty"><span>Unsaved<span className="save-detail"> changes</span></span></span>;
  if (state === "error")
    return (
      <span className="save-state save-state--error" title={error}>
        <Icon name="alert" size={14} /> {error.length > 60 ? "Not saved, see message" : error}
      </span>
    );
  return (
    <span className="save-state">
      <Icon name="check" size={14} /> Saved
    </span>
  );
}

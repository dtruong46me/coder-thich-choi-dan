// Keeps prefetched admin pages honest. Next.js holds a prefetched page for up to five
// minutes, so two things must drop that copy early: a save in the editor, and age.
import type { useRouter } from "next/navigation";

type Router = ReturnType<typeof useRouter>;

/** Read-only lists, safe to show from a prefetch and then update in place. Pages that copy
 *  server data into a form (editor, settings) are left out: they must open on current data. */
const PREFETCHED = new Set(["/admin", "/admin/posts", "/admin/collections", "/admin/comments"]);
const MAX_AGE = 30_000;

let refreshedAt = Date.now();
let stale = false;

export const isPrefetched = (path: string) => PREFETCHED.has(path);

/** Call after a write that does not refresh the router itself. */
export const markStale = () => {
  stale = true;
};

function refresh(router: Router) {
  stale = false;
  refreshedAt = Date.now();
  router.refresh(); // also drops every prefetched page
}

/** Before leaving a page: the next one must not come from a copy made before the write. */
export function refreshBeforeLeaving(router: Router) {
  if (stale) refresh(router);
}

/** After arriving on a prefetched page: update it in the background if its copy may be old. */
export function refreshOnArrival(router: Router, path: string) {
  if (isPrefetched(path) && (stale || Date.now() - refreshedAt > MAX_AGE)) refresh(router);
}

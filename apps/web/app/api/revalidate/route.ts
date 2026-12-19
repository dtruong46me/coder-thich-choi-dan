// POST /api/revalidate   Authorization: Bearer <REVALIDATE_SECRET>   { tags: string[] }
// Called by the admin app after every change so the public cache refreshes at once.
import { revalidateTag } from "next/cache";
import { env } from "@ctcd/core/env";
import { handle, readJson } from "@ctcd/core/http";
import { HttpError } from "@ctcd/core/validate";

export function POST(request: Request) {
  return handle(async () => {
    const secret = env.revalidateSecret;
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      throw new HttpError(401, "Invalid revalidate secret.");
    }
    const { tags } = await readJson(request);
    if (!Array.isArray(tags) || tags.some((t) => typeof t !== "string")) throw new HttpError(400, "Send { tags: string[] }.");
    for (const tag of tags as string[]) revalidateTag(tag, { expire: 0 });
    return { revalidated: tags };
  });
}

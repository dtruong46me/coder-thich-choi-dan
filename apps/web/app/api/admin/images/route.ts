import { put } from "@vercel/blob";
import sharp from "sharp";
import { HttpError } from "@ctcd/core/validate";
import { adminRoute } from "@/admin/lib/route";

export const runtime = "nodejs";

export function POST(request: Request) {
  return adminRoute(request, "posts", async () => {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      throw new HttpError(503, "Connect a public Vercel Blob store to enable image uploads.");
    }
    const limit = 4_000_000;
    if (Number(request.headers.get("content-length")) > limit) throw new HttpError(413, "Image exceeds 4 MB.");
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > limit) throw new HttpError(413, "Image exceeds 4 MB.");
    let image: Buffer;
    try {
      const source = sharp(bytes, { limitInputPixels: 24_000_000 });
      const { format } = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(format)) throw new Error();
      image = await source.rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 }).toBuffer();
    } catch {
      throw new HttpError(415, "Choose a valid JPEG, PNG or WebP image up to 24 megapixels.");
    }
    const blob = await put(`posts/${crypto.randomUUID()}.webp`, image, {
      access: "public", contentType: "image/webp",
    });
    return { url: blob.url };
  });
}

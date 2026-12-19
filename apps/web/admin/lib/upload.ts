// Resize camera originals before sending them through the Vercel function.
export async function uploadImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 25_000_000)
    throw new Error("Choose a JPEG, PNG or WebP file up to 25 MB.");
  let body: Blob = file;
  const bitmap = await createImageBitmap(file);
  try {
    if (file.size > 4_000_000 || Math.max(bitmap.width, bitmap.height) > 1920) {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      body = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not resize image.")),
          file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.9));
    }
  } finally {
    bitmap.close();
  }
  if (body.size > 4_000_000) throw new Error("Image still exceeds 4 MB. Try a smaller photo.");
  const response = await fetch("/api/admin/images", { method: "POST", body });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.url) throw new Error(result?.error ?? "Upload failed. Try again.");
  return result.url;
}

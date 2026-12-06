import { supabase } from "@/integrations/supabase/client";

const BUCKET = "shop-items";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const EXT_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  svg: "image/svg+xml", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", mp4: "video/mp4",
  webm: "video/webm", pdf: "application/pdf", zip: "application/zip", json: "application/json",
  txt: "text/plain",
};

/** Content type sent with a shop upload; falls back to the extension when the browser gives none. */
export function shopUploadContentType(path: string, fileType: string): string {
  const declared = fileType.split(";")[0].trim().toLowerCase();
  if (declared) return declared;
  return EXT_TYPES[path.split(".").pop()?.toLowerCase() ?? ""] ?? "";
}

/**
 * Upload a file to the private `shop-items` bucket.
 *
 * Members upload into `<their-user-id>/...` through a short-lived signed URL
 * from `shop-item-upload-url`. Official `platform/...` files are written
 * directly, so storage checks the admin role at the moment of the upload
 * rather than trusting a link issued earlier. Storage enforces the 50 MB and
 * file-type limits on the uploaded bytes.
 */
export async function uploadShopItemFile(path: string, file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Files must be 50 MB or smaller");
  const contentType = shopUploadContentType(path, file.type);

  if (path.startsWith("platform/")) {
    const { data: direct, error: directError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType, upsert: false });
    if (directError || !direct) throw directError ?? new Error("Upload failed");
    return direct.path;
  }

  const { data, error } = await supabase.functions.invoke("shop-item-upload-url", {
    body: { path, size: file.size, contentType },
  });

  if (error) {
    throw new Error(error.message || "Could not authorize upload");
  }
  if (!data?.token || !data?.path) {
    throw new Error(data?.error || "Could not authorize upload");
  }

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .uploadToSignedUrl(data.path, data.token, file, { contentType });

  if (uploadError) throw uploadError;

  return data.path as string;
}

/** Resolve a stored shop-items path to a URL usable in the UI. */
export function getShopItemUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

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
 * Files are written directly with the member's own session, so storage checks
 * the folder (own user id, or `platform/` for admins), the file ending, and the
 * 50 MB and file-type limits on the actual upload. No reusable upload link is
 * issued.
 */
export async function uploadShopItemFile(path: string, file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Files must be 50 MB or smaller");
  const contentType = shopUploadContentType(path, file.type);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType, upsert: false });
  if (error || !data) throw error ?? new Error("Upload failed");
  return data.path;
}

/** Resolve a stored shop-items path to a URL usable in the UI. */
export function getShopItemUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

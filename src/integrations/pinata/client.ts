/**
 * Pinata IPFS uploader.
 *
 * Goes through the `pinata-upload` edge function so the PINATA_JWT secret
 * never touches the browser.
 *
 * Usage:
 *   - Solana devnet: preferred storage path for collection metadata + assets.
 *   - Solana / Monad mainnet: Arweave/Irys is used for permanence.
 *   - XRPL (mainnet + testnet): Pinata is the storage backend for both
 *     image bytes and per-NFT metadata JSON. The returned `ipfs://<cid>`
 *     URIs are written on-ledger via NFTokenMint.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  PinError, createPacer, withPinRetry, contentFingerprint,
  loadPinProgress, savePinProgress, clearPinProgress, type PinProgressStore,
} from "./pinPacing";

const GATEWAY = "https://gateway.pinata.cloud/ipfs/";

export interface PinResult {
  cid: string;
  url: string;
}

/** HTTP gateway URL — for browser previews / fetches. */
export function ipfsUrl(cid: string, filename?: string): string {
  return filename ? `${GATEWAY}${cid}/${filename}` : `${GATEWAY}${cid}`;
}

/** Canonical `ipfs://` URI — for on-chain / on-ledger storage. */
export function ipfsUri(cid: string, filename?: string): string {
  return filename ? `ipfs://${cid}/${filename}` : `ipfs://${cid}`;
}

/** Paid pinning is for signed-in accounts only; guest sessions are refused by the server. */
async function requireAccountSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user || user.is_anonymous) {
    throw new Error("Sign in with your email account to upload files.");
  }
}

const waitTurn = createPacer();

/**
 * Base64 without building per-byte arrays: the browser encodes the Blob
 * natively, which keeps memory flat across hundreds of files.
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader !== "undefined") {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error ?? new Error("Could not read the file."));
      reader.onload = () => {
        const dataUrl = String(reader.result);
        resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
      };
      reader.readAsDataURL(blob);
    });
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/** One paced request to the pinning function, retried while the service is busy. */
async function invokePin(body: Record<string, unknown>, label: string, onWait?: (seconds: number) => void): Promise<PinResult> {
  await requireAccountSession();
  return withPinRetry(async () => {
    await waitTurn();
    const { data, error } = await supabase.functions.invoke("pinata-upload", { body });
    if (error) {
      const response = (error as { context?: unknown }).context;
      let status: number | undefined;
      let detail = error.message;
      if (response instanceof Response) {
        status = response.status;
        try {
          const parsed = await response.clone().json();
          if (typeof parsed?.error === "string") detail = parsed.error;
        } catch { /* keep the generic message */ }
      }
      throw new PinError(`Pinata ${label} pin failed: ${detail}`, status);
    }
    if (!data?.cid) throw new PinError("Pinata returned no CID", 502);
    return { cid: data.cid, url: ipfsUrl(data.cid) };
  }, { onWait });
}

/** Upload a JSON object to IPFS via Pinata. Returns gateway URL + CID. */
export async function pinJson(
  json: Record<string, any>,
  name?: string,
): Promise<PinResult> {
  return invokePin({ kind: "json", name, json }, "JSON");
}

/** Upload a File/Blob to IPFS via Pinata. Returns gateway URL + CID. */
export async function pinFile(
  file: File | Blob,
  name?: string,
  onWait?: (seconds: number) => void,
): Promise<PinResult> {
  const base64 = await blobToBase64(file);
  const contentType = (file as File).type || "application/octet-stream";
  const filename = name || (file as File).name || `upload-${Date.now()}`;
  return invokePin({ kind: "file", name: filename, contentType, base64 }, "file", onWait);
}

const browserStore = (): PinProgressStore | undefined => {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
};

/** Forget the finished pins saved for an interrupted run. */
export function clearSavedPins(resumeKey: string): void {
  clearPinProgress(browserStore(), resumeKey);
}

/**
 * Pin multiple files one after another with a progress callback. Each file
 * gets its own CID (not bundled). With a `resumeKey`, finished pins are saved
 * as they complete, so a run that stops part-way continues from where it
 * stopped instead of pinning the earlier images again.
 */
export async function pinFiles(
  files: Array<File | Blob>,
  onProgress?: (completed: number, total: number, status: string) => void,
  options: { resumeKey?: string; signal?: AbortSignal } = {},
): Promise<PinResult[]> {
  const store = options.resumeKey ? browserStore() : undefined;
  const saved = options.resumeKey ? loadPinProgress(store, options.resumeKey) : {};
  const out: PinResult[] = [];
  let reused = 0;
  let unsaved = 0;
  const persist = () => {
    if (options.resumeKey && unsaved > 0) { savePinProgress(store, options.resumeKey, saved); unsaved = 0; }
  };
  try {
    for (let i = 0; i < files.length; i++) {
      if (options.signal?.aborted) break;
      const fingerprint = options.resumeKey ? await contentFingerprint(await files[i].arrayBuffer()) : null;
      const known = fingerprint ? saved[fingerprint] : undefined;
      if (known) {
        out.push({ cid: known, url: ipfsUrl(known) });
        reused++;
        continue;
      }
      const label = `Pinning image ${i + 1}/${files.length} to IPFS…`;
      onProgress?.(i, files.length, reused > 0 && i === reused ? `Resuming — ${reused} images already pinned. ${label}` : label);
      const r = await pinFile(files[i], undefined, (seconds) =>
        onProgress?.(i, files.length, `Storage service is busy — continuing image ${i + 1}/${files.length} in ${seconds}s…`));
      out.push(r);
      if (fingerprint) {
        saved[fingerprint] = r.cid;
        // Writing every pin of a large run is wasteful; a stop loses at most a few.
        if (++unsaved >= 5) persist();
      }
    }
  } finally {
    persist();
  }
  if (!options.signal?.aborted) onProgress?.(files.length, files.length, `Pinned ${files.length} images to IPFS`);
  return out;
}

export interface PinDirectoryFile {
  /** Filename inside the directory, e.g. "0.json", "0.png". */
  name: string;
  /** Raw bytes or a JSON-serialisable object. */
  content: Blob | ArrayBuffer | Uint8Array | object;
  contentType?: string;
}

/**
 * Pin a set of files as one IPFS directory. Returns the directory CID.
 * Individual files are then reachable at `${ipfsUrl(cid)}/${filename}`.
 * This is the IPFS analog of the Arweave path-manifest pattern in
 * scripts/deploy-cm.ts — gives the Candy Machine a single `$ID$.json` URI
 * template under hidden settings.
 */
export async function pinDirectory(
  files: PinDirectoryFile[],
  name?: string,
): Promise<PinResult> {
  // One file at a time keeps peak memory at a single file's size.
  const encoded: Array<{ name: string; contentType: string; base64: string }> = [];
  for (const f of files) {
    let blob: Blob;
    let contentType = f.contentType;
    if (f.content instanceof Blob) {
      blob = f.content;
      contentType = contentType || f.content.type || "application/octet-stream";
    } else if (f.content instanceof Uint8Array || f.content instanceof ArrayBuffer) {
      blob = new Blob([f.content as BlobPart]);
      contentType = contentType || "application/octet-stream";
    } else {
      blob = new Blob([JSON.stringify(f.content)]);
      contentType = contentType || "application/json";
    }
    encoded.push({ name: f.name, contentType, base64: await blobToBase64(blob) });
  }

  return invokePin({ kind: "directory", name, files: encoded }, "directory");
}

/** True when the app is currently targeting Solana devnet. */
export function isDevnet(): boolean {
  try {
    const n = localStorage.getItem("solanaNetwork");
    return n === "devnet";
  } catch {
    return false;
  }
}

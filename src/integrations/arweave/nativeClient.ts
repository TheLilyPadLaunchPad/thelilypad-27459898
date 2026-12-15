/**
 * Arweave client — Solana-funded via Irys.
 *
 * Solana wallets (via Reown Wallet Connect) sign and pay for permanent Arweave
 * uploads in SOL through the Irys network node. No second wallet, no AR
 * token, no ArConnect/Wander required.
 *
 * The public surface intentionally mirrors the previous ArConnect-based
 * `nativeClient` so all existing callers (Candy Machine deploys,
 * uploadMetadataToArweave, profile/messaging clients, etc.) keep working
 * unchanged. AR-denominated names are preserved for compatibility but the
 * underlying funding currency is SOL.
 *
 *  • `uploadBytes / uploadJson / uploadBlob`  → Irys upload paid in SOL
 *  • `isArweaveWalletAvailable / ensureArweaveWalletConnected`
 *                                              → Solana wallet (via Reown)
 *  • `getArBalance`                            → Irys node balance (SOL)
 *  • `getUploadPriceAr`                        → upload price (SOL)
 *  • `waitForConfirmation`                     → Irys returns instantly-
 *                                                retrievable gateway URLs,
 *                                                so this is a fast no-op
 *                                                that just hits the gateway
 *                                                once to confirm.
 */

import { Buffer } from "@/lib/browserBuffer";
import Arweave from "arweave";
import { WebUploader } from "@irys/web-upload";
import { WebSolana } from "@irys/web-upload-solana";
import { Connection, PublicKey } from "@solana/web3.js";
import { getRpcUrl, type NetworkType } from "@/config/solana";
import { createIrysSolanaWallet, getArweaveSolanaProvider, type SolanaUploadProvider } from './solanaWalletAdapter';
import { resolveUploadRpc } from './uploadRpc';
import { describeUploadError, fundingShortfall, insufficientSolError, unsupportedNetworkError } from './uploadErrors';
import { createFundingGate, type FundingGate } from './fundingGate';

// ───────────────────────────── Configuration ─────────────────────────────

export const ARWEAVE_GATEWAY = "https://arweave.net";

// The package is CommonJS: depending on the bundler, the default import is
// either the client itself or a wrapper holding it under `default`.
const ArweaveClient: typeof Arweave =
  (Arweave as unknown as { default?: typeof Arweave }).default ?? Arweave;

const arweave = ArweaveClient.init({
  host: "arweave.net",
  port: 443,
  protocol: "https",
  timeout: 60_000,
});

/** Returns the canonical public gateway URL for a confirmed tx id. */
export function getArweaveUrl(txId: string): string {
  return `${ARWEAVE_GATEWAY}/${txId}`;
}

// ───────────────────────────── Wallet access ─────────────────────────────

export class ArweaveWalletMissingError extends Error {
  constructor() {
    super(
      "Solana wallet not detected. Connect your wallet via Reown Wallet Connect to upload."
    );
    this.name = "ArweaveWalletMissingError";
  }
}

function getSolanaProvider(explicit?: SolanaUploadProvider): SolanaUploadProvider {
  const active = explicit ?? getArweaveSolanaProvider();
  if (active) return active;
  if (typeof window === "undefined") throw new ArweaveWalletMissingError();
  const w = window as unknown as { solana?: SolanaUploadProvider; phantom?: { solana?: SolanaUploadProvider } };
  const provider = w.phantom?.solana ?? w.solana;
  if (!provider) throw new ArweaveWalletMissingError();
  return provider;
}

/** True if a Solana wallet provider is detected in this browser. */
export function isArweaveWalletAvailable(): boolean {
  if (getArweaveSolanaProvider()) return true;
  if (typeof window === "undefined") return false;
  const w = window as any;
  return !!(w.phantom?.solana ?? w.solana);
}

/**
 * Ensure the Solana wallet is connected (used by Irys to sign upload
 * receipts and fund the node). Returns the connected public key.
 */
export async function ensureArweaveWalletConnected(): Promise<string> {
  const provider = getSolanaProvider();
  if (provider.publicKey) {
    return provider.publicKey.toString();
  }
  const res = await provider.connect?.();
  const key = provider.publicKey ?? (typeof res === 'string' ? res : res?.publicKey);
  if (!key) throw new ArweaveWalletMissingError();
  return key.toString();
}

/**
 * Compat no-op. We never want to silently disconnect the user's Solana
 * wallet from inside an Arweave helper — that would break the rest of the
 * app. Callers that truly want to disconnect should use the WalletProvider.
 */
export async function disconnectArweaveWallet(): Promise<void> {
  /* no-op */
}

// ────────────────────────────── Irys uploader ───────────────────────────

// Use Solana mainnet endpoint by default; Irys also accepts a devnet
// configuration but the gateway URL is identical, so callers don't care.
const IRYS_NODE = "https://node1.irys.xyz";

let cachedUploader: any = null;
let cachedFor: string | null = null;
let cachedProvider: SolanaUploadProvider | undefined;
let cachedRpcUrl: string | null = null;
let cachedGate: FundingGate | null = null;

/** Network the upload is paid on, as chosen in the wallet settings. */
function getUploadNetwork(): NetworkType {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("solanaNetwork");
    if (saved === "devnet" || saved === "testnet" || saved === "mainnet") return saved as NetworkType;
  }
  return "mainnet";
}

/** Test-network files are served by the storage service's own gateway, not arweave.net. */
const TEST_UPLOAD_GATEWAY = "https://gateway.irys.xyz";

async function getIrysUploader(explicit?: SolanaUploadProvider) {
  const provider = getSolanaProvider(explicit);
  const wallet = await createIrysSolanaWallet(provider);
  const pk = wallet.publicKey.toString();

  const network = getUploadNetwork();

  // Cache key includes network so toggling devnet/mainnet rebuilds the uploader.
  const cacheKey = `${pk}:${network}`;
  if (cachedUploader && cachedFor === cacheKey && cachedProvider === provider) return cachedUploader;

  // Resolve a healthy RPC URL: explicit override > user-preferred (per network) > best public.
  // Public api.mainnet-beta.solana.com frequently returns 403 to browsers, which breaks
  // Irys funding (getLatestBlockhash). Routing through Helius / the user's selected RPC fixes it.
  const selectedRpc =
    (typeof window !== "undefined" &&
      (window as any).__SOLANA_RPC_URL__) ||
    getRpcUrl(network);
  const rpcUrl = resolveUploadRpc(network, selectedRpc);

  // @irys/web-upload-solana adapts a browser Solana provider (signTransaction)
  // into Irys's signer. Funding is paid from the connected SOL wallet.
  // For devnet/testnet, switch Irys to its devnet node which accepts devnet SOL —
  // otherwise the uploader tries to fund the mainnet node from a devnet wallet and fails.
  let builder = WebUploader(WebSolana).withProvider(wallet);
  if (network !== "mainnet") {
    builder = builder.devnet();
  }
  const uploader = await builder.withRpc(rpcUrl);
  cachedUploader = uploader;
  cachedFor = cacheKey;
  cachedProvider = provider;
  cachedRpcUrl = rpcUrl;
  cachedGate = createFundingGate({
    getPrice: async (bytes) => BigInt((await uploader.getPrice(bytes)).toFixed(0)),
    getBalance: async () => BigInt((await uploader.getLoadedBalance()).toFixed(0)),
    fund: (amount) => payForStorage(uploader, amount, network, pk, rpcUrl),
  });
  return uploader;
}

/** One wallet payment into storage credit, refused early when it cannot succeed. */
async function payForStorage(uploader: any, amount: bigint, network: NetworkType, walletAddress: string, rpcUrl: string) {
  // The test storage service only credits Devnet payments.
  if (network === "testnet") throw unsupportedNetworkError();
  // Check the wallet before prompting: an underfunded payment is otherwise
  // signed, dropped by Solana and reported only after a long wait.
  let walletLamports: bigint | null = null;
  try {
    const lamports = await new Connection(rpcUrl, "confirmed").getBalance(new PublicKey(walletAddress));
    walletLamports = BigInt(lamports);
  } catch (e) {
    // An unreadable balance is unknown, not zero — let the wallet decide.
    console.warn("[Arweave] wallet balance check unavailable:", (e as Error)?.message || e);
  }
  if (walletLamports !== null) {
    const required = fundingShortfall(walletLamports, amount);
    if (required !== null) throw insufficientSolError(network, walletLamports, required);
  }
  await uploader.fund(amount.toString());
}

async function ensureFundedFor(bytes: number, provider?: SolanaUploadProvider) {
  const uploader = await getIrysUploader(provider);
  // The gate runs one check or payment at a time, so parallel uploads never
  // hit the Solana node or prompt the wallet together.
  await cachedGate!.reserve(bytes);
  return uploader;
}

/**
 * Pays for a whole batch with at most one wallet approval. `paidBytes` is the
 * total size of the files that are charged (see `paidBytes` in fundingGate).
 */
export async function prefundUploads(
  paidBytes: number,
  provider?: SolanaUploadProvider,
): Promise<{ priceSol: number; fundedSol: number }> {
  const network = getUploadNetwork();
  try {
    const uploader = await getIrysUploader(provider);
    const { price, funded } = await cachedGate!.prefund(paidBytes);
    return {
      priceSol: Number(uploader.utils.fromAtomic(price.toString())),
      fundedSol: Number(uploader.utils.fromAtomic(funded.toString())),
    };
  } catch (e) {
    throw describeUploadError(e, network);
  }
}

// ────────────────────────────── Balance / price ──────────────────────────

/**
 * User's funded balance on the Irys node, returned in SOL. (Name kept as
 * `getArBalance` for back-compat with existing callers.)
 */
export async function getArBalance(_address?: string): Promise<number> {
  try {
    const uploader = await getIrysUploader();
    const atomic = await uploader.getLoadedBalance();
    // Token returns atomic units — convert to standard SOL.
    return Number(uploader.utils.fromAtomic(atomic));
  } catch {
    return 0;
  }
}

/**
 * Cost in SOL to upload `bytes` of data right now via Irys. (Name kept as
 * `getUploadPriceAr` for back-compat.)
 */
export async function getUploadPriceAr(bytes: number): Promise<number> {
  if (bytes < 100 * 1024) return 0;
  const uploader = await getIrysUploader();
  const atomic = await uploader.getPrice(bytes);
  return Number(uploader.utils.fromAtomic(atomic));
}

// ─────────────────────────────── Uploads ─────────────────────────────────

export interface ArweaveTag {
  name: string;
  value: string;
}

export interface ArweaveUploadResult {
  id: string;
  url: string;
  /** "BUNDLED" — all Irys uploads are bundled and instantly retrievable. */
  type: "BUNDLED" | "BASE";
  bytes: number;
}

function buildTags(contentType: string | undefined, tags: ArweaveTag[]) {
  const out: ArweaveTag[] = [...tags];
  if (contentType && !out.some((t) => t.name === "Content-Type")) {
    out.push({ name: "Content-Type", value: contentType });
  }
  return out;
}

/**
 * Upload arbitrary bytes via Irys, signed and paid for by the connected
 * Solana wallet. URI returned is immediately retrievable from
 * arweave.net/<id>.
 */
export async function uploadBytes(
  data: Uint8Array,
  opts: { contentType?: string; tags?: ArweaveTag[]; solanaProvider?: SolanaUploadProvider } = {}
): Promise<ArweaveUploadResult> {
  const network = getUploadNetwork();
  let res: { id: string };
  try {
    const uploader = await ensureFundedFor(data.byteLength, opts.solanaProvider);
    const tags = buildTags(opts.contentType, opts.tags ?? []);
    // Irys SDK accepts Buffer; in browser, Uint8Array works via the bundled polyfill.
    const buf = Buffer.from(data);
    try {
      res = await uploader.upload(buf, { tags });
    } catch (e) {
      // The storage service says the credit ran out: our local copy was
      // stale. Re-read it, top up if needed, and send this file once more.
      if (!/\b402\b|not enough balance/i.test(String((e as Error)?.message ?? e))) throw e;
      cachedGate?.invalidate();
      await ensureFundedFor(data.byteLength, opts.solanaProvider);
      res = await uploader.upload(buf, { tags });
    }
  } catch (e) {
    throw describeUploadError(e, network);
  }
  return {
    id: res.id,
    url: network === "mainnet" ? getArweaveUrl(res.id) : `${TEST_UPLOAD_GATEWAY}/${res.id}`,
    type: "BUNDLED",
    bytes: data.byteLength,
  };
}

/** Convenience: upload a JS object as application/json. */
export async function uploadJson(
  obj: unknown,
  opts: { tags?: ArweaveTag[] } = {}
): Promise<ArweaveUploadResult> {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return uploadBytes(bytes, {
    contentType: "application/json",
    tags: opts.tags,
  });
}

/** Convenience: upload a Blob / File preserving its MIME type. */
export async function uploadBlob(
  blob: Blob,
  opts: { tags?: ArweaveTag[]; filename?: string } = {}
): Promise<ArweaveUploadResult> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const tags = [...(opts.tags ?? [])];
  if (opts.filename) tags.push({ name: "File-Name", value: opts.filename });
  return uploadBytes(buf, {
    contentType: blob.type || "application/octet-stream",
    tags,
  });
}

// ───────────────────────────── Confirmation ──────────────────────────────

export interface ConfirmationStatus {
  confirmed: boolean;
  numberOfConfirmations: number;
  blockHeight?: number;
}

/**
 * One-shot status check. Irys URIs are retrievable instantly, so we treat
 * any 200 from the gateway as confirmed.
 */
export async function getConfirmationStatus(
  txId: string
): Promise<ConfirmationStatus> {
  try {
    const res = await fetch(getArweaveUrl(txId), { method: "HEAD" });
    if (res.ok) return { confirmed: true, numberOfConfirmations: 1 };
    return { confirmed: false, numberOfConfirmations: 0 };
  } catch {
    return { confirmed: false, numberOfConfirmations: 0 };
  }
}

export interface WaitForConfirmationOptions {
  minConfirmations?: number;
  timeoutMs?: number;
  pollIntervalMs?: number;
  onPoll?: (status: ConfirmationStatus, elapsedMs: number) => void;
}

/**
 * Polling helper kept for API compat. Since Irys bundles are retrievable
 * immediately, this almost always resolves on the first poll.
 */
export async function waitForConfirmation(
  txId: string,
  options: WaitForConfirmationOptions = {}
): Promise<ConfirmationStatus> {
  const timeoutMs = options.timeoutMs ?? 2 * 60 * 1000;
  const pollIntervalMs = options.pollIntervalMs ?? 3_000;
  const startedAt = Date.now();
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const status = await getConfirmationStatus(txId);
    const elapsed = Date.now() - startedAt;
    options.onPoll?.(status, elapsed);
    if (status.confirmed) return status;
    if (elapsed >= timeoutMs) {
      throw new Error(
        `Arweave tx ${txId} not retrievable after ${Math.round(elapsed / 1000)}s.`
      );
    }
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }
}

// ────────────────────────────── Downloads ────────────────────────────────

export class ArweaveGatewayError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "ArweaveGatewayError";
  }
}

async function fetchFromGateway(txId: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(getArweaveUrl(txId));
  } catch (e) {
    throw new ArweaveGatewayError(
      `Arweave gateway unreachable while fetching ${txId}.`,
      e
    );
  }
  if (res.status === 404) {
    throw new ArweaveGatewayError(`Arweave tx ${txId} not found (404).`);
  }
  if (!res.ok) {
    throw new ArweaveGatewayError(
      `Arweave gateway returned ${res.status} for ${txId}.`
    );
  }
  return res;
}

/** Fetch a tx's raw bytes via the public gateway. */
export async function downloadBlob(txId: string): Promise<Blob> {
  const res = await fetchFromGateway(txId);
  return res.blob();
}

/** Convenience: fetch a tx and JSON-parse it. */
export async function downloadJson<T = unknown>(txId: string): Promise<T> {
  const res = await fetchFromGateway(txId);
  return (await res.json()) as T;
}

export { arweave };

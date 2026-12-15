/**
 * Turns wallet, balance and funding failures from the upload path into
 * messages a creator can act on, and marks which ones are worth retrying.
 */
export type UploadNetwork = 'mainnet' | 'devnet' | 'testnet';

export type UploadErrorKind =
  | 'rejected'
  | 'insufficient_sol'
  | 'unsupported_network'
  | 'funding_unconfirmed'
  | 'network_unreachable';

export class UploadError extends Error {
  constructor(
    public readonly kind: UploadErrorKind,
    message: string,
    /** False when asking again would only re-prompt the wallet or fail the same way. */
    public readonly retryable: boolean,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

const LAMPORTS_PER_SOL = 1_000_000_000n;
/** One signature on the funding payment. */
export const FUNDING_FEE_LAMPORTS = 5_000n;
/** A wallet left with less than this (but not empty) makes Solana reject the payment. */
export const WALLET_RENT_MIN_LAMPORTS = 890_880n;

const NETWORK_LABEL: Record<UploadNetwork, string> = { mainnet: 'Mainnet', devnet: 'Devnet', testnet: 'Testnet' };

export function formatSol(lamports: bigint): string {
  const whole = lamports / LAMPORTS_PER_SOL;
  const fraction = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, '0').slice(0, 6).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

/**
 * Lamports the wallet must hold for the funding payment to go through, or
 * null when the balance already covers it.
 */
export function fundingShortfall(balanceLamports: bigint, fundLamports: bigint): bigint | null {
  const spend = fundLamports + FUNDING_FEE_LAMPORTS;
  if (balanceLamports === spend) return null; // wallet ends exactly empty, which Solana allows
  const required = spend + WALLET_RENT_MIN_LAMPORTS;
  return balanceLamports >= required ? null : required;
}

export function insufficientSolError(network: UploadNetwork, balanceLamports: bigint, requiredLamports: bigint): UploadError {
  const topUp = network === 'mainnet'
    ? 'Add SOL to your wallet, then try again.'
    : `Get free test SOL at faucet.solana.com (choose ${NETWORK_LABEL[network]}), then try again.`;
  return new UploadError(
    'insufficient_sol',
    `Not enough SOL to pay for this upload. Your wallet has ${formatSol(balanceLamports)} SOL on ${NETWORK_LABEL[network]} and needs about ${formatSol(requiredLamports)} SOL. Nothing was charged. ${topUp}`,
    false,
  );
}

export function unsupportedNetworkError(): UploadError {
  return new UploadError(
    'unsupported_network',
    'Paid uploads are not available on Solana Testnet — the storage service only accepts Devnet SOL for testing. Switch your network to Devnet and try again. Nothing was charged.',
    false,
  );
}

function textOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
  return '';
}

/** Maps a raw wallet, Solana or storage-service failure to a clear upload error. */
export function describeUploadError(error: unknown, network: UploadNetwork): unknown {
  if (error instanceof UploadError) return error;
  const text = textOf(error);
  const code = (error as { code?: unknown } | null)?.code;
  const label = NETWORK_LABEL[network];

  if (code === 4001 || /user rejected|rejected the request|user denied|declined|cancell?ed by user/i.test(text)) {
    return new UploadError(
      'rejected',
      'You declined the request in your wallet, so nothing was uploaded or charged. Try again and approve it to continue.',
      false,
      error,
    );
  }
  if (/insufficient (funds|lamports)|attempt to debit an account|insufficientfundsforrent/i.test(text)) {
    return new UploadError(
      'insufficient_sol',
      `Your wallet does not have enough SOL on ${label} to pay for this upload. ${network === 'mainnet' ? 'Add SOL to your wallet' : `Get free test SOL at faucet.solana.com (choose ${label})`}, then try again.`,
      false,
      error,
    );
  }
  if (/failed to post funding tx|didn't finalize|confirmed tx not found/i.test(text)) {
    const reference = text.match(/[1-9A-HJ-NP-Za-km-z]{80,90}/)?.[0];
    return new UploadError(
      'funding_unconfirmed',
      `Your upload payment was sent but Solana ${label} did not confirm it in time, so the upload has not started. Check your wallet's recent activity before trying again.${reference ? ` Payment reference: ${reference}` : ''}`,
      false,
      error,
    );
  }
  if (/\b40[13]\b|access forbidden|failed to get balance|failed to get recent blockhash|failed to fetch|fetch failed|networkerror|\b429\b/i.test(text)) {
    return new UploadError(
      'network_unreachable',
      `Could not reach Solana ${label} to check your balance or send the upload payment. Nothing was charged — try again in a moment.`,
      true,
      error,
    );
  }
  return error;
}

/** Retry loops must not re-prompt the wallet after a decline or a known shortfall. */
export function isRetryableUploadError(error: unknown): boolean {
  return !(error instanceof UploadError) || error.retryable;
}

/** Text for a toast: the specific reason when one is known, otherwise the screen's own wording. */
export function uploadFailureMessage(error: unknown, fallback: string): string {
  return error instanceof UploadError ? error.message : fallback;
}

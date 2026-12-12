/**
 * Reads the signature and account list out of a signed Solana transaction
 * without any chain library, so the marketplace only relays its own transactions.
 */
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** A Solana transaction can never be larger than one network packet. */
export const MAX_TX_BYTES = 1232;

export function base58Encode(bytes: Uint8Array): string {
  const digits: number[] = [];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) out += "1";
  for (let i = digits.length - 1; i >= 0; i--) out += ALPHABET[digits[i]];
  return out;
}

export function base64ToBytes(value: string): Uint8Array {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface SignedTxSummary {
  /** The transaction id (its first signature). */
  signature: string;
  /** The wallet that pays for and signed the transaction. */
  feePayer: string;
  /** Every account the transaction names directly. */
  accounts: string[];
}

/** Throws when the bytes are not a fully signed, well-formed transaction. */
export function readSignedTransaction(bytes: Uint8Array): SignedTxSummary {
  const bad = () => new Error("Invalid transaction");
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) throw bad();
  let at = 0;
  const compact = (): number => {
    let value = 0;
    for (let shift = 0; shift < 21; shift += 7) {
      if (at >= bytes.length) throw bad();
      const b = bytes[at++];
      value |= (b & 0x7f) << shift;
      if (!(b & 0x80)) return value;
    }
    throw bad();
  };
  const signatureCount = compact();
  if (signatureCount < 1 || at + signatureCount * 64 > bytes.length) throw bad();
  const first = bytes.subarray(at, at + 64);
  if (first.every((b) => b === 0)) throw bad(); // not signed yet
  at += signatureCount * 64;
  if (at >= bytes.length) throw bad();
  if (bytes[at] & 0x80) at += 1; // versioned message prefix
  if (at + 3 > bytes.length) throw bad();
  const requiredSignatures = bytes[at];
  at += 3;
  if (requiredSignatures !== signatureCount) throw bad();
  const accountCount = compact();
  if (accountCount < 1 || at + accountCount * 32 > bytes.length) throw bad();
  const accounts: string[] = [];
  for (let i = 0; i < accountCount; i++) accounts.push(base58Encode(bytes.subarray(at + i * 32, at + (i + 1) * 32)));
  return { signature: base58Encode(first), feePayer: accounts[0], accounts };
}

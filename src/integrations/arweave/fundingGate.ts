/**
 * Serialises storage-credit checks and payments so parallel uploads never
 * read the balance or prompt the wallet at the same time.
 *
 * The gate keeps a local copy of the storage credit and the going rate, so
 * an upload that is already covered needs no network request at all.
 */
export const FREE_UPLOAD_BYTES = 100 * 1024;
const RATE_SAMPLE_BYTES = 1024 * 1024;

export interface FundingIo {
  /** Price in atomic units for `bytes`. */
  getPrice(bytes: number): Promise<bigint>;
  /** Storage credit currently held, in atomic units. */
  getBalance(): Promise<bigint>;
  /** Pays `amount` atomic units from the wallet into storage credit. */
  fund(amount: bigint): Promise<void>;
}

export interface PrefundResult {
  /** Price of the whole batch. */
  price: bigint;
  /** Amount paid now; 0n when existing credit already covered it. */
  funded: bigint;
}

export interface FundingGate {
  /** Makes sure one upload of `bytes` is covered, paying only if needed. */
  reserve(bytes: number): Promise<void>;
  /** Covers a whole batch with at most one payment. */
  prefund(paidBytes: number): Promise<PrefundResult>;
  /** Forget the local credit copy; the next reserve re-reads it. */
  invalidate(): void;
}

/** Bytes that are actually charged: uploads under the free size cost nothing. */
export function paidBytes(sizes: number[]): number {
  return sizes.reduce((sum, size) => (size >= FREE_UPLOAD_BYTES ? sum + size : sum), 0);
}

const withMargin = (amount: bigint, percent: bigint) => (amount * (100n + percent) + 99n) / 100n;

export function createFundingGate(io: FundingIo): FundingGate {
  let queue: Promise<unknown> = Promise.resolve();
  let credit: bigint | null = null;
  let ratePerSample: bigint | null = null;

  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const topUp = async (price: bigint) => {
    // The local copy may be stale; confirm with one fresh read before paying.
    credit = await io.getBalance();
    if (credit >= price) return 0n;
    const amount = withMargin(price - credit, 10n);
    await io.fund(amount);
    credit += amount;
    return amount;
  };

  return {
    reserve(bytes) {
      if (bytes < FREE_UPLOAD_BYTES) return Promise.resolve();
      return exclusive(async () => {
        if (ratePerSample === null) ratePerSample = await io.getPrice(RATE_SAMPLE_BYTES);
        const price = withMargin((BigInt(bytes) * ratePerSample) / BigInt(RATE_SAMPLE_BYTES) + 1n, 5n);
        if (credit === null || credit < price) await topUp(price);
        credit = (credit as bigint) - price;
      });
    },
    prefund(bytes) {
      return exclusive(async () => {
        if (bytes <= 0) return { price: 0n, funded: 0n };
        const price = withMargin(await io.getPrice(bytes), 5n);
        const funded = await topUp(price);
        return { price, funded };
      });
    },
    invalidate() {
      credit = null;
      ratePerSample = null;
    },
  };
}

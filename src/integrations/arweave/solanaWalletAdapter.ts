import { Buffer } from '@/lib/browserBuffer';
import { PublicKey, Transaction, TransactionInstruction, type Connection, type SendOptions, type VersionedTransaction } from '@solana/web3.js';

type UploadTransaction = Transaction | VersionedTransaction;

export interface SolanaUploadProvider {
  publicKey?: { toString(): string } | null;
  connect?: () => Promise<{ publicKey: { toString(): string } } | string>;
  signTransaction: (transaction: UploadTransaction) => Promise<UploadTransaction>;
  signMessage?: (message: Uint8Array) => Promise<Uint8Array | { signature: Uint8Array }>;
  sendTransaction?: (transaction: UploadTransaction, connection: Connection, options?: SendOptions) => Promise<string>;
}

// Shared by legacy uploads and Umi uploads; cleared when the active wallet changes.
let activeProvider: SolanaUploadProvider | undefined;
export function setArweaveSolanaProvider(provider: SolanaUploadProvider | undefined) {
  activeProvider = provider;
}
export function getArweaveSolanaProvider() {
  return activeProvider;
}

/** Irys expects wallet-adapter sendTransaction and raw message signatures. */
export async function createIrysSolanaWallet(provider: SolanaUploadProvider) {
  const connected = provider.publicKey ? undefined : await provider.connect?.();
  const key = provider.publicKey ?? (typeof connected === 'string' ? new PublicKey(connected) : connected?.publicKey);
  if (!key) throw new Error('Connect your Solana wallet before uploading.');
  if (!provider.signMessage) throw new Error('This wallet cannot sign upload receipts. Choose a Solana wallet that supports message signing.');
  const publicKey = new PublicKey(key.toString());
  return {
    publicKey,
    signMessage: async (message: Uint8Array) => {
      const result = await provider.signMessage?.(message);
      if (!result) throw new Error('The wallet did not sign the upload receipt.');
      return result instanceof Uint8Array ? result : result.signature;
    },
    sendTransaction: async (transaction: UploadTransaction, connection: Connection, options?: SendOptions) => {
      // Irys creates legacy funding transactions; add the platform memo before signing.
      if (transaction instanceof Transaction) {
        const memo = new TransactionInstruction({
          keys: [],
          programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
          data: Buffer.from('TheLilyPad:v1:irys-fund'),
        });
        if (!transaction.instructions.some(instruction => instruction.programId.equals(memo.programId) && instruction.data.equals(memo.data))) transaction.add(memo);
      }
      if (provider.sendTransaction) return provider.sendTransaction(transaction, connection, options);
      const signed = await provider.signTransaction(transaction);
      return connection.sendRawTransaction(signed.serialize(), options);
    },
  };
}
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Connection, Keypair, SystemProgram, Transaction } from '@solana/web3.js';
import SolanaConfig from '@irys/web-upload-solana/token';
import { createIrysSolanaWallet, getArweaveSolanaProvider, setArweaveSolanaProvider, type SolanaUploadProvider } from './solanaWalletAdapter';

function fixture() {
  const signer = Keypair.generate();
  const tx = new Transaction({ feePayer: signer.publicKey, recentBlockhash: Keypair.generate().publicKey.toBase58() });
  tx.add(SystemProgram.transfer({ fromPubkey: signer.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }));
  const provider: SolanaUploadProvider = {
    publicKey: signer.publicKey,
    signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    signTransaction: async transaction => { assert.ok(transaction instanceof Transaction); transaction.partialSign(signer); return transaction; },
  };
  return { provider, tx };
}

test('Irys sendTx funds using an injected wallet without sendTransaction', async () => {
  const { provider, tx } = fixture();
  const wallet = await createIrysSolanaWallet(provider);
  const connection = new Connection('https://api.devnet.solana.com');
  let broadcasts = 0;
  connection.sendRawTransaction = async (raw, options) => {
    broadcasts++;
    const signed = Transaction.from(raw);
    assert.equal(signed.verifySignatures(), true);
    assert.equal(signed.instructions[1].data.toString(), 'TheLilyPad:v1:irys-fund');
    assert.equal(options?.skipPreflight, true);
    return 'funding-signature';
  };
  // Exercise the exact SDK method which previously threw wallet.sendTransaction.
  const token = Object.create(SolanaConfig.prototype) as SolanaConfig;
  Object.assign(token, { wallet, getProvider: async () => connection });
  assert.equal(await token.sendTx(tx), 'funding-signature');
  assert.equal(broadcasts, 1);
});

test('wallet rejection never broadcasts or retries signing', async () => {
  const { provider, tx } = fixture();
  provider.signTransaction = async () => { throw new Error('User rejected approval'); };
  const wallet = await createIrysSolanaWallet(provider);
  const connection = new Connection('https://api.devnet.solana.com');
  let broadcasts = 0;
  connection.sendRawTransaction = async () => { broadcasts++; return 'unexpected'; };
  await assert.rejects(wallet.sendTransaction(tx, connection), /User rejected approval/);
  assert.equal(broadcasts, 0);
});

test('Reown wallet-adapter sends keep their provider context and options', async () => {
  const { provider, tx } = fixture();
  const connection = new Connection('https://api.devnet.solana.com');
  provider.sendTransaction = async function (transaction, rpc, options) {
    assert.equal(this, provider);
    assert.equal(transaction, tx);
    assert.equal(rpc, connection);
    assert.equal(options?.maxRetries, 2);
    return 'reown-signature';
  };
  const wallet = await createIrysSolanaWallet(provider);
  assert.equal(await wallet.sendTransaction(tx, connection, { maxRetries: 2 }), 'reown-signature');
});

test('receipt signatures normalize Phantom objects and Reown bytes', async () => {
  const { provider } = fixture();
  const wallet = await createIrysSolanaWallet(provider);
  assert.deepEqual(await wallet.signMessage(new Uint8Array([1])), new Uint8Array(64).fill(7));
  provider.signMessage = async () => new Uint8Array(64).fill(9);
  assert.deepEqual(await wallet.signMessage(new Uint8Array([1])), new Uint8Array(64).fill(9));
  assert.equal(wallet.publicKey.toBuffer().length, 32);
});

test('active upload wallet is replaced and cleared on disconnect', () => {
  const first = fixture().provider;
  const second = fixture().provider;
  setArweaveSolanaProvider(first);
  assert.equal(getArweaveSolanaProvider(), first);
  setArweaveSolanaProvider(second);
  assert.equal(getArweaveSolanaProvider(), second);
  setArweaveSolanaProvider(undefined);
  assert.equal(getArweaveSolanaProvider(), undefined);
});

test('disconnected and unsupported wallets fail before funding', async () => {
  const { provider } = fixture();
  await assert.rejects(createIrysSolanaWallet({ ...provider, publicKey: undefined }), /Connect your Solana wallet/);
  await assert.rejects(createIrysSolanaWallet({ ...provider, signMessage: undefined }), /cannot sign upload receipts/);
});
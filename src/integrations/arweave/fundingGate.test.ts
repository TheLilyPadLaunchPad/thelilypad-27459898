import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFundingGate, paidBytes, FREE_UPLOAD_BYTES } from './fundingGate';

const MIB = 1024 * 1024;

function fakeStorage(startCredit = 0n) {
  const state = { credit: startCredit, balanceReads: 0, priceReads: 0, funded: [] as bigint[], active: 0, maxActive: 0 };
  const io = {
    async getPrice(bytes: number) { state.priceReads++; await tick(); return BigInt(bytes); },
    async getBalance() {
      state.balanceReads++; state.active++; state.maxActive = Math.max(state.maxActive, state.active);
      await tick(); state.active--; return state.credit;
    },
    async fund(amount: bigint) {
      state.active++; state.maxActive = Math.max(state.maxActive, state.active);
      await tick(); state.active--; state.funded.push(amount); state.credit += amount;
    },
  };
  return { state, io };
}
const tick = () => new Promise((r) => setTimeout(r, 1));

test('uploads under the free size are not counted as paid', () => {
  assert.equal(paidBytes([FREE_UPLOAD_BYTES - 1, 5 * MIB, 10, 2 * MIB]), 7 * MIB);
});

test('five parallel uploads with no credit prompt the wallet one at a time', async () => {
  const { state, io } = fakeStorage();
  const gate = createFundingGate(io);
  await Promise.all(Array.from({ length: 5 }, () => gate.reserve(MIB)));
  assert.equal(state.maxActive, 1);
  assert.ok(state.funded.length >= 1);
});

test('a prefunded batch of 1,030 files is paid once and needs no further balance reads', async () => {
  const { state, io } = fakeStorage();
  const gate = createFundingGate(io);
  const sizes = Array.from({ length: 1030 }, () => MIB);
  const result = await gate.prefund(paidBytes(sizes) * 2);
  assert.equal(state.funded.length, 1);
  assert.ok(result.funded > 0n);
  const readsAfterPrefund = state.balanceReads;
  for (let i = 0; i < sizes.length; i += 5) {
    await Promise.all(sizes.slice(i, i + 5).map((size) => gate.reserve(size)));
  }
  assert.equal(state.funded.length, 1);
  assert.equal(state.balanceReads, readsAfterPrefund);
  assert.equal(state.priceReads, 2);
});

test('existing credit that covers the batch means no payment', async () => {
  const { state, io } = fakeStorage(BigInt(10 * MIB));
  const result = await createFundingGate(io).prefund(MIB);
  assert.equal(result.funded, 0n);
  assert.equal(state.funded.length, 0);
});

test('a declined payment fails that upload and leaves the gate usable', async () => {
  const { io } = fakeStorage();
  let declined = true;
  const gate = createFundingGate({ ...io, fund: async (a) => { if (declined) throw new Error('declined'); await io.fund(a); } });
  await assert.rejects(gate.reserve(MIB), /declined/);
  declined = false;
  await gate.reserve(MIB);
});

test('after invalidate the credit is read again', async () => {
  const { state, io } = fakeStorage(BigInt(100 * MIB));
  const gate = createFundingGate(io);
  await gate.reserve(MIB);
  const reads = state.balanceReads;
  gate.invalidate();
  await gate.reserve(MIB);
  assert.equal(state.balanceReads, reads + 1);
});

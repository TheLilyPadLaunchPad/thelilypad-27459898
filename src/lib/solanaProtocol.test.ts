import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoInstruction, createProtocolMemoInstruction, MEMO_PROGRAM_ID } from './solanaProtocol';

test('deploy payment carries the required protocol memo', () => {
  const instruction = createProtocolMemoInstruction('launchpad:deploy_collection', { collection: 'test' });
  assert.equal(instruction.programId.toBase58(), MEMO_PROGRAM_ID.toBase58());
  assert.equal(new TextDecoder().decode(instruction.data), 'TheLilyPad:v1:launchpad:deploy_collection:collection=test');
});

test('memo encoding supports unicode without a global Buffer', () => {
  const previous = globalThis.Buffer;
  try {
    globalThis.Buffer = undefined;
    assert.equal(new TextDecoder().decode(createMemoInstruction('TheLilyPad:v1:mint:nft:art=🐸').data), 'TheLilyPad:v1:mint:nft:art=🐸');
  } finally {
    globalThis.Buffer = previous;
  }
});
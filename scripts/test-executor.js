'use strict';
// Deterministic executor policy tests (Day-4, no network).
const assert = require('assert');
const { actionForVerdict, buildActionMemo, PAPER_ALLOCATION_LAMPORTS } = require('../src/lib/executor');
const { pairTimeline } = require('../src/lib/dashboard');

let n = 0;
const ok = (name) => { n++; console.log('ok -', name); };

assert.strictEqual(actionForVerdict('WATCH'), 'paper_allocation'); ok('WATCH -> paper_allocation');
assert.strictEqual(actionForVerdict('SKIP'), 'no_trade'); ok('SKIP -> no_trade');
assert.strictEqual(actionForVerdict('INSUFFICIENT_DATA'), 'no_trade_insufficient_data'); ok('INSUFFICIENT_DATA -> no_trade_insufficient_data');

const receipt = { seq: 8, sig: 'DECISIONSIG', slot: 100 };
const watch = buildActionMemo({ symbol: 'ABC', score: { verdict: 'WATCH', score: 77 } }, receipt);
assert.strictEqual(watch.memo.decisionSig, 'DECISIONSIG');
assert.strictEqual(watch.memo.lamports, PAPER_ALLOCATION_LAMPORTS);
assert.ok(Buffer.byteLength(watch.text) <= 900); ok('WATCH action memo references decision + allocation, fits 900B');

const skip = buildActionMemo({ symbol: 'XYZ', score: { verdict: 'SKIP', score: 17 } }, receipt);
assert.strictEqual(skip.memo.lamports, 0); ok('SKIP action memo: 0 lamports, still recorded');

// Dashboard pairing: proven / pre-executor / VIOLATED.
const entries = [
  { sig: 'D1', slot: 10, memo: { kind: 'decision', seq: 1 } },
  { sig: 'D2', slot: 20, memo: { kind: 'decision', seq: 2 } },
  { sig: 'A2', slot: 25, memo: { kind: 'action', seq: 2, decisionSig: 'D2' } },
  { sig: 'D3', slot: 30, memo: { kind: 'decision', seq: 3 } },
  { sig: 'A3', slot: 29, memo: { kind: 'action', seq: 3, decisionSig: 'D3' } },
];
const pairs = pairTimeline(entries);
assert.deepStrictEqual(pairs.map((p) => p.order), ['pre-executor', 'proven', 'VIOLATED']);
ok('pairTimeline: pre-executor / proven / VIOLATED distinguished');

console.log(`ALL OK (${n} checks)`);

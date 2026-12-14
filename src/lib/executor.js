'use strict';
// Devnet executor (Day-4) — the "act" half of log-first, act-second.
//
// After a decision is logged onchain AND the brief/memo is published,
// the executor records the resulting action as a SECOND Solana tx that
// references the decision tx signature. The dashboard can then prove
// from chain data alone: decision slot < action slot, every time.
//
// Policy (no real funds, devnet only):
//   WATCH -> paper allocation: SystemProgram transfer of 0.001 SOL to
//            self (visible onchain, net cost = fee) + action memo.
//   SKIP / INSUFFICIENT_DATA -> action memo only, action=no_trade.
//            Recording the no-trade matters: silence is not auditable.
const { Transaction, SystemProgram } = require('@solana/web3.js');
const { buildMemoInstruction, confirmByPolling } = require('./solana-log');

const PAPER_ALLOCATION_LAMPORTS = 1000000; // 0.001 SOL, devnet paper trade

function actionForVerdict(verdict) {
  if (verdict === 'WATCH') return 'paper_allocation';
  if (verdict === 'SKIP') return 'no_trade';
  return 'no_trade_insufficient_data';
}

function buildActionMemo(decision, receipt) {
  const memo = {
    app: 'sentinel-solana',
    kind: 'action',
    seq: receipt.seq,
    ts: new Date().toISOString(),
    decisionSig: receipt.sig,
    decisionSlot: receipt.slot,
    action: actionForVerdict(decision.score.verdict),
    verdict: decision.score.verdict,
    score: decision.score.score,
    sym: decision.symbol || null,
    lamports: actionForVerdict(decision.score.verdict) === 'paper_allocation'
      ? PAPER_ALLOCATION_LAMPORTS : 0,
  };
  const text = JSON.stringify(memo);
  if (Buffer.byteLength(text, 'utf8') > 900) throw new Error('action memo exceeds 900 bytes');
  return { memo, text };
}

// Execute + record the action onchain. Must only be called AFTER
// logDecision() returned a confirmed receipt and the brief is written.
// Returns { action, sig, slot, confirmationStatus, lamports }.
async function executeAction(conn, keypair, decision, receipt) {
  const { memo, text } = buildActionMemo(decision, receipt);
  const tx = new Transaction().add(buildMemoInstruction(text));
  if (memo.action === 'paper_allocation') {
    tx.add(SystemProgram.transfer({
      fromPubkey: keypair.publicKey,
      toPubkey: keypair.publicKey, // self: paper position, devnet only
      lamports: PAPER_ALLOCATION_LAMPORTS,
    }));
  }
  const sig = await conn.sendTransaction(tx, [keypair]);
  const status = await confirmByPolling(conn, sig);
  if (!(status.slot > receipt.slot)) {
    throw new Error(`action slot ${status.slot} not after decision slot ${receipt.slot}`);
  }
  return {
    action: memo.action, sig, slot: status.slot,
    confirmationStatus: status.confirmationStatus, lamports: memo.lamports,
  };
}

module.exports = { PAPER_ALLOCATION_LAMPORTS, actionForVerdict, buildActionMemo, executeAction };

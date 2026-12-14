'use strict';
// Solana decision-log layer (devnet, Memo Program).
// Day 1: smoke-tested memo write + RPC readback (scripts/smoke-solana.js).
// Day 2: full log-first writer — every agent decision is written onchain
// BEFORE the agent acts, and the receipt is mirrored locally for the
// dashboard. Confirmation uses HTTP polling of getSignatureStatuses
// (public devnet RPC websockets are flaky; see BUILD-LOG Day-1).
const fs = require('fs');
const path = require('path');
const { TransactionInstruction, PublicKey } = require('@solana/web3.js');

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

// Memo must stay well under the ~1232-byte Solana tx size limit.
const MAX_MEMO_BYTES = 900;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildMemoInstruction(text) {
  return new TransactionInstruction({
    keys: [],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(text, 'utf8'),
  });
}

// Poll getSignatureStatuses (HTTP) until finalized/confirmed or timeout.
async function confirmByPolling(conn, sig, { timeoutMs = 60000, intervalMs = 2000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const res = await conn.getSignatureStatuses([sig]);
    const st = res && res.value && res.value[0];
    if (st) {
      last = st;
      if (st.err) throw new Error('tx failed onchain: ' + JSON.stringify(st.err));
      if (st.confirmationStatus === 'finalized' || st.confirmationStatus === 'confirmed') {
        return st;
      }
    }
    await sleep(intervalMs);
  }
  throw new Error('confirmation timeout after ' + timeoutMs + 'ms; last status: ' + JSON.stringify(last));
}

// Decode memo instruction data whatever format the RPC returns:
// Buffer (web3.js modern), string base58 (raw JSON RPC), or base64.
function decodeMemoData(data) {
  if (!data) return null;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (typeof data === 'string') {
    try {
      const bs58 = require('bs58');
      return Buffer.from(bs58.decode(data)).toString('utf8');
    } catch { /* not base58, try base64 */ }
    try { return Buffer.from(data, 'base64').toString('utf8'); } catch { return null; }
  }
  if (Array.isArray(data)) return Buffer.from(data).toString('utf8');
  return null;
}

// Send one memo tx and confirm it. Returns { sig, slot, confirmationStatus }.
async function sendMemo(conn, keypair, text) {
  const { Transaction } = require('@solana/web3.js');
  const tx = new Transaction().add(buildMemoInstruction(text));
  const sig = await conn.sendTransaction(tx, [keypair]);
  const status = await confirmByPolling(conn, sig);
  return { sig, slot: status.slot, confirmationStatus: status.confirmationStatus };
}

// Fetch a tx back from the chain and decode its memo instruction.
// Returns the memo string, or null if not found / no memo.
async function readbackMemo(conn, sig) {
  const fetched = await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0 });
  if (!fetched) return null;
  const msg = fetched.transaction.message;
  const instrs = msg.compiledInstructions || msg.instructions || [];
  for (const ix of instrs) {
    const s = decodeMemoData(ix.data);
    if (s && s.includes('sentinel-solana')) return s;
  }
  return null;
}

// Next decision sequence number, from the local decision mirror.
function nextSeq(logPath) {
  if (!fs.existsSync(logPath)) return 1;
  const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean);
  return lines.length + 1;
}

// Pool addresses already decided in earlier ticks (Day-5 dedupe fix:
// without this, every tick re-decided the same top-reserve pool —
// seq 20 and 23 were the same USFF pool). Reads the local mirror;
// the onchain log remains the proof, this is only agent memory.
function decidedPoolAddresses(logPath) {
  const mirror = logPath || path.resolve(__dirname, '..', '..', 'logs', 'decisions.jsonl');
  const out = new Set();
  if (!fs.existsSync(mirror)) return out;
  for (const line of fs.readFileSync(mirror, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const rec = JSON.parse(line);
      const addr = rec && rec.decision && rec.decision.poolAddress;
      if (addr) out.add(addr);
    } catch { /* skip malformed mirror line */ }
  }
  return out;
}

// Compact onchain decision memo: every number in it is copied from a
// CoinGecko response (see src/lib/scout.js). Full detail lives in the
// local mirror, never onchain (tx size limit).
function buildDecisionMemo(decision, seq) {
  const memo = {
    app: 'sentinel-solana',
    kind: 'decision',
    seq,
    ts: new Date().toISOString(),
    pool: decision.poolAddress,
    sym: decision.symbol || null,
    score: decision.score.score,
    verdict: decision.score.verdict,
    reserve: decision.score.components.liquidity != null
      ? Math.round(parseFloat(decision.pool.reserve_in_usd || 0)) : null,
    top10: decision.score.components.holderTop10SumPct ?? null,
    gaps: decision.score.dataGaps.length,
  };
  let text = JSON.stringify(memo);
  // Truncate defensively: drop the symbol first, then the gaps count is
  // already minimal. A memo that still does not fit is a hard error —
  // never silently send a truncated decision.
  if (Buffer.byteLength(text, 'utf8') > MAX_MEMO_BYTES) {
    memo.sym = null;
    text = JSON.stringify(memo);
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_MEMO_BYTES) {
    throw new Error('decision memo exceeds ' + MAX_MEMO_BYTES + ' bytes');
  }
  return text;
}

// Log-first decision writer: writes the decision memo onchain, confirms
// it, verifies the readback matches, THEN appends the full decision to
// the local mirror. The caller must only act after this returns.
// Returns { sig, slot, seq, memoText }.
async function logDecision(conn, keypair, decision, { logPath } = {}) {
  const mirror = logPath || path.resolve(__dirname, '..', '..', 'logs', 'decisions.jsonl');
  const seq = nextSeq(mirror);
  const memoText = buildDecisionMemo(decision, seq);
  const { sig, slot, confirmationStatus } = await sendMemo(conn, keypair, memoText);
  // Verify the chain really holds what we sent before mirroring/acting.
  await sleep(1500);
  const back = await readbackMemo(conn, sig);
  if (back !== memoText) {
    throw new Error('decision readback mismatch for sig ' + sig);
  }
  const record = {
    sig, slot, confirmationStatus, seq,
    decision: {
      poolAddress: decision.poolAddress,
      poolName: decision.pool && decision.pool.name,
      symbol: decision.symbol,
      poolCreatedAt: decision.pool && decision.pool.pool_created_at,
      score: decision.score,
      priceChange24hPct: decision.priceChange24hPct ?? null,
      sources: decision.sources,
    },
  };
  fs.mkdirSync(path.dirname(mirror), { recursive: true });
  fs.appendFileSync(mirror, JSON.stringify(record) + '\n');
  return { sig, slot, seq, memoText };
}

module.exports = {
  buildMemoInstruction,
  MEMO_PROGRAM_ID,
  confirmByPolling,
  decodeMemoData,
  sendMemo,
  readbackMemo,
  nextSeq,
  decidedPoolAddresses,
  buildDecisionMemo,
  logDecision,
};

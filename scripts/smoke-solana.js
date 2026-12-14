'use strict';
// Solana devnet smoke test: wallet -> ONE memo tx -> HTTP-poll confirmation -> RPC readback.
// Prints ONLY the public key and the tx signature. Never prints secret keys.
//
// Perbaikan Day-1 (8 Des, dari analisa pola pemenang dossier §4 — Execution):
// konfirmasi TIDAK lagi memakai confirmTransaction berbasis websocket (di RPC
// publik devnet langganan ws-nya flaky: tx yang sudah mendarat dilaporkan
// "not confirmed"). Sekarang polling HTTP getSignatureStatuses sampai
// finalized/confirmed, plus readback memo yang toleran terhadap format data
// (Buffer / base58 / base64) dan seq yang naik otomatis dari logs.
require('../src/lib/env');
const fs = require('fs');
const path = require('path');
const { Connection, Keypair, Transaction, LAMPORTS_PER_SOL, clusterApiUrl } = require('@solana/web3.js');
const { buildMemoInstruction } = require('../src/lib/solana-log');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Poll getSignatureStatuses (HTTP) sampai status final/konfirmasi atau timeout.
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

// Decode memo instruction data apa pun format yang dikembalikan RPC:
// Buffer (web3.js modern), string base58 (JSON RPC mentah), atau base64.
function decodeMemoData(data) {
  if (!data) return null;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (typeof data === 'string') {
    try {
      const bs58 = require('bs58');
      return Buffer.from(bs58.decode(data)).toString('utf8');
    } catch { /* bukan base58, coba base64 */ }
    try { return Buffer.from(data, 'base64').toString('utf8'); } catch { return null; }
  }
  if (Array.isArray(data)) return Buffer.from(data).toString('utf8');
  return null;
}

(async () => {
  const kpPath = path.resolve(process.env.SOLANA_KEYPAIR_PATH || './devnet-keypair.json');
  let kp;
  if (fs.existsSync(kpPath)) {
    kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(kpPath, 'utf8'))));
    console.log('keypair: loaded existing');
  } else {
    kp = Keypair.generate();
    fs.writeFileSync(kpPath, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
    console.log('keypair: generated new, saved (mode 600, gitignored)');
  }
  const pub = kp.publicKey.toBase58();
  console.log('public key:', pub);

  const conn = new Connection(process.env.SOLANA_RPC_URL || clusterApiUrl('devnet'), 'confirmed');
  let balance = await conn.getBalance(kp.publicKey);
  console.log('balance (SOL):', balance / LAMPORTS_PER_SOL);

  if (balance < 0.05 * LAMPORTS_PER_SOL) {
    let funded = false;
    for (let i = 1; i <= 3 && !funded; i++) {
      try {
        const sig = await conn.requestAirdrop(kp.publicKey, LAMPORTS_PER_SOL);
        await confirmByPolling(conn, sig, { timeoutMs: 30000 });
        funded = true;
        console.log('airdrop: ok on attempt', i);
      } catch (e) {
        console.log('airdrop attempt', i, 'failed:', e.message.slice(0, 160));
        await sleep(4000);
      }
    }
    balance = await conn.getBalance(kp.publicKey);
    console.log('balance after faucet attempts (SOL):', balance / LAMPORTS_PER_SOL);
    if (!funded && balance < 0.01 * LAMPORTS_PER_SOL) {
      console.error('SMOKE BLOCKED: devnet faucet did not fund the wallet');
      process.exit(2);
    }
  }

  // seq naik otomatis dari log memo lokal (cermin JSONL, gitignored).
  const logPath = path.resolve(__dirname, '..', 'logs', 'smoke-memos.jsonl');
  let seq = 1;
  if (fs.existsSync(logPath)) {
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean);
    seq = lines.length + 1;
  }

  const memoObj = { app: 'sentinel-solana', kind: 'smoke-test', seq, ts: new Date().toISOString(), note: 'day1 devnet memo log smoke test' };
  const memoText = JSON.stringify(memoObj);
  const tx = new Transaction().add(buildMemoInstruction(memoText));
  const sig = await conn.sendTransaction(tx, [kp]);
  const status = await confirmByPolling(conn, sig);
  console.log('memo tx signature:', sig);
  console.log('confirmation status:', status.confirmationStatus, 'slot:', status.slot);

  // Readback: fetch the tx and decode the memo instruction data.
  await sleep(1500);
  const fetched = await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0 });
  if (!fetched) { console.error('READBACK FAILED: tx not found'); process.exit(3); }
  const msg = fetched.transaction.message;
  const instrs = msg.compiledInstructions || msg.instructions || [];
  let decoded = null;
  for (const ix of instrs) {
    const s = decodeMemoData(ix.data);
    if (s && s.includes('sentinel-solana')) decoded = s;
  }
  console.log('readback memo:', decoded);
  console.log('readback match:', decoded === memoText);
  if (decoded !== memoText) { console.error('READBACK MISMATCH'); process.exit(3); }

  // Cermin lokal (JSONL) — bukti urutan log-sebelum-aksi, dipakai dashboard Day-2+.
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, JSON.stringify({ sig, slot: fetched.slot, memo: memoObj }) + '\n');
  console.log('memo log appended:', logPath);
})().catch((e) => { console.error('SMOKE FAILED:', e.message); process.exit(1); });

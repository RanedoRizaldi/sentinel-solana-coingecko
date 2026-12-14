'use strict';
// Day-2 gate test: run ONE agent tick end-to-end (scout -> score ->
// onchain decision log -> brief) with a small pool limit, and verify
// every receipt reads back from the chain.
// Key comes ONLY from the environment; never printed or logged.
process.env.SCOUT_LIMIT = process.env.SCOUT_LIMIT || '2';
const { runTick } = require('../src/agent/index');
const { Connection, clusterApiUrl } = require('@solana/web3.js');
const { readbackMemo } = require('../src/lib/solana-log');

(async () => {
  const out = await runTick({ limit: Number(process.env.SCOUT_LIMIT) });
  if (!out.results.length) {
    console.error('TICK TEST FAILED: no candidates scouted');
    process.exit(1);
  }
  // Independent readback check: every memo must be onchain and parse.
  const conn = new Connection(process.env.SOLANA_RPC_URL || clusterApiUrl('devnet'), 'confirmed');
  for (const r of out.results) {
    const memo = await readbackMemo(conn, r.sig);
    if (!memo) { console.error('TICK TEST FAILED: memo not found onchain for', r.sig); process.exit(1); }
    const parsed = JSON.parse(memo);
    if (parsed.seq !== r.seq || parsed.verdict !== r.verdict || parsed.score !== r.score) {
      console.error('TICK TEST FAILED: readback mismatch for', r.sig);
      process.exit(1);
    }
    if (typeof r.score !== 'number' && r.score !== null) {
      console.error('TICK TEST FAILED: score not a number/null for', r.sig);
      process.exit(1);
    }
  }
  console.log(JSON.stringify(out, null, 2));
  console.log('AGENT TICK TEST: ALL OK (' + out.results.length + ' decisions logged onchain, readback verified)');
})().catch((e) => { console.error('TICK TEST FAILED:', e.message); process.exit(1); });

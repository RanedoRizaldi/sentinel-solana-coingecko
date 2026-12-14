'use strict';
// Sentinel Solana — agent tick (Day-2).
// One tick: scout newest Solana pools via CoinGecko -> score each ->
// LOG the decision onchain (Solana memo, devnet) BEFORE acting ->
// only then write the due-diligence brief locally (the "act").
// The onchain receipt (signature) is the proof that log came first.
//
// Run:  COINGECKO_API_KEY=... node src/agent/index.js          (one tick)
//       COINGECKO_API_KEY=... node src/agent/index.js --loop   (autonomous)
// Loop flags: --interval=SECONDS (default TICK_SECONDS, 300),
//             --max-ticks=N (default 0 = until Ctrl-C / SIGTERM),
//             --limit=N (pools per tick, default SCOUT_LIMIT, 3).
// Env:   SCOUT_LIMIT, TICK_SECONDS, SOLANA_RPC_URL, SOLANA_KEYPAIR_PATH.
// Prints only public data (pool names, scores, signatures). No secrets.
const fs = require('fs');
const path = require('path');
const { Connection, Keypair, clusterApiUrl } = require('@solana/web3.js');
const { scoutOnce } = require('../lib/scout');
const { logDecision, decidedPoolAddresses } = require('../lib/solana-log');
const { renderMemo } = require('../lib/memo');
const { executeAction } = require('../lib/executor');
const { runLoop } = require('../lib/loop');
const config = require('./config');

function loadKeypair() {
  const kpPath = path.resolve(process.env.SOLANA_KEYPAIR_PATH || config.keypairPath);
  if (!fs.existsSync(kpPath)) {
    throw new Error('devnet keypair not found at ' + kpPath + ' — run scripts/smoke-solana.js first');
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(kpPath, 'utf8'))));
}

async function runTick({ limit } = {}) {
  const conn = new Connection(process.env.SOLANA_RPC_URL || config.rpcUrl || clusterApiUrl('devnet'), 'confirmed');
  const kp = loadKeypair();
  const { LAMPORTS_PER_SOL } = require('@solana/web3.js');
  const balance = await conn.getBalance(kp.publicKey);
  if (balance < 0.01 * LAMPORTS_PER_SOL) {
    throw new Error('devnet wallet balance too low: ' + (balance / LAMPORTS_PER_SOL) + ' SOL — fund it at https://faucet.solana.com');
  }

  const alreadyDecided = decidedPoolAddresses();
  const candidates = await scoutOnce(limit, { excludePoolAddresses: alreadyDecided });
  const results = [];
  for (const c of candidates) {
    // LOG FIRST: decision memo onchain, readback-verified.
    const receipt = await logDecision(conn, kp, c);
    // ACT SECOND: only after the onchain receipt exists, write the brief
    // (JSON) and the human-readable due-diligence memo (Day-3).
    const briefPath = path.resolve(__dirname, '..', '..', 'logs', 'briefs', `decision-${receipt.seq}.json`);
    fs.mkdirSync(path.dirname(briefPath), { recursive: true });
    fs.writeFileSync(briefPath, JSON.stringify({
      seq: receipt.seq,
      sig: receipt.sig,
      slot: receipt.slot,
      pool: c.pool,
      symbol: c.symbol,
      score: c.score,
      priceChange24hPct: c.priceChange24hPct,
      sources: c.sources,
      briefedAt: new Date().toISOString(),
    }, null, 2));
    const memoPath = path.resolve(__dirname, '..', '..', 'logs', 'briefs', `decision-${receipt.seq}.md`);
    fs.writeFileSync(memoPath, renderMemo(c, receipt));
    // ACT RECORDED (Day-4): second onchain tx referencing the decision
    // sig — WATCH = devnet paper allocation, SKIP = auditable no-trade.
    const action = await executeAction(conn, kp, c, receipt);
    const brief = JSON.parse(fs.readFileSync(briefPath, 'utf8'));
    brief.action = action;
    fs.writeFileSync(briefPath, JSON.stringify(brief, null, 2));
    results.push({
      seq: receipt.seq,
      sig: receipt.sig,
      action,
      pool: c.pool.name,
      symbol: c.symbol,
      score: c.score.score,
      verdict: c.score.verdict,
      verdictReason: c.score.verdictReason,
      flags: c.score.flags,
      priceChange24hPct: c.priceChange24hPct,
      dataGaps: c.score.dataGaps,
      brief: briefPath,
      memo: memoPath,
    });
  }
  return { wallet: kp.publicKey.toBase58(), balanceSol: balance / LAMPORTS_PER_SOL, alreadyDecidedPools: alreadyDecided.size, results };
}

function parseArgs(argv) {
  const args = { loop: false, intervalSeconds: null, maxTicks: 0, limit: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const [flag, inline] = a.split('=');
    const value = inline != null ? inline : argv[i + 1];
    if (a === '--loop') args.loop = true;
    else if (flag === '--interval') { args.intervalSeconds = Number(value); if (inline == null) i++; }
    else if (flag === '--max-ticks') { args.maxTicks = Number(value); if (inline == null) i++; }
    else if (flag === '--limit') { args.limit = Number(value); if (inline == null) i++; }
    else throw new Error('unknown argument: ' + a);
  }
  if (args.intervalSeconds != null && !(args.intervalSeconds > 0)) throw new Error('--interval must be > 0 seconds');
  if (!(args.maxTicks >= 0)) throw new Error('--max-ticks must be >= 0');
  if (args.limit != null && !(args.limit > 0)) throw new Error('--limit must be > 0');
  return args;
}

async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const limit = args.limit != null ? args.limit : Number(process.env.SCOUT_LIMIT || 3);
  if (!args.loop) {
    const out = await runTick({ limit });
    console.log(JSON.stringify(out, null, 2));
    console.log('TICK OK');
    return out;
  }
  const intervalSeconds = args.intervalSeconds != null ? args.intervalSeconds : config.tickSeconds;
  let stop = false;
  const requestStop = () => { stop = true; console.log('stop requested — finishing current tick, then exiting'); };
  process.on('SIGINT', requestStop);
  process.on('SIGTERM', requestStop);
  console.log(`LOOP START interval=${intervalSeconds}s limit=${limit} maxTicks=${args.maxTicks || 'unlimited'}`);
  const stats = await runLoop({
    tickFn: () => runTick({ limit }),
    intervalMs: intervalSeconds * 1000,
    maxTicks: args.maxTicks,
    shouldStop: () => stop,
    onEvent: (ev) => {
      if (ev.type === 'tick_ok') {
        const seqs = (ev.out.results || []).map((r) => `#${r.seq} ${r.pool} ${r.verdict} ${r.score}`).join('; ') || 'no fresh pools';
        console.log(`[tick ${ev.tick}] OK — ${seqs}`);
      } else if (ev.type === 'tick_failed') {
        console.error(`[tick ${ev.tick}] FAILED — ${ev.error} (loop continues with backoff)`);
      } else if (ev.type === 'waiting') {
        console.log(`[tick ${ev.tick}] next tick in ${Math.round(ev.waitMs / 1000)}s`);
      }
    },
  });
  console.log('LOOP DONE ' + JSON.stringify(stats));
  return stats;
}

if (require.main === module) {
  main().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
}

module.exports = { runTick, parseArgs, main };

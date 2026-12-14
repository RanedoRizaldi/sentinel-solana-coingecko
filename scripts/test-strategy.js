'use strict';
// Strategy + memo tests (Day-3) — deterministic, no network, no secrets.
// Cases use real numbers seen live on 8-9 Des (Blip top holders) plus
// synthetic edge cases for the flag rules in src/lib/flags.js.
//
// Run: npm run test:strategy
const assert = require('assert');
const { scorePool } = require('../src/lib/scorer');
const { renderMemo } = require('../src/lib/memo');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('OK  ' + name);
}

// Fresh pool, ~10 min old, reserve $50,000, no holder data yet.
// Liquidity-only score: log10(50000)=4.70 -> 57. No RED flags (holders
// unknown, not zero). AMBER fresh_unverified expected.
check('fresh pool: liquidity-only score, AMBER fresh_unverified, no RED', () => {
  const r = scorePool({
    pool: { reserve_in_usd: '50000', pool_created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString() },
    tokenInfo: { fdv_usd: '120000', market_cap_usd: '120000', volume_usd: '8000' },
    topHolders: [],
    priceChange24hPct: null,
  });
  assert.strictEqual(r.score, 57, 'score ' + r.score);
  assert.strictEqual(r.verdict, 'SKIP', 'verdict ' + r.verdict);
  assert.strictEqual(r.flags.filter((f) => f.severity === 'RED').length, 0);
  assert.ok(r.flags.some((f) => f.code === 'fresh_unverified'));
  assert.ok(r.dataGaps.some((g) => g.includes('top_holders unindexed')));
});

// Established token (Blip numbers, live 8 Des): top1 9.32%, top-10
// 23.52%, reserve $50,000, 24h +20% -> WATCH, no flags.
check('established token: WATCH, zero flags', () => {
  const holders = [{ percentage: '9.32' }];
  for (let i = 0; i < 9; i++) holders.push({ percentage: '1.58' }); // sums 23.54
  const r = scorePool({
    pool: { reserve_in_usd: '50000', pool_created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString() },
    tokenInfo: { fdv_usd: '900000', market_cap_usd: '900000', volume_usd: '120000' },
    topHolders: holders,
    priceChange24hPct: 20,
  });
  assert.ok(r.score >= 60, 'score ' + r.score);
  assert.strictEqual(r.verdict, 'WATCH');
  assert.strictEqual(r.flags.length, 0, 'flags: ' + JSON.stringify(r.flags));
});

// Same token, but top-1 holder at 45%: score still >= 60, yet the RED
// flag must force SKIP. A high score must never outrank a risk signal.
check('top1 45%: RED top1_dominant forces SKIP despite high score', () => {
  const holders = [{ percentage: '45' }];
  for (let i = 0; i < 9; i++) holders.push({ percentage: '1' }); // top-10 54% -> also RED
  const r = scorePool({
    pool: { reserve_in_usd: '500000', pool_created_at: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString() },
    tokenInfo: { fdv_usd: '2000000', market_cap_usd: '2000000', volume_usd: '300000' },
    topHolders: holders,
    priceChange24hPct: 15,
  });
  assert.ok(r.score >= 60, 'score ' + r.score);
  assert.strictEqual(r.verdict, 'SKIP', 'verdict ' + r.verdict);
  assert.ok(r.flags.some((f) => f.code === 'top1_dominant' && f.severity === 'RED'));
  assert.ok(r.flags.some((f) => f.code === 'top10_concentrated' && f.severity === 'RED'));
  assert.ok(r.verdictReason.includes('RED security flag'));
});

// Healthy distribution but a +800% 24h move: RED price_extreme_move.
check('24h +800%: RED price_extreme_move forces SKIP', () => {
  const holders = [{ percentage: '5' }];
  for (let i = 0; i < 9; i++) holders.push({ percentage: '1' });
  const r = scorePool({
    pool: { reserve_in_usd: '200000', pool_created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString() },
    tokenInfo: { fdv_usd: '1500000', market_cap_usd: '1500000', volume_usd: '900000' },
    topHolders: holders,
    priceChange24hPct: 800,
  });
  assert.ok(r.score >= 60, 'score ' + r.score);
  assert.strictEqual(r.verdict, 'SKIP');
  assert.ok(r.flags.some((f) => f.code === 'price_extreme_move' && f.severity === 'RED'));
});

// Thin liquidity: reserve $1,500 passes the $1,000 filter floor but is
// flagged AMBER; verdict follows the score alone (no RED).
check('reserve $1,500: AMBER liquidity_thin, verdict follows score', () => {
  const r = scorePool({
    pool: { reserve_in_usd: '1500', pool_created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString() },
    tokenInfo: { fdv_usd: '3000', market_cap_usd: '3000', volume_usd: '200' },
    topHolders: [],
    priceChange24hPct: null,
  });
  assert.ok(r.flags.some((f) => f.code === 'liquidity_thin' && f.severity === 'AMBER'));
  assert.strictEqual(r.verdict, 'SKIP'); // liquidity sub-score ~6
});

// No data at all: INSUFFICIENT_DATA, no crash.
check('no data: INSUFFICIENT_DATA', () => {
  const r = scorePool({ pool: {}, tokenInfo: null, topHolders: [] });
  assert.strictEqual(r.score, null);
  assert.strictEqual(r.verdict, 'INSUFFICIENT_DATA');
  assert.strictEqual(r.flags.length, 0);
});

// Memo render: every grounded number appears with its source, flags and
// gaps are listed, and the onchain receipt is attached.
check('memo render: numbers + sources + flags + gaps + receipt', () => {
  const candidate = {
    poolAddress: 'POOLADDR',
    pool: { name: 'Blip / SOL', baseTokenAddress: 'TOKENADDR', reserve_in_usd: '50000', pool_created_at: '2026-12-08T00:00:00Z' },
    symbol: 'Blip',
    priceChange24hPct: 20,
    ohlcvCandles: 7,
    score: scorePool({
      pool: { reserve_in_usd: '50000', pool_created_at: '2026-12-08T00:00:00Z' },
      tokenInfo: { fdv_usd: '900000', market_cap_usd: '900000', volume_usd: '120000' },
      topHolders: [{ percentage: '45' }],
      priceChange24hPct: 20,
    }),
    sources: {
      megafilter: 'onchain/pools/megafilter (solana, 24h, reserve>=1000)',
      tokenInfo: 'onchain/networks/solana/tokens/{address}',
      topHolders: 'onchain/networks/solana/tokens/{address}/top_holders',
      ohlcv: 'onchain/networks/solana/pools/{address}/ohlcv/hour',
    },
  };
  const md = renderMemo(candidate, { seq: 99, sig: 'SIG99', slot: 12345 });
  assert.ok(md.includes('Blip / SOL'));
  assert.ok(md.includes('**SKIP**'), 'verdict line');
  assert.ok(md.includes('top1_dominant'), 'flag listed');
  assert.ok(md.includes('megafilter'), 'source cited');
  assert.ok(md.includes('top_holders'), 'source cited');
  assert.ok(md.includes('ohlcv'), 'source cited');
  assert.ok(md.includes('7 hourly candle(s)'), 'actual candle count, not a canned 24');
  assert.ok(md.includes('SIG99'), 'receipt attached');
  assert.ok(md.includes('explorer.solana.com/tx/SIG99?cluster=devnet'));
  assert.ok(md.includes('What could not be verified'));
  assert.ok(md.includes('$50,000'), 'reserve formatted');
});

console.log(`\ntest:strategy — ${passed} checks passed`);

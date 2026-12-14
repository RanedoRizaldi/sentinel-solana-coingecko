'use strict';
// Self-test for src/lib/scorer.js using REAL numbers observed live 8 Des 2026:
// - Blip (established, trending pool): top1 9.32% (LP), top-10 sum 23.52%.
// - zazu (megafilter, ~2 min old): reserve $2,493.09, fdv $4,608.36, no holders.
// - NUT (megafilter, ~1 h old): reserve $3,836.99, no holders.
const { scorePool } = require('../src/lib/scorer');

function assert(cond, msg) {
  if (!cond) { console.error('SCORER TEST FAILED:', msg); process.exit(1); }
  console.log('ok -', msg);
}

const now = Date.parse('2026-12-08T06:47:00Z');

// 1) Established token with healthy liquidity + Blip holder numbers:
// reserve $150k -> liquidity 72; holder top-10 23.52% -> 83.
// Weighted: 72*0.6 + 83*0.4 = 76 -> WATCH.
const blip = scorePool({
  pool: { reserve_in_usd: '150000', pool_created_at: '2026-12-08T05:45:58Z' },
  tokenInfo: { fdv_usd: '4608.363012', market_cap_usd: '4600', volume_usd: '12000' },
  topHolders: [
    { rank: 1, percentage: '9.3213' },
    { rank: 2, percentage: '3.1' }, { rank: 3, percentage: '2.5' },
    { rank: 4, percentage: '2.2' }, { rank: 5, percentage: '1.8' },
    { rank: 6, percentage: '1.4' }, { rank: 7, percentage: '1.1' },
    { rank: 8, percentage: '0.9' }, { rank: 9, percentage: '0.7' },
    { rank: 10, percentage: '0.5' },
  ],
  nowMs: now,
});
console.log(JSON.stringify({ case: 'blip-established', result: blip }, null, 2));
assert(blip.components.holderConcentration != null, 'established token has holder score');
assert(Math.abs(blip.components.holderTop10SumPct - 23.52) < 0.01, 'top-10 sum = 23.52%');
assert(!blip.dataGaps.some((g) => g.includes('top_holders')), 'no holder gap for established token');
assert(blip.score != null && blip.verdict === 'WATCH', 'healthy established token scores + WATCH verdict');

// 1b) Same holder profile, but the REAL observed micro-liquidity ($3,837
// reserve, NUT pool): liquidity 19 -> weighted score 45 -> SKIP. The scorer
// must not hand WATCH to a tiny pool just because holders look fine.
const micro = scorePool({
  pool: { reserve_in_usd: '3836.9952', pool_created_at: '2026-12-08T05:45:58Z' },
  tokenInfo: { fdv_usd: '4608.363012' },
  topHolders: [
    { rank: 1, percentage: '9.3213' }, { rank: 2, percentage: '3.1' },
    { rank: 3, percentage: '2.5' }, { rank: 4, percentage: '2.2' },
    { rank: 5, percentage: '1.8' }, { rank: 6, percentage: '1.4' },
    { rank: 7, percentage: '1.1' }, { rank: 8, percentage: '0.9' },
    { rank: 9, percentage: '0.7' }, { rank: 10, percentage: '0.5' },
  ],
  nowMs: now,
});
console.log(JSON.stringify({ case: 'micro-liquidity-real', result: micro }, null, 2));
assert(micro.score === 45 && micro.verdict === 'SKIP', 'micro-liquidity pool scores 45 -> SKIP');

// 2) Fresh token (zazu): empty holders = UNKNOWN, never scored as 0 concentration.
const zazu = scorePool({
  pool: { reserve_in_usd: '2493.0926', pool_created_at: '2026-12-08T06:44:54Z' },
  tokenInfo: { fdv_usd: '4608.363012' },
  topHolders: [],
  nowMs: now,
});
console.log(JSON.stringify({ case: 'zazu-fresh', result: zazu }, null, 2));
assert(zazu.components.holderConcentration == null, 'fresh token holder score is null (unknown)');
assert(zazu.dataGaps.some((g) => g.includes('top_holders unindexed')), 'fresh token gap listed');
assert(zazu.score != null, 'score still computable from liquidity alone (renormalized)');
assert(zazu.score === zazu.components.liquidity, 'score == liquidity when holder unknown (weight renormalized)');

// 3) Edge: no reserve, no data at all.
const empty = scorePool({ pool: {}, tokenInfo: null, topHolders: [], nowMs: now });
console.log(JSON.stringify({ case: 'empty', result: empty }, null, 2));
assert(empty.score == null && empty.verdict === 'INSUFFICIENT_DATA', 'no data -> INSUFFICIENT_DATA, no crash');
assert(empty.dataGaps.length >= 3, 'all gaps listed');

console.log('SCORER TESTS: ALL OK');

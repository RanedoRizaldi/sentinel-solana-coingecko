'use strict';
// Scout scorer — pure functions, no I/O, no secrets.
//
// DATA CONTRACT (verified live 8 Des 2026, scripts/test-analyst-endpoints.js
// + probe-holder-coverage.js + probe-top-holders-established.js):
// - Megafilter (Analyst): 200, returns reserve_in_usd, fdv_usd,
//   pool_created_at. `gt_score` was NOT present in live responses —
//   treated as optional, never required.
// - Token Info: 200, returns price_usd, fdv_usd, market_cap_usd,
//   volume_usd, total_reserve_in_usd. The documented `holders` object
//   was ABSENT in every live response — never read from Token Info.
// - Top holders (Analyst, beta): 200 + real rows for established tokens
//   (Blip: 10 rows, top1 9.32% LP, top-10 sum 23.52%). For fresh pools
//   (<~1h old) it returns 200 with 0 rows — data NOT YET INDEXED.
//   That state is `unknown`, never 0: a missing concentration reading
//   must not be scored as "perfectly distributed".
//
// Scoring (Day-3 plan, dossier §7): liquidity + holder concentration.
// Weights renormalize when a component is unknown, and every gap is
// listed in `dataGaps` so the memo states what it could not verify.

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Liquidity: log scale, $1k -> 0, $1M -> 100.
function liquidityScore(reserveUsd) {
  if (reserveUsd == null || !(reserveUsd > 0)) return null;
  return Math.round(clamp((Math.log10(reserveUsd) - 3) / 3, 0, 1) * 100);
}

// Holder concentration: top-10 combined share, lower is better.
// 10% -> 100, 90% -> 0. Null when holder data is unknown.
function holderScore(top10SumPct) {
  if (top10SumPct == null) return null;
  return Math.round(clamp((90 - top10SumPct) / 80, 0, 1) * 100);
}

function ageHours(poolCreatedAt, nowMs) {
  if (!poolCreatedAt) return null;
  const t = Date.parse(poolCreatedAt);
  if (Number.isNaN(t)) return null;
  return (nowMs - t) / 3_600_000;
}

// pool: megafilter attributes; tokenInfo: token-info attributes (may be null);
// topHolders: array of holder rows from top_holders (may be [] = unindexed);
// priceChange24hPct: 24h change from OHLCV (null when no candles yet).
function scorePool({ pool, tokenInfo, topHolders, priceChange24hPct = null, nowMs = Date.now() }) {
  const dataGaps = [];
  const components = {};

  const reserve = pool && pool.reserve_in_usd != null
    ? parseFloat(pool.reserve_in_usd) : null;
  components.reserveUsd = reserve;
  components.liquidity = liquidityScore(reserve);
  if (components.liquidity == null) dataGaps.push('reserve_in_usd missing');

  let top10Sum = null;
  if (Array.isArray(topHolders) && topHolders.length > 0) {
    top10Sum = topHolders.reduce((s, r) => s + parseFloat(r.percentage || 0), 0);
    components.holderTop1Pct = parseFloat(topHolders[0].percentage || 0);
  } else {
    dataGaps.push('top_holders unindexed (fresh token or beta gap)');
  }
  components.holderConcentration = holderScore(top10Sum);
  if (top10Sum != null) components.holderTop10SumPct = Math.round(top10Sum * 100) / 100;

  const age = ageHours(pool && pool.pool_created_at, nowMs);
  components.ageHours = age == null ? null : Math.round(age * 100) / 100;
  if (age == null) dataGaps.push('pool_created_at missing');

  if (tokenInfo) {
    components.fdvUsd = tokenInfo.fdv_usd != null ? parseFloat(tokenInfo.fdv_usd) : null;
    components.marketCapUsd = tokenInfo.market_cap_usd != null ? parseFloat(tokenInfo.market_cap_usd) : null;
    components.volumeUsd = tokenInfo.volume_usd != null ? parseFloat(tokenInfo.volume_usd) : null;
  } else {
    dataGaps.push('token_info unavailable');
  }

  components.priceChange24hPct = priceChange24hPct;

  // Day-3: security flags (src/lib/flags.js). A RED flag blocks WATCH:
  // a concrete risk signal outranks a high score.
  const { evaluateFlags, hasRedFlag } = require('./flags');
  const flags = evaluateFlags({ components, priceChange24hPct, dataGaps });

  // Weighted score over AVAILABLE scored components only.
  const weights = { liquidity: 0.6, holderConcentration: 0.4 };
  let wSum = 0;
  let acc = 0;
  for (const [k, w] of Object.entries(weights)) {
    if (components[k] != null) { acc += components[k] * w; wSum += w; }
  }
  // Day-4 honesty cap: with holder concentration unverified, liquidity
  // alone must not produce a near-perfect score (live seq 14-16 scored
  // 100 on migrated mega-pools). Cap at 75 until holders are indexed.
  let score = wSum > 0 ? Math.round(acc / wSum) : null;
  if (score != null && components.holderConcentration == null && score > 75) score = 75;

  let verdict;
  let verdictReason;
  if (score == null) {
    verdict = 'INSUFFICIENT_DATA';
    verdictReason = 'no scored component available';
  } else if (hasRedFlag(flags)) {
    verdict = 'SKIP';
    verdictReason = 'RED security flag: ' + flags.filter((f) => f.severity === 'RED').map((f) => f.code).join(', ');
  } else if (score >= 60) {
    verdict = 'WATCH';
    verdictReason = flags.length > 0 ? 'score >= 60 with ' + flags.length + ' AMBER flag(s)' : 'score >= 60, no flags';
  } else {
    verdict = 'SKIP';
    verdictReason = 'score ' + score + ' < 60';
  }

  return {
    score,
    verdict,
    verdictReason,
    flags,
    components,
    dataGaps,
  };
}

module.exports = { scorePool, liquidityScore, holderScore, ageHours };

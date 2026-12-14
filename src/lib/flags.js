'use strict';
// Security flags for the scout — pure functions, no I/O, no secrets.
//
// Day-3 (dossier §7): strategy rules add a third scoring pillar next to
// liquidity and holder concentration: SECURITY FLAGS. Every flag is
// derived ONLY from fields verified live in CoinGecko responses
// (see src/lib/scorer.js data contract). A flag never invents data:
// when the underlying field is unknown, the flag is simply not raised
// and the gap is already recorded in `dataGaps`.
//
// Severity:
// - RED   — blocks a WATCH verdict outright (verdict forced to SKIP).
//           A high score must never outrank a concrete risk signal.
// - AMBER — recorded on the memo; verdict unchanged, but a WATCH with
//           AMBER flags is a watch-with-caution, not a clean pass.
//
// Thresholds (documented, tunable in one place):
// - top1 > 30%            -> single holder can dump the pool.
// - top10 sum > 50%       -> majority of supply in ten wallets.
// - |24h price change| > 500% or < -90% -> pump/dump signature.
// - reserve < $2,000      -> thin liquidity (exit risk); filter floor
//   is $1,000, so $1,000-$2,000 passes the filter but is flagged.
// - FDV / reserve > 100   -> valuation stretched vs real liquidity.
// - age < 1h + holders unindexed -> distribution cannot be verified yet.

const THRESHOLDS = {
  top1RedPct: 30,
  top10RedPct: 50,
  priceMoveRedPct: 500,
  priceCrashRedPct: -90,
  thinReserveAmberUsd: 2000,
  fdvReserveAmberRatio: 100,
  freshAgeHours: 1,
};

function evaluateFlags({ components, priceChange24hPct, dataGaps }) {
  const flags = [];
  const c = components || {};
  const hasGap = (g) => (dataGaps || []).some((d) => d.includes(g));

  if (c.holderTop1Pct != null && c.holderTop1Pct > THRESHOLDS.top1RedPct) {
    flags.push({
      code: 'top1_dominant', severity: 'RED',
      detail: `top holder ${c.holderTop1Pct}% > ${THRESHOLDS.top1RedPct}% threshold`,
      value: c.holderTop1Pct,
    });
  }
  if (c.holderTop10SumPct != null && c.holderTop10SumPct > THRESHOLDS.top10RedPct) {
    flags.push({
      code: 'top10_concentrated', severity: 'RED',
      detail: `top-10 holders ${c.holderTop10SumPct}% > ${THRESHOLDS.top10RedPct}% threshold`,
      value: c.holderTop10SumPct,
    });
  }
  if (priceChange24hPct != null) {
    if (priceChange24hPct > THRESHOLDS.priceMoveRedPct || priceChange24hPct < THRESHOLDS.priceCrashRedPct) {
      flags.push({
        code: 'price_extreme_move', severity: 'RED',
        detail: `24h price change ${priceChange24hPct}% outside [${THRESHOLDS.priceCrashRedPct}%, +${THRESHOLDS.priceMoveRedPct}%]`,
        value: priceChange24hPct,
      });
    }
  }
  // Reserve comes from the megafilter row (scorer stores it raw).
  const reserve = c.reserveUsd != null ? c.reserveUsd : null;
  if (reserve != null && reserve < THRESHOLDS.thinReserveAmberUsd) {
    flags.push({
      code: 'liquidity_thin', severity: 'AMBER',
      detail: `reserve $${Math.round(reserve)} < $${THRESHOLDS.thinReserveAmberUsd} (thin liquidity)`,
      value: Math.round(reserve),
    });
  }
  if (c.fdvUsd != null && reserve != null && reserve > 0
    && c.fdvUsd / reserve > THRESHOLDS.fdvReserveAmberRatio) {
    flags.push({
      code: 'fdv_vs_reserve_high', severity: 'AMBER',
      detail: `FDV $${Math.round(c.fdvUsd)} is ${Math.round(c.fdvUsd / reserve)}x reserve $${Math.round(reserve)}`,
      value: Math.round(c.fdvUsd / reserve),
    });
  }
  if (c.ageHours != null && c.ageHours < THRESHOLDS.freshAgeHours
    && hasGap('top_holders unindexed')) {
    flags.push({
      code: 'fresh_unverified', severity: 'AMBER',
      detail: `pool age ${c.ageHours}h < ${THRESHOLDS.freshAgeHours}h and holder data not yet indexed`,
      value: c.ageHours,
    });
  }
  return flags;
}

function hasRedFlag(flags) {
  return (flags || []).some((f) => f.severity === 'RED');
}

module.exports = { evaluateFlags, hasRedFlag, THRESHOLDS };

'use strict';
// Due-diligence memo writer (Day-3, dossier §7).
// Renders a human-readable memo for one scouted pool. EVERY number in
// the memo is copied from a CoinGecko response and cites the endpoint
// it came from (dossier §4 pattern #3 — grounded); anything the API
// could not provide is listed under "What could not be verified",
// never filled in by guesswork. Pure functions, no I/O, no secrets.
//
// The memo is the "act" that follows the onchain decision log: the
// agent writes the decision to Solana FIRST (src/lib/solana-log.js),
// then publishes this memo locally with the onchain receipt attached.

function fmtUsd(v) {
  if (v == null || Number.isNaN(v)) return 'n/a';
  return '$' + Math.round(v).toLocaleString('en-US');
}

function fmtPct(v, digits = 2) {
  if (v == null || Number.isNaN(v)) return 'n/a';
  return v.toFixed(digits) + '%';
}

function renderMemo(candidate, receipt) {
  const { pool, symbol, score, priceChange24hPct, sources } = candidate;
  const c = score.components;
  const lines = [];
  const stamp = new Date().toISOString();
  const poolName = (pool && pool.name) || 'unknown pool';

  lines.push(`# Due-Diligence Memo — ${poolName}`);
  lines.push('');
  lines.push(`- **Symbol:** ${symbol || 'n/a'}`);
  lines.push(`- **Pool:** \`${candidate.poolAddress || 'n/a'}\``);
  lines.push(`- **Base token:** \`${pool && pool.baseTokenAddress ? pool.baseTokenAddress : 'n/a'}\``);
  lines.push(`- **Pool created:** ${pool && pool.pool_created_at ? pool.pool_created_at : 'n/a'}${c.ageHours != null ? ` (${c.ageHours}h ago)` : ''}`);
  lines.push(`- **Memo written:** ${stamp}`);
  lines.push('');
  lines.push('## Verdict');
  lines.push('');
  lines.push(`**${score.verdict}** — score **${score.score == null ? 'n/a' : score.score + '/100'}**. ${score.verdictReason || ''}`);
  lines.push('');
  lines.push('## Numbers, each traced to its source');
  lines.push('');
  lines.push('| Figure | Value | Source (CoinGecko endpoint) |');
  lines.push('|---|---|---|');
  lines.push(`| Reserve (liquidity) | ${fmtUsd(c.reserveUsd)} | \`${sources.megafilter}\` → reserve_in_usd |`);
  lines.push(`| Liquidity sub-score | ${c.liquidity == null ? 'n/a' : c.liquidity + '/100'} | log scale $1k→$1M on reserve_in_usd |`);
  lines.push(`| Top holder share | ${fmtPct(c.holderTop1Pct)} | \`${sources.topHolders}\` → holders[0].percentage |`);
  lines.push(`| Top-10 holders combined | ${fmtPct(c.holderTop10SumPct)} | \`${sources.topHolders}\` → sum(holders[0..9].percentage) |`);
  lines.push(`| Holder-concentration sub-score | ${c.holderConcentration == null ? 'n/a' : c.holderConcentration + '/100'} | 10% top-10 → 100, 90% → 0 |`);
  lines.push(`| FDV | ${fmtUsd(c.fdvUsd)} | \`${sources.tokenInfo}\` → fdv_usd |`);
  lines.push(`| Market cap | ${fmtUsd(c.marketCapUsd)} | \`${sources.tokenInfo}\` → market_cap_usd |`);
  lines.push(`| 24h volume | ${fmtUsd(c.volumeUsd)} | \`${sources.tokenInfo}\` → volume_usd |`);
  const candleNote = candidate.ohlcvCandles != null ? candidate.ohlcvCandles + ' hourly candle(s), window = pool lifetime up to 24h' : 'no candles';
  lines.push(`| Price change (OHLCV window) | ${priceChange24hPct == null ? 'n/a' : priceChange24hPct + '%'} | \`${sources.ohlcv}\` → first open vs last close (${candleNote}) |`);
  lines.push('');
  lines.push('## Security flags');
  lines.push('');
  if (!score.flags || score.flags.length === 0) {
    lines.push('No flags raised. (Absence of a flag is not proof of safety — see gaps below.)');
  } else {
    for (const f of score.flags) {
      lines.push(`- **${f.severity} \`${f.code}\`** — ${f.detail}`);
    }
  }
  lines.push('');
  lines.push('## What could not be verified');
  lines.push('');
  if (!score.dataGaps || score.dataGaps.length === 0) {
    lines.push('Nothing — every planned data point was available for this pool.');
  } else {
    for (const g of score.dataGaps) lines.push(`- ${g}`);
  }
  lines.push('');
  lines.push('## Onchain decision receipt (log-before-act proof)');
  lines.push('');
  if (receipt) {
    lines.push(`- **Decision seq:** ${receipt.seq}`);
    lines.push(`- **Signature:** \`${receipt.sig}\``);
    lines.push(`- **Slot:** ${receipt.slot}`);
    lines.push(`- **Explorer (devnet):** https://explorer.solana.com/tx/${receipt.sig}?cluster=devnet`);
    lines.push('- This memo was written AFTER the decision above was confirmed onchain. The memo text and the onchain JSON carry the same seq.');
  } else {
    lines.push('No onchain receipt attached (memo rendered without a decision log).');
  }
  lines.push('');
  lines.push('---');
  lines.push('Market and onchain data provided by the CoinGecko API. Scores are the agent\'s own computation from those responses; they are not investment advice.');
  lines.push('');
  return lines.join('\n');
}

module.exports = { renderMemo, fmtUsd, fmtPct };

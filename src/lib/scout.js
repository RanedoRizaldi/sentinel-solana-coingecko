'use strict';
// CoinGecko data layer for the scout (Day-2, dossier §7).
// Pipeline: megafilter (new Solana pools) -> Token Info -> top holders
// (Analyst) -> 24h OHLCV -> scorer. Every number that reaches a decision
// memo comes from a CoinGecko response; anything the API cannot provide
// is recorded as a data gap (see src/lib/scorer.js), never invented.
//
// DATA CONTRACT (verified live 8 Des 2026):
// - Megafilter 200: reserve_in_usd, fdv_usd, pool_created_at; no gt_score.
// - Token Info 200: price_usd, fdv_usd, market_cap_usd, volume_usd,
//   total_reserve_in_usd; NO `holders` field in live responses.
// - Top holders 200 + rows for established tokens; 200 + 0 rows for fresh
//   pools (<~1h) = "not yet indexed", NOT holder 0.
// - OHLCV: verified by this module's live run (see BUILD-LOG Day-2).
const { get } = require('./coingecko');
const { scorePool } = require('./scorer');

const MEGAFILTER_PATH =
  '/onchain/pools/megafilter?page=1&networks=solana' +
  '&pool_created_hour_min=1&pool_created_hour_max=24&reserve_in_usd_min=10000&reserve_in_usd_max=500000' +
  '&sort=pool_created_at_desc&include=base_token';

// Normalize one megafilter pool row into the shape the scorer expects.
function normalizePool(row) {
  const attrs = (row && row.attributes) || {};
  const baseTokenId = row && row.relationships && row.relationships.base_token
    ? row.relationships.base_token.data.id : null;
  const baseTokenAddress = baseTokenId ? baseTokenId.split('_').pop() : null;
  return {
    poolAddress: attrs.address || (row && row.id ? String(row.id).split('_').pop() : null),
    baseTokenAddress,
    name: attrs.name || null,
    pool_created_at: attrs.pool_created_at || null,
    reserve_in_usd: attrs.reserve_in_usd != null ? String(attrs.reserve_in_usd) : null,
    fdv_usd: attrs.fdv_usd != null ? String(attrs.fdv_usd) : null,
  };
}

// Step 1: new Solana pools (1-24h old, reserve >= $10,000). Day-4
// measurable fix: newest-first alone surfaces only minutes-old micro
// pools (no holder index, no OHLCV), so every verdict was SKIP and
// the WATCH path never fired live (seq 1-13 all SKIP). Pools aged
// 1-24h are still long-tail new, but holder/OHLCV data exists; the
// megafilter page is then ranked by reserve descending.
async function fetchNewPools(limit = 3) {
  const res = await get(MEGAFILTER_PATH);
  if (res.status !== 200) {
    throw new Error('megafilter failed: HTTP ' + res.status + ' ' + JSON.stringify(res.body).slice(0, 200));
  }
  const rows = res.body && res.body.data ? res.body.data : [];
  return rows.map(normalizePool)
    .sort((a, b) => parseFloat(b.reserve_in_usd || 0) - parseFloat(a.reserve_in_usd || 0))
    .slice(0, limit);
}

// Step 2a: Token Info by address.
async function fetchTokenInfo(tokenAddress) {
  const res = await get(`/onchain/networks/solana/tokens/${tokenAddress}`);
  if (res.status !== 200) return null;
  const attrs = res.body && res.body.data ? res.body.data.attributes : null;
  return attrs;
}

// Step 2b: Top holders (Analyst-only, beta). [] = not yet indexed.
async function fetchTopHolders(tokenAddress, holders = 10) {
  const res = await get(`/onchain/networks/solana/tokens/${tokenAddress}/top_holders?holders=${holders}`);
  if (res.status !== 200) return null;
  const attrs = res.body && res.body.data ? res.body.data.attributes : null;
  return attrs && Array.isArray(attrs.holders) ? attrs.holders : [];
}

// Step 2c: 24h price change from hourly OHLCV of the pool.
// Returns { changePct } or null when the endpoint has no candles yet.
async function fetchPriceChange24h(poolAddress) {
  const res = await get(
    `/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24`
  );
  if (res.status !== 200) return null;
  const attrs = res.body && res.body.data ? res.body.data.attributes : null;
  const list = attrs && Array.isArray(attrs.ohlcv_list) ? attrs.ohlcv_list : [];
  if (list.length < 2) return null;
  const firstOpen = parseFloat(list[0][1]);
  const lastClose = parseFloat(list[list.length - 1][4]);
  if (!(firstOpen > 0)) return null;
  return { changePct: Math.round(((lastClose - firstOpen) / firstOpen) * 10000) / 100, candles: list.length };
}

// Full enrichment of one pool: Token Info + top holders + 24h price
// change, then the scorer. Failures of a single enrichment step degrade
// to a recorded gap instead of killing the whole tick.
async function enrichPool(pool) {
  const tokenInfo = pool.baseTokenAddress ? await fetchTokenInfo(pool.baseTokenAddress) : null;
  const topHolders = pool.baseTokenAddress ? await fetchTopHolders(pool.baseTokenAddress) : null;
  let priceChange24hPct = null;
  let ohlcvCandles = null;
  let priceGap = null;
  try {
    const pc = pool.poolAddress ? await fetchPriceChange24h(pool.poolAddress) : null;
    if (pc) { priceChange24hPct = pc.changePct; ohlcvCandles = pc.candles; }
    else priceGap = 'ohlcv 24h unavailable (fresh pool or no candles)';
  } catch (e) {
    priceGap = 'ohlcv error: ' + String(e.message).slice(0, 120);
  }
  const score = scorePool({ pool, tokenInfo, topHolders: topHolders || [], priceChange24hPct });
  if (priceGap) score.dataGaps.push(priceGap);
  const symbol = (pool.name || '').split(' / ')[0] || null;
  return {
    poolAddress: pool.poolAddress,
    pool,
    symbol,
    tokenInfo,
    topHolders: topHolders || [],
    priceChange24hPct,
    ohlcvCandles,
    score,
    sources: {
      megafilter: 'onchain/pools/megafilter (solana, 1-24h, reserve 10000-500000)',
      tokenInfo: 'onchain/networks/solana/tokens/{address}',
      topHolders: 'onchain/networks/solana/tokens/{address}/top_holders',
      ohlcv: 'onchain/networks/solana/pools/{address}/ohlcv/hour',
    },
  };
}

// Pick up to `limit` pools that have not been decided before.
// Pure function so the dedupe rule is unit-testable without network.
function selectFreshPools(pools, excludePoolAddresses, limit) {
  const exclude = excludePoolAddresses || new Set();
  return pools.filter((pool) => pool.poolAddress && !exclude.has(pool.poolAddress)).slice(0, limit);
}

// One scout pass: fetch the ranked megafilter page, drop pools already
// decided in earlier ticks, enrich+score only the fresh picks (so API
// calls are not wasted re-scoring known pools).
async function scoutOnce(limit = 3, { excludePoolAddresses } = {}) {
  const ranked = await fetchNewPools(20);
  const pools = selectFreshPools(ranked, excludePoolAddresses, limit);
  const candidates = [];
  for (const pool of pools) {
    candidates.push(await enrichPool(pool));
  }
  return candidates;
}

module.exports = { fetchNewPools, selectFreshPools, fetchTokenInfo, fetchTopHolders, fetchPriceChange24h, enrichPool, scoutOnce, normalizePool };

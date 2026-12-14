'use strict';
// Probe: does top_holders return real rows for an ESTABLISHED token?
// Two fresh pools (2 min and ~1 h old) returned 200 with 0 rows. If an
// established trending-pool token also returns 0 rows, holder-concentration
// scoring must be descoped at the Day-2 gate (dossier §6.2) — the endpoint
// responds but carries no usable data for the scout's universe.
const { get } = require('../src/lib/coingecko');

(async () => {
  const pools = await get('/onchain/networks/solana/trending_pools?page=1');
  const data = pools.body && pools.body.data ? pools.body.data : [];
  const first = data[0];
  if (!first) { console.error('PROBE FAILED: no trending pool'); process.exit(1); }
  const baseToken = first.relationships && first.relationships.base_token
    ? first.relationships.base_token.data.id : null;
  const tokenAddress = baseToken ? baseToken.split('_').pop() : null;
  console.log(JSON.stringify({
    trendingStatus: pools.status,
    pool: first.attributes.name,
    tokenAddressPrefix: tokenAddress ? tokenAddress.slice(0, 6) : null,
  }, null, 2));

  const info = await get(`/onchain/networks/solana/tokens/${tokenAddress}`);
  const attrs = info.body && info.body.data ? info.body.data.attributes : null;
  console.log(JSON.stringify({
    tokenInfoStatus: info.status,
    hasHoldersField: attrs ? ('holders' in attrs) : null,
    holdersField: attrs ? attrs.holders : null,
    name: attrs ? attrs.name : null,
  }, null, 2));

  const holders = await get(`/onchain/networks/solana/tokens/${tokenAddress}/top_holders?holders=10`);
  const rows = holders.body && holders.body.data && holders.body.data.attributes
    ? holders.body.data.attributes.holders : null;
  console.log(JSON.stringify({
    topHoldersStatus: holders.status,
    holderCount: rows ? rows.length : null,
    top1: rows && rows[0] ? { rank: rows[0].rank, percentage: rows[0].percentage, label: rows[0].label || null } : null,
    top10SumPct: rows && rows.length
      ? rows.reduce((s, r) => s + parseFloat(r.percentage || 0), 0).toFixed(2) : null,
  }, null, 2));
})().catch((e) => { console.error('PROBE FAILED:', e.message); process.exit(1); });

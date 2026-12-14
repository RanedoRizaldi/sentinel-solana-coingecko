'use strict';
// Probe: holder-data coverage on a pool old enough to be indexed.
// Megafilter pool from the first test was ~2 minutes old: token-info
// `holders` came back null and top_holders returned 0 rows. This probe
// checks whether the same endpoints return real holder data for a pool
// created at least 1h ago — deciding if the gap is coverage (new token)
// or a real endpoint problem.
const { get } = require('../src/lib/coingecko');

(async () => {
  const mega = await get(
    '/onchain/pools/megafilter?page=1&networks=solana' +
    '&pool_created_hour_min=1&pool_created_hour_max=24&reserve_in_usd_min=1000' +
    '&sort=pool_created_at_desc&include=base_token'
  );
  const pools = mega.body && mega.body.data ? mega.body.data : [];
  const first = pools[0];
  if (!first) { console.error('PROBE FAILED: no pool returned'); process.exit(1); }
  const baseToken = first.relationships && first.relationships.base_token
    ? first.relationships.base_token.data.id : null;
  const tokenAddress = baseToken ? baseToken.split('_').pop() : null;
  console.log(JSON.stringify({
    megafilterStatus: mega.status,
    pool: { name: first.attributes.name, created: first.attributes.pool_created_at, reserve: first.attributes.reserve_in_usd },
    tokenAddressPrefix: tokenAddress ? tokenAddress.slice(0, 6) : null,
  }, null, 2));

  const info = await get(`/onchain/networks/solana/tokens/${tokenAddress}`);
  const attrs = info.body && info.body.data ? info.body.data.attributes : null;
  console.log(JSON.stringify({
    tokenInfoStatus: info.status,
    attributeKeys: attrs ? Object.keys(attrs) : null,
    holdersField: attrs ? attrs.holders : null,
    name: attrs ? attrs.name : null,
  }, null, 2));

  const holders = await get(`/onchain/networks/solana/tokens/${tokenAddress}/top_holders?holders=10`);
  const rows = holders.body && holders.body.data && holders.body.data.attributes
    ? holders.body.data.attributes.holders : null;
  console.log(JSON.stringify({
    topHoldersStatus: holders.status,
    holderCount: rows ? rows.length : null,
    top1: rows && rows[0] ? { rank: rows[0].rank, percentage: rows[0].percentage } : null,
    top10SumPct: rows && rows.length
      ? rows.reduce((s, r) => s + parseFloat(r.percentage || 0), 0).toFixed(2) : null,
  }, null, 2));
})().catch((e) => { console.error('PROBE FAILED:', e.message); process.exit(1); });

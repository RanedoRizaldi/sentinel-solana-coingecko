'use strict';
// Day-2 gate, pulled forward: verify the exclusive Analyst endpoints
// (megafilter + top holders) + Token Info on a real Solana pool.
// Key comes ONLY from the environment; never printed or logged.
const { get } = require('../src/lib/coingecko');

function rateHeaders(h) {
  const out = {};
  for (const k of Object.keys(h)) if (k.toLowerCase().includes('ratelimit') || k.toLowerCase().includes('rate-limit')) out[k] = h[k];
  return out;
}

(async () => {
  const results = [];

  // 1) Megafilter: newest Solana pools, minimum liquidity floor, newest first.
  // Note: `no_honeypot` check is NOT supported for Solana — not used here.
  const t0 = Date.now();
  const mega = await get(
    '/onchain/pools/megafilter?page=1&networks=solana' +
    '&pool_created_hour_max=24&reserve_in_usd_min=1000' +
    '&sort=pool_created_at_desc&include=base_token'
  );
  const megaPools = mega.body && mega.body.data ? mega.body.data : null;
  const first = megaPools && megaPools[0] ? megaPools[0] : null;
  const firstAttrs = first ? first.attributes : null;
  results.push({
    test: 'megafilter solana new pools (24h, reserve>=1000, newest first)',
    status: mega.status,
    poolCount: megaPools ? megaPools.length : null,
    firstPool: firstAttrs ? {
      name: firstAttrs.name,
      pool_created_at: firstAttrs.pool_created_at,
      reserve_in_usd: firstAttrs.reserve_in_usd,
      fdv_usd: firstAttrs.fdv_usd,
      gt_score: firstAttrs.gt_score,
    } : null,
    error: mega.status !== 200 ? (mega.body && (mega.body.error || mega.body.status && mega.body.status.error_message) || JSON.stringify(mega.body).slice(0, 200)) : undefined,
    ms: Date.now() - t0,
    rate: rateHeaders(mega.headers),
  });

  if (!first) {
    console.log(JSON.stringify(results, null, 2));
    console.error('ANALYST TEST INCOMPLETE: megafilter returned no pool to drill into');
    process.exit(1);
  }

  // Base token address of the first pool (from included base_token or attributes).
  const baseToken = first.relationships && first.relationships.base_token
    ? first.relationships.base_token.data.id : null;
  const tokenAddress = baseToken ? baseToken.split('_').pop() : null;
  results.push({ test: 'base token address resolved from megafilter pool', tokenAddress: tokenAddress ? tokenAddress.slice(0, 4) + '...' + tokenAddress.slice(-4) : null });

  // 2) Token Info by address (holder count + distribution).
  const t1 = Date.now();
  const info = await get(`/onchain/networks/solana/tokens/${tokenAddress}`);
  const infoAttrs = info.body && info.body.data ? info.body.data.attributes : null;
  results.push({
    test: 'token info by address',
    status: info.status,
    name: infoAttrs ? infoAttrs.name : null,
    symbol: infoAttrs ? infoAttrs.symbol : null,
    holders: infoAttrs && infoAttrs.holders ? infoAttrs.holders : null,
    gt_score: infoAttrs ? infoAttrs.gt_score : null,
    error: info.status !== 200 ? JSON.stringify(info.body).slice(0, 200) : undefined,
    ms: Date.now() - t1,
    rate: rateHeaders(info.headers),
  });

  // 3) Top holders (Analyst-only, beta; max 40 for Solana).
  const t2 = Date.now();
  const holders = await get(`/onchain/networks/solana/tokens/${tokenAddress}/top_holders?holders=10`);
  const holderRows = holders.body && holders.body.data && holders.body.data.attributes
    ? holders.body.data.attributes.holders : null;
  const top1 = holderRows && holderRows[0] ? holderRows[0] : null;
  results.push({
    test: 'top_holders (holders=10)',
    status: holders.status,
    holderCount: holderRows ? holderRows.length : null,
    top1: top1 ? { rank: top1.rank, percentage: top1.percentage, label: top1.label || null } : null,
    error: holders.status !== 200 ? JSON.stringify(holders.body).slice(0, 200) : undefined,
    ms: Date.now() - t2,
    rate: rateHeaders(holders.headers),
  });

  console.log(JSON.stringify(results, null, 2));
  const failed = results.filter((r) => r.status !== undefined && r.status !== 200);
  if (failed.length) { console.error('ANALYST TEST FAILED:', failed.map((f) => f.test).join('; ')); process.exit(1); }
  console.log('ANALYST ENDPOINTS: ALL OK');
})().catch((e) => { console.error('ANALYST TEST FAILED:', e.message); process.exit(1); });

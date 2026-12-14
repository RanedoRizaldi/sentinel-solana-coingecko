'use strict';
// CoinGecko Pro API smoke test. Never prints the API key.
const { get } = require('../src/lib/coingecko');

function rateHeaders(h) {
  const out = {};
  for (const k of Object.keys(h)) if (k.toLowerCase().includes('ratelimit') || k.toLowerCase().includes('rate-limit')) out[k] = h[k];
  return out;
}

(async () => {
  const results = [];
  const t0 = Date.now();

  const ping = await get('/ping');
  results.push({ test: 'ping', status: ping.status, body: ping.body, ms: Date.now() - t0, rate: rateHeaders(ping.headers) });

  const t1 = Date.now();
  const price = await get('/simple/price?ids=solana&vs_currencies=usd');
  results.push({ test: 'simple/price SOL/USD', status: price.status, body: price.body, ms: Date.now() - t1, rate: rateHeaders(price.headers) });

  const t2 = Date.now();
  const pools = await get('/onchain/networks/solana/trending_pools?page=1');
  const poolCount = pools.body && pools.body.data ? pools.body.data.length : null;
  const firstPool = pools.body && pools.body.data && pools.body.data[0] ? pools.body.data[0].attributes && pools.body.data[0].attributes.name : null;
  results.push({ test: 'onchain solana trending_pools', status: pools.status, poolCount, firstPool, ms: Date.now() - t2, rate: rateHeaders(pools.headers) });

  console.log(JSON.stringify(results, null, 2));
})().catch((e) => { console.error('SMOKE FAILED:', e.message); process.exit(1); });

'use strict';
// Probe: verify the OHLCV endpoint returns real candles for an
// established pool (fresh pools have none yet — that is a data gap,
// not an endpoint failure). Uses the first trending pool.
const { get } = require('../src/lib/coingecko');
const { fetchPriceChange24h } = require('../src/lib/scout');

(async () => {
  const pools = await get('/onchain/networks/solana/trending_pools?page=1');
  const data = pools.body && pools.body.data ? pools.body.data : [];
  if (!data.length) { console.error('PROBE FAILED: no trending pool'); process.exit(1); }
  const first = data[0];
  const poolAddress = first.attributes.address;
  const raw = await get(`/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24`);
  const list = raw.body && raw.body.data && raw.body.data.attributes
    ? raw.body.data.attributes.ohlcv_list : null;
  const pc = await fetchPriceChange24h(poolAddress);
  console.log(JSON.stringify({
    pool: first.attributes.name,
    poolAddress: poolAddress.slice(0, 6) + '...' + poolAddress.slice(-4),
    ohlcvStatus: raw.status,
    candleCount: Array.isArray(list) ? list.length : null,
    priceChange24hPct: pc ? pc.changePct : null,
  }, null, 2));
  if (raw.status !== 200 || !Array.isArray(list) || list.length < 2) {
    console.error('OHLCV PROBE FAILED: no usable candles for an established pool');
    process.exit(1);
  }
  console.log('OHLCV PROBE: OK');
})().catch((e) => { console.error('OHLCV PROBE FAILED:', e.message); process.exit(1); });

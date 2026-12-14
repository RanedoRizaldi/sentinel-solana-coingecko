'use strict';
// Day-6 hardening tests: autonomous loop + CoinGecko retry/timeout.
// Deterministic, no network, no secrets (a dummy key value is set only
// so the client header builder runs; it is never sent anywhere).
process.env.COINGECKO_API_KEY = process.env.COINGECKO_API_KEY || 'test-dummy-not-a-real-key';
const { runLoop } = require('../src/lib/loop');
const { createClient } = require('../src/lib/coingecko');
const { parseArgs } = require('../src/agent/index');

let failures = 0;
function check(name, cond) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name);
  if (!cond) failures++;
}

async function main() {
  // --- loop: maxTicks, sequential, waits between ticks only ---
  {
    const waits = [];
    let running = 0; let maxConcurrent = 0; let ticks = 0;
    const stats = await runLoop({
      tickFn: async () => { running++; maxConcurrent = Math.max(maxConcurrent, running); ticks++; running--; return { results: [] }; },
      intervalMs: 5000, maxTicks: 3,
      sleepFn: async (ms) => { waits.push(ms); },
    });
    check('loop runs exactly maxTicks', ticks === 3 && stats.ticksSucceeded === 3 && stats.stoppedReason === 'max_ticks');
    check('loop ticks never overlap', maxConcurrent === 1);
    check('loop waits interval between ticks, not after last', waits.reduce((a, b) => a + b, 0) === 10000);
  }
  // --- loop: a failed tick does not kill the agent; backoff grows ---
  {
    const waits = [];
    let n = 0;
    const stats = await runLoop({
      tickFn: async () => { n++; if (n <= 2) throw new Error('RPC 429'); return { results: [] }; },
      intervalMs: 1000, maxTicks: 3,
      sleepFn: async (ms) => { waits.push(ms); },
    });
    check('loop survives failed ticks', stats.ticksFailed === 2 && stats.ticksSucceeded === 1);
    check('loop backs off 2x then 4x after failures', waits.reduce((a, b) => a + b, 0) === 2000 + 4000);
  }
  // --- loop: stop request during wait exits promptly ---
  {
    let stop = false;
    const stats = await runLoop({
      tickFn: async () => { stop = true; return { results: [] }; },
      intervalMs: 60000, maxTicks: 0,
      sleepFn: async () => {},
      shouldStop: () => stop,
    });
    check('loop stops on request without another tick', stats.ticksAttempted === 1 && stats.stoppedReason === 'stop_requested');
  }
  // --- CLI arg parsing ---
  check('parseArgs --loop --interval=60 --max-ticks=2 --limit=1',
    JSON.stringify(parseArgs(['--loop', '--interval=60', '--max-ticks=2', '--limit=1']))
      === JSON.stringify({ loop: true, intervalSeconds: 60, maxTicks: 2, limit: 1 }));
  let threw = false;
  try { parseArgs(['--bogus']); } catch { threw = true; }
  check('parseArgs rejects unknown flags', threw);

  // --- CoinGecko client: 429 then 200 retries once ---
  {
    const delays = []; let calls = 0;
    const client = createClient({
      fetchFn: async () => {
        calls++;
        return calls === 1
          ? { status: 429, headers: { 'retry-after': '2' }, text: async () => '{}' }
          : { status: 200, headers: {}, text: async () => '{"ok":true}' };
      },
      sleepFn: async (ms) => { delays.push(ms); },
    });
    const res = await client.get('/ping');
    check('client retries 429 honouring Retry-After', res.status === 200 && calls === 2 && delays[0] === 2000);
  }
  // --- client: 400 is not retried (caller records it as a gap) ---
  {
    let calls = 0;
    const client = createClient({
      fetchFn: async () => { calls++; return { status: 400, headers: {}, text: async () => '{"error":"bad"}' }; },
      sleepFn: async () => {},
    });
    const res = await client.get('/nope');
    check('client does not retry 400', res.status === 400 && calls === 1);
  }
  // --- client: persistent 500 exhausts retries and returns last status ---
  {
    let calls = 0;
    const client = createClient({
      fetchFn: async () => { calls++; return { status: 500, headers: {}, text: async () => '{}' }; },
      sleepFn: async () => {}, maxRetries: 2,
    });
    const res = await client.get('/ping');
    check('client retries 500 up to maxRetries', res.status === 500 && calls === 3);
  }
  // --- client: network error then success ---
  {
    let calls = 0;
    const client = createClient({
      fetchFn: async () => {
        calls++;
        if (calls === 1) throw new Error('socket hang up');
        return { status: 200, headers: {}, text: async () => '{"ok":true}' };
      },
      sleepFn: async () => {},
    });
    const res = await client.get('/ping');
    check('client retries network errors', res.status === 200 && calls === 2);
  }
  // --- client: hung request times out instead of hanging forever ---
  {
    const client = createClient({
      fetchFn: (url, opts) => new Promise((_, reject) => {
        opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
      sleepFn: async () => {}, timeoutMs: 20, maxRetries: 0,
    });
    let threwTimeout = false;
    try { await client.get('/ping'); } catch (e) { threwTimeout = /aborted/.test(e.message); }
    check('client times out a hung request', threwTimeout);
  }

  if (failures) { console.error('LOOP TEST FAILED: ' + failures); process.exit(1); }
  console.log('LOOP TEST ALL OK');
}

main().catch((e) => { console.error('LOOP TEST ERROR:', e.message); process.exit(1); });

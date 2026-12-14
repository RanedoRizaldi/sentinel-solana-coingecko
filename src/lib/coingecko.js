'use strict';
// Minimal CoinGecko Pro API client. Key comes ONLY from the environment
// (a local .env, if present, is loaded into the environment first).
//
// Day-6 hardening: every request has a timeout (a hung fetch must not
// hang an autonomous agent forever) and transient failures — HTTP 429,
// HTTP 5xx, network errors, timeouts — are retried with backoff,
// honouring Retry-After when the API sends it (capped). Non-transient
// statuses (e.g. 400/401/404) return immediately so callers can record
// them as data gaps instead of retrying a request that cannot succeed.
require('./env');
const BASE = 'https://pro-api.coingecko.com/api/v3';

function apiKey() {
  const k = process.env.COINGECKO_API_KEY;
  if (!k) throw new Error('COINGECKO_API_KEY is not set in the environment');
  return k;
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createClient({
  fetchFn = (...args) => fetch(...args),
  sleepFn = defaultSleep,
  timeoutMs = Number(process.env.CG_TIMEOUT_MS || 15000),
  maxRetries = 3,
  baseDelayMs = 500,
  maxDelayMs = 10000,
} = {}) {
  async function attempt(path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(BASE + path, {
        headers: { 'x-cg-pro-api-key': apiKey(), accept: 'application/json' },
        signal: controller.signal,
      });
      const text = await res.text();
      let body;
      try { body = JSON.parse(text); } catch { body = text.slice(0, 200); }
      const headers = typeof res.headers.entries === 'function'
        ? Object.fromEntries(res.headers.entries()) : (res.headers || {});
      return { status: res.status, headers, body };
    } finally {
      clearTimeout(timer);
    }
  }

  async function get(path) {
    let lastError = null;
    for (let i = 0; i <= maxRetries; i++) {
      try {
        const res = await attempt(path);
        const transient = res.status === 429 || res.status >= 500;
        if (!transient || i === maxRetries) return res;
        const retryAfterSec = Number(res.headers['retry-after']);
        const delay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, maxDelayMs)
          : Math.min(baseDelayMs * 2 ** i, maxDelayMs);
        await sleepFn(delay);
      } catch (e) {
        // Network error / timeout abort: transient by default.
        lastError = e;
        if (i === maxRetries) throw e;
        await sleepFn(Math.min(baseDelayMs * 2 ** i, maxDelayMs));
      }
    }
    throw lastError || new Error('CoinGecko request failed');
  }

  return { get };
}

const defaultClient = createClient();
module.exports = { get: defaultClient.get, createClient };

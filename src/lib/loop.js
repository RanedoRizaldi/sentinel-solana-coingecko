'use strict';
// Autonomous loop runner (Day-6 hardening).
// The track lens is "does it act reliably on its own" — a one-shot tick
// that a human re-runs is not autonomous. runLoop ticks sequentially
// (ticks can never overlap), survives a failed tick instead of dying,
// backs off after consecutive failures, and stops cleanly on request
// (SIGINT/SIGTERM in the CLI, shouldStop() here).
//
// Pure orchestration: tickFn/sleepFn are injected so the behaviour is
// unit-testable without network, chain, or real waiting.

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sleepInterruptibly(totalMs, sleepFn, shouldStop) {
  let remaining = totalMs;
  while (remaining > 0) {
    if (shouldStop && shouldStop()) return false;
    const chunk = Math.min(remaining, 1000);
    await sleepFn(chunk);
    remaining -= chunk;
  }
  return !(shouldStop && shouldStop());
}

async function runLoop({
  tickFn,
  intervalMs = 300000,
  maxTicks = 0, // 0 = run until stopped
  sleepFn = defaultSleep,
  shouldStop = null,
  onEvent = null,
} = {}) {
  if (typeof tickFn !== 'function') throw new Error('runLoop: tickFn is required');
  if (!(intervalMs > 0)) throw new Error('runLoop: intervalMs must be > 0');
  if (!(maxTicks >= 0)) throw new Error('runLoop: maxTicks must be >= 0');

  const stats = { ticksAttempted: 0, ticksSucceeded: 0, ticksFailed: 0, stoppedReason: null };
  let consecutiveFailures = 0;

  for (;;) {
    if (shouldStop && shouldStop()) { stats.stoppedReason = 'stop_requested'; break; }
    if (maxTicks > 0 && stats.ticksAttempted >= maxTicks) { stats.stoppedReason = 'max_ticks'; break; }

    stats.ticksAttempted += 1;
    const tickNo = stats.ticksAttempted;
    try {
      const out = await tickFn(tickNo);
      stats.ticksSucceeded += 1;
      consecutiveFailures = 0;
      if (onEvent) onEvent({ type: 'tick_ok', tick: tickNo, out });
    } catch (e) {
      // One failed tick (RPC 429, API hiccup, unfunded wallet) must not
      // kill an autonomous agent; record it and back off.
      stats.ticksFailed += 1;
      consecutiveFailures += 1;
      if (onEvent) onEvent({ type: 'tick_failed', tick: tickNo, error: String(e && e.message || e) });
    }

    if (maxTicks > 0 && stats.ticksAttempted >= maxTicks) { stats.stoppedReason = 'max_ticks'; break; }
    if (shouldStop && shouldStop()) { stats.stoppedReason = 'stop_requested'; break; }

    // Backoff: interval, then 2x, 4x, capped at 8x after failures.
    const backoffFactor = consecutiveFailures === 0 ? 1 : Math.min(2 ** consecutiveFailures, 8);
    const waitMs = intervalMs * backoffFactor;
    if (onEvent) onEvent({ type: 'waiting', tick: tickNo, waitMs, consecutiveFailures });
    const completed = await sleepInterruptibly(waitMs, sleepFn, shouldStop);
    if (!completed) { stats.stoppedReason = 'stop_requested'; break; }
  }
  return stats;
}

module.exports = { runLoop };

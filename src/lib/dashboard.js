'use strict';
// Proof dashboard data layer (Day-4).
// Replays the agent wallet's transactions from Solana RPC — NOT from
// the local logs/ mirror — decodes every sentinel-solana memo, pairs
// each decision with its action, and checks the log-first invariant:
// action slot must be strictly after decision slot.
const { decodeMemoData } = require('./solana-log');

async function fetchOnchainTimeline(conn, walletPubkey, { limit = 50 } = {}) {
  const sigInfos = await conn.getSignaturesForAddress(walletPubkey, { limit });
  const entries = [];
  for (const info of sigInfos) {
    if (info.err) continue;
    const tx = await conn.getTransaction(info.signature, { maxSupportedTransactionVersion: 0 });
    if (!tx) continue;
    const msg = tx.transaction.message;
    for (const ix of msg.compiledInstructions || msg.instructions || []) {
      const text = decodeMemoData(ix.data);
      if (!text || !text.includes('sentinel-solana')) continue;
      let memo;
      try { memo = JSON.parse(text); } catch { continue; }
      entries.push({ sig: info.signature, slot: info.slot, blockTime: info.blockTime, memo });
    }
  }
  entries.sort((a, b) => a.slot - b.slot);
  return entries;
}

// Pair decisions with actions by seq; verify ordering invariant.
function pairTimeline(entries) {
  const bySeq = new Map();
  for (const e of entries) {
    if (e.memo.kind !== 'decision' && e.memo.kind !== 'action') continue;
    if (!bySeq.has(e.memo.seq)) bySeq.set(e.memo.seq, {});
    bySeq.get(e.memo.seq)[e.memo.kind] = e;
  }
  const pairs = [...bySeq.entries()].sort((a, b) => a[0] - b[0]).map(([seq, p]) => ({
    seq,
    decision: p.decision || null,
    action: p.action || null,
    // Decisions from before Day-4 have no action tx: 'pre-executor'.
    order: !p.decision ? 'action_without_decision'
      : !p.action ? 'pre-executor'
      : p.action.slot > p.decision.slot && p.action.memo.decisionSig === p.decision.sig
        ? 'proven' : 'VIOLATED',
  }));
  return pairs;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderDashboardHtml({ wallet, pairs, generatedAt }) {
  const rows = pairs.map((p) => {
    const d = p.decision, a = p.action;
    const ex = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
    return `<tr>
      <td>${p.seq}</td>
      <td>${esc(d?.memo.sym || '—')}</td>
      <td>${d ? esc(d.memo.score) : '—'}</td>
      <td>${d ? esc(d.memo.verdict) : '—'}</td>
      <td>${d ? `<a href="${ex(d.sig)}">slot ${d.slot}</a>` : '—'}</td>
      <td>${a ? esc(a.memo.action) : '—'}</td>
      <td>${a ? `<a href="${ex(a.sig)}">slot ${a.slot}</a>` : '—'}</td>
      <td class="${p.order}">${esc(p.order)}</td>
    </tr>`;
  }).join('\n');
  const proven = pairs.filter((p) => p.order === 'proven').length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Sentinel Solana — onchain proof dashboard</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;background:#0b0f14;color:#e6edf3}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #30363d;padding:.5rem;text-align:left}
a{color:#58a6ff}.proven{color:#3fb950;font-weight:700}.VIOLATED{color:#f85149;font-weight:700}
.pre-executor{color:#d29922}small{color:#8b949e}</style></head><body>
<h1>Sentinel Solana — proof dashboard</h1>
<p>Every decision is logged to Solana devnet <b>before</b> the agent acts.
This page is replayed from RPC for wallet <code>${esc(wallet)}</code> —
it does not trust the agent's local files.</p>
<p><b>${proven}/${pairs.length}</b> decisions have a paired action tx with
slot strictly after the decision slot (<span class="proven">proven</span>).
Decisions before the Day-4 executor are marked pre-executor.</p>
<table><thead><tr><th>seq</th><th>symbol</th><th>score</th><th>verdict</th>
<th>decision tx</th><th>action</th><th>action tx</th><th>log-first order</th></tr></thead>
<tbody>${rows}</tbody></table>
<p><small>Generated ${esc(generatedAt)} · Market data: CoinGecko API · Chain: Solana devnet</small></p>
</body></html>`;
}

module.exports = { fetchOnchainTimeline, pairTimeline, renderDashboardHtml };

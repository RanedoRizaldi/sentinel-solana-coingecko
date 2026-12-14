'use strict';
// Proof dashboard server / exporter (Day-4; wallet resolution fixed at
// the 14 Dec mock-judge gate).
//   node scripts/dashboard.js                    -> serve http://localhost:4173
//   node scripts/dashboard.js --export           -> write dashboard/index.html
//   node scripts/dashboard.js --wallet <pubkey>  -> replay a specific wallet
// Data is replayed live from Solana devnet RPC.
//
// Wallet resolution (mock-judge finding, 14 Dec): a fresh judge has no
// funded keypair, so replaying "the local keypair's wallet" showed an
// empty dashboard (pairs=0) — or crashed with no keypair file at all.
// The proof must be verifiable with zero setup, so the default replay
// target is the published agent wallet below. Anyone running their own
// agent replays their own history with --wallet <their pubkey> or
// AGENT_WALLET=<pubkey>. No keypair file and no funding are needed to
// verify the published proof.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { Connection, PublicKey, clusterApiUrl } = require('@solana/web3.js');
const { fetchOnchainTimeline, pairTimeline, renderDashboardHtml } = require('../src/lib/dashboard');
const config = require('../src/agent/config');

const PUBLISHED_AGENT_WALLET = 'GuHwnSk3LofoaASMjGW9Hi7vE1apAd1a87zq13mnMCaD';

function resolveWallet(argv = process.argv.slice(2), env = process.env) {
  const i = argv.indexOf('--wallet');
  if (i !== -1) {
    if (!argv[i + 1]) throw new Error('--wallet needs a public key argument');
    return { wallet: new PublicKey(argv[i + 1]).toBase58(), source: '--wallet argument' };
  }
  if (env.AGENT_WALLET) {
    return { wallet: new PublicKey(env.AGENT_WALLET).toBase58(), source: 'AGENT_WALLET environment variable' };
  }
  return { wallet: PUBLISHED_AGENT_WALLET, source: 'published agent wallet (default; use --wallet <pubkey> for your own agent)' };
}

async function buildHtml(argv, env) {
  const conn = new Connection((env && env.SOLANA_RPC_URL) || process.env.SOLANA_RPC_URL || config.rpcUrl || clusterApiUrl('devnet'), 'confirmed');
  const { wallet, source } = resolveWallet(argv, env);
  const entries = await fetchOnchainTimeline(conn, new PublicKey(wallet), { limit: 100 });
  const pairs = pairTimeline(entries);
  return { wallet, source, pairs, html: renderDashboardHtml({ wallet, pairs, generatedAt: new Date().toISOString() }) };
}

if (require.main === module) {
  if (process.argv.includes('--export')) {
    buildHtml().then(({ wallet, source, pairs, html }) => {
      const out = path.resolve(__dirname, '..', 'dashboard', 'index.html');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, html);
      const proven = pairs.filter((p) => p.order === 'proven').length;
      console.log(`dashboard exported: ${out}`);
      console.log(`wallet=${wallet} (${source})`);
      console.log(`pairs=${pairs.length} proven=${proven} orders=${pairs.map((p) => p.seq + ':' + p.order).join(' ')}`);
    }).catch((e) => { console.error('DASHBOARD FAILED:', e.message); process.exit(1); });
  } else {
    const port = Number(process.env.PORT || 4173);
    http.createServer(async (req, res) => {
      try {
        const { html } = await buildHtml();
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html);
      } catch (e) {
        res.writeHead(500, { 'content-type': 'text/plain' });
        res.end('dashboard error: ' + e.message);
      }
    }).listen(port, () => console.log(`proof dashboard: http://localhost:${port}`));
  }
}
module.exports = { buildHtml, resolveWallet, PUBLISHED_AGENT_WALLET };

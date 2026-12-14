'use strict';
// Deterministic test: dashboard wallet resolution (14 Dec mock-judge fix).
// A fresh judge (no keypair, no funding) must still replay the published
// proof; --wallet / AGENT_WALLET override for someone running their own agent.
const assert = require('assert');
const { resolveWallet, PUBLISHED_AGENT_WALLET } = require('./dashboard');

let n = 0;
function ok(name, fn) { fn(); n++; console.log('ok -', name); }

ok('no args, no env -> published agent wallet', () => {
  const r = resolveWallet([], {});
  assert.strictEqual(r.wallet, PUBLISHED_AGENT_WALLET);
  assert.match(r.source, /published/);
});
ok('--wallet overrides default', () => {
  const other = '11111111111111111111111111111111';
  const r = resolveWallet(['--export', '--wallet', other], {});
  assert.strictEqual(r.wallet, other);
});
ok('AGENT_WALLET env overrides default', () => {
  const other = '11111111111111111111111111111111';
  const r = resolveWallet([], { AGENT_WALLET: other });
  assert.strictEqual(r.wallet, other);
});
ok('--wallet wins over AGENT_WALLET', () => {
  const a = '11111111111111111111111111111111';
  const r = resolveWallet(['--wallet', PUBLISHED_AGENT_WALLET], { AGENT_WALLET: a });
  assert.strictEqual(r.wallet, PUBLISHED_AGENT_WALLET);
});
ok('--wallet without argument throws', () => {
  assert.throws(() => resolveWallet(['--wallet'], {}), /needs a public key/);
});
ok('invalid pubkey throws instead of silently replaying nothing', () => {
  assert.throws(() => resolveWallet(['--wallet', 'not-a-key'], {}));
});

console.log(`\ntest:dashboard — ${n} checks passed`);

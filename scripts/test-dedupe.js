'use strict';
// Day-5 regression test: the agent must not re-decide a pool it has
// already logged (seq 20 and 23 were the same pool before this fix).
// Deterministic, no network.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { selectFreshPools } = require('../src/lib/scout');
const { decidedPoolAddresses } = require('../src/lib/solana-log');

let failures = 0;
function check(name, cond) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name);
  if (!cond) failures++;
}

const pools = [
  { poolAddress: 'AAA', name: 'A / SOL' },
  { poolAddress: 'BBB', name: 'B / SOL' },
  { poolAddress: 'CCC', name: 'C / SOL' },
  { poolAddress: null, name: 'broken / SOL' },
];
check(
  'excludes decided pools, keeps order',
  selectFreshPools(pools, new Set(['AAA']), 2).map((p) => p.poolAddress).join(',') === 'BBB,CCC'
);
check('respects limit', selectFreshPools(pools, new Set(), 1).length === 1);
check('drops address-less pools', selectFreshPools(pools, new Set(), 10).length === 3);
check('all decided -> empty tick, no crash', selectFreshPools(pools, new Set(['AAA', 'BBB', 'CCC']), 3).length === 0);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-dedupe-'));
const mirror = path.join(tmp, 'decisions.jsonl');
fs.writeFileSync(
  mirror,
  [
    JSON.stringify({ seq: 1, decision: { poolAddress: 'AAA' } }),
    'not json',
    JSON.stringify({ seq: 2, decision: { poolAddress: 'BBB' } }),
    '',
  ].join('\n')
);
const decided = decidedPoolAddresses(mirror);
check('mirror reader collects pool addresses', decided.has('AAA') && decided.has('BBB') && decided.size === 2);
check('missing mirror -> empty set', decidedPoolAddresses(path.join(tmp, 'nope.jsonl')).size === 0);
fs.rmSync(tmp, { recursive: true, force: true });

if (failures) {
  console.error('DEDUPE TEST FAILED: ' + failures);
  process.exit(1);
}
console.log('DEDUPE TEST ALL OK');

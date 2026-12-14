'use strict';
// Day-5 regression test for the .env loader: the README setup path
// (`cp .env.example .env`, fill in the key) must actually work.
// Deterministic, no network, no real secrets.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseDotEnv, loadDotEnv } = require('../src/lib/env');

let failures = 0;
function check(name, cond) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name);
  if (!cond) failures++;
}

// 1. Parser: comments, blanks, quotes, export prefix, junk lines.
const parsed = parseDotEnv(
  ['# comment', '', 'A=1', 'export B="two words"', "C='three'", 'not a pair', 'D='].join('\n')
);
check('parser basic', parsed.A === '1');
check('parser export+double quotes', parsed.B === 'two words');
check('parser single quotes', parsed.C === 'three');
check('parser empty value', parsed.D === '');
check('parser junk ignored', !('not a pair' in parsed));

// 2. Loader: fills unset vars, never overrides the real environment.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-env-'));
const envFile = path.join(tmp, '.env');
fs.writeFileSync(envFile, 'SENTINEL_TEST_NEW=from-file\nSENTINEL_TEST_SET=from-file\n');
delete process.env.SENTINEL_TEST_NEW;
process.env.SENTINEL_TEST_SET = 'from-env';
const loaded = loadDotEnv(envFile);
check('loader fills unset var', process.env.SENTINEL_TEST_NEW === 'from-file');
check('loader never overrides env', process.env.SENTINEL_TEST_SET === 'from-env');
check('loader reports only filled keys', loaded.join(',') === 'SENTINEL_TEST_NEW');

// 3. Missing .env is not an error (env-only setups keep working).
check('missing .env tolerated', loadDotEnv(path.join(tmp, 'nope.env')).length === 0);

delete process.env.SENTINEL_TEST_NEW;
delete process.env.SENTINEL_TEST_SET;
fs.rmSync(tmp, { recursive: true, force: true });

if (failures) {
  console.error('ENV TEST FAILED: ' + failures);
  process.exit(1);
}
console.log('ENV TEST ALL OK');

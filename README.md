# Sentinel Solana — Auditable Long-Tail Token Scout

An autonomous agent that scouts newly created Solana liquidity pools with
CoinGecko data, writes a data-grounded due-diligence memo for each
candidate, and **logs every decision to Solana (devnet) BEFORE it acts**.
Anyone can replay the onchain log and verify that the decision came
first and the action second — the agent cannot rewrite its own history,
quietly change a score after the fact, or pretend it warned you.

Built from scratch during the CoinGecko × Superteam "Long Tail"
hackathon (8–15 Dec 2026), AI Agents track. The log-first architecture
pattern is adapted from the author's earlier Hedera agent (Sentinel HCS,
ETHGlobal Agentic Markets); **all Solana and CoinGecko code in this
repository is new and was built during the hackathon window.**

## The problem it solves

New Solana pools appear by the minute. Most long-tail launches are
either illiquid, holder-concentrated, or both — and a scout bot that
just posts "WATCH this token" asks you to trust it completely. Sentinel
Solana makes the scout itself auditable:

1. **Scout** — CoinGecko megafilter finds Solana pools aged 1–24h with
   $10k–$500k reserve (long-tail, but with enough history for holder
   and OHLCV data to exist).
2. **Score** — liquidity (log scale) + holder concentration, with RED
   security flags that force a SKIP no matter how high the score is.
   Data the API cannot provide yet is recorded as an explicit gap,
   never treated as zero and never invented.
3. **Log first** — the decision (pool, score, verdict, reserve, top-10
   share, gap count) is written as a Solana Memo Program transaction
   and read back from the chain for verification.
4. **Act second** — only after the onchain receipt exists does the
   agent publish the due-diligence memo and record its action as a
   second onchain transaction that references the decision signature:
   WATCH = a 0.001 SOL devnet paper allocation, SKIP = an auditable
   no-trade record (silence cannot be audited).
5. **Prove it** — the dashboard replays the agent wallet's transactions
   from Solana RPC (not from local files), pairs each decision with its
   action, and checks the log-first invariant: action slot strictly
   after decision slot.

Pools already decided in earlier ticks are never re-decided; the agent
remembers its own onchain history and moves on to fresh candidates.

## Screenshots

Proof dashboard, replayed live from Solana devnet RPC — 21 of 28
decisions paired with a later action transaction ("proven"); the first
7 predate the executor and are labelled as such, not hidden:

![Proof dashboard](docs/screenshots/dashboard.png)

A WATCH memo — every figure cites the CoinGecko endpoint it came from,
with the onchain decision receipt attached:

![WATCH due-diligence memo](docs/screenshots/memo-watch.png)

A SKIP memo — RED holder-concentration flags (top holder 86.48%,
top-10 97.71%) override the score:

![SKIP memo with RED flags](docs/screenshots/memo-skip-red-flags.png)

## Setup

Requirements: Node.js ≥ 18 (built-in `fetch`), a CoinGecko API key
(Analyst plan for the exclusive megafilter / top-holders endpoints),
and a Solana devnet wallet with a little devnet SOL for memo fees.

```bash
npm install
cp .env.example .env        # fill in COINGECKO_API_KEY — never commit .env
node scripts/smoke-coingecko.js   # verify CoinGecko access (ping, price, pools)
node scripts/smoke-solana.js      # creates devnet-keypair.json if missing,
                                  # writes one memo tx and reads it back
```

If `smoke-solana.js` reports the wallet is unfunded (the public RPC
faucet is closed), claim devnet SOL for the printed public key at
<https://faucet.solana.com>, then re-run it.

## Run the agent

```bash
npm run tick              # one tick: scout -> score -> log -> act
SCOUT_LIMIT=5 npm run tick   # decide up to 5 fresh pools this tick
npm run tick:loop         # autonomous: tick every TICK_SECONDS (default 300)
npm run tick:loop -- --interval=60 --limit=1 --max-ticks=10
npm run dashboard         # proof dashboard at http://localhost:4173
npm run dashboard:export  # or write dashboard/index.html (replayed from RPC)
# The dashboard replays the published agent wallet by default, so the
# proof verifies with no keypair and no funding. Running your own agent?
# Replay your history instead:  npm run dashboard:export -- --wallet <pubkey>
```

Each tick writes `logs/briefs/decision-<seq>.md` (the human-readable
memo) and `decision-<seq>.json` (machine-readable brief with the action
receipt). `logs/` is gitignored runtime state. The loop ticks
sequentially (ticks never overlap), survives a failed tick with
exponential backoff instead of dying, and stops cleanly on Ctrl-C /
SIGTERM. CoinGecko requests carry a timeout and retry transient
429/5xx/network failures, honouring `Retry-After`.

## Tests

Deterministic tests need no network and no secrets:

```bash
npm run test:env       # .env loader: fills unset vars, never overrides env
npm run test:scorer    # scoring incl. "holders not indexed yet" != zero
npm run test:strategy  # RED flags force SKIP; memo grounding + receipt
npm run test:executor  # verdict -> action policy; dashboard pairing invariant
npm run test:dedupe    # already-decided pools are never re-decided
npm run test:loop      # autonomous loop backoff/stop; API retry + timeout
npm run test:dashboard # dashboard wallet resolution (zero-setup proof)
npm run test:tick      # LIVE end-to-end tick + independent onchain readback
```

## How CoinGecko API is used

CoinGecko data is the product's only market-data source. Every number
in a decision memo is copied from a CoinGecko response field, and the
memo cites the endpoint each figure came from.

| Purpose | Endpoint |
|---|---|
| Connectivity + price grounding (smoke test) | `GET /api/v3/ping`, `GET /api/v3/simple/price` |
| New-pool discovery (Analyst megafilter) | `GET /api/v3/onchain/pools/megafilter?networks=solana&pool_created_hour_min=1&pool_created_hour_max=24&reserve_in_usd_min=10000&reserve_in_usd_max=500000` |
| Token facts (FDV, market cap, volume) | `GET /api/v3/onchain/networks/solana/tokens/{address}` |
| Holder concentration (Analyst, beta) | `GET /api/v3/onchain/networks/solana/tokens/{address}/top_holders?holders=10` |
| Price change (hourly OHLCV, window = pool lifetime up to 24h) | `GET /api/v3/onchain/networks/solana/pools/{address}/ohlcv/hour?aggregate=1&limit=24` |
| Trending pools (smoke test) | `GET /api/v3/onchain/networks/solana/trending_pools` |

Scoring, computed by the agent from those responses:

- **Liquidity sub-score** — log scale on megafilter `reserve_in_usd`
  ($1k → 0, $1M → 100).
- **Holder-concentration sub-score** — top-10 combined share
  (10% → 100, 90% → 0). If top holders are not indexed yet, this
  component is *unknown*: the score is renormalised over the known
  components, capped at 75, and the gap is listed in the memo.
- **Verdict** — WATCH at score ≥ 60 with no RED flag; otherwise SKIP;
  INSUFFICIENT_DATA when no component can be scored.
- **RED flags force SKIP**: top holder > 30%, top-10 > 50%, or OHLCV
  price change > +500% / < −90%. AMBER flags (reserve < $2k,
  FDV > 100× reserve, pool < 1h with unindexed holders) are reported
  in the memo.

Verified data-contract notes (live, 8 Dec 2026): Token Info responses
carry no `holders` field; top holders returns 0 rows for pools younger
than ~1h (that means "not yet indexed", not "no holders"); megafilter
responses carry no `gt_score`. The code is built around what the API
actually returns, and each such gap surfaces in the memo under
"What could not be verified".

## How Solana is used

- **Decision log (Memo Program, devnet):** every decision is a Solana
  transaction carrying a compact JSON memo (seq, pool address, symbol,
  score, verdict, reserve, top-10 share, gap count). The signature is
  the decision's receipt; the agent verifies the memo by reading the
  transaction back via RPC before it is allowed to act.
- **Action layer (devnet only, no real funds):** the action is a second
  transaction that references the decision signature — a 0.001 SOL
  paper allocation transfer for WATCH, an explicit no-trade memo for
  SKIP. The code enforces action slot > decision slot.
- **Proof dashboard:** replays the agent wallet
  (`GuHwnSk3LofoaASMjGW9Hi7vE1apAd1a87zq13mnMCaD`) from Solana RPC,
  decodes every `sentinel-solana` memo, pairs decisions with actions,
  and reports proven / pre-executor / violated. It does not trust the
  agent's local files — delete `logs/` and the proof still replays.
- Confirmation uses HTTP polling of `getSignatureStatuses`, not
  websocket subscriptions (flaky on the public devnet RPC; a landed
  transaction was once reported "not confirmed").

## Architecture

```
src/agent/index.js     tick runner: scout -> log onchain -> memo -> act
src/lib/scout.js       CoinGecko pipeline: megafilter -> token info ->
                       top holders -> OHLCV -> scorer (dedupe-aware)
src/lib/scorer.js      liquidity + holder-concentration scoring, gaps
src/lib/flags.js       RED/AMBER security flags, verdict gate
src/lib/memo.js        due-diligence memo writer (grounded numbers)
src/lib/solana-log.js  memo decision log + readback + agent memory
src/lib/executor.js    devnet action tx referencing the decision sig
src/lib/dashboard.js   RPC replay + log-first invariant check
src/lib/coingecko.js   Pro API client (key from environment only,
                       timeout + transient-failure retry)
src/lib/loop.js        autonomous loop: sequential ticks, backoff, stop
src/lib/env.js         zero-dependency .env loader
scripts/               smoke tests, deterministic tests, dashboard server
dashboard/index.html   exported proof dashboard (regenerable from RPC)
docs/screenshots/      dashboard + memo screenshots
```

## Status (14 Dec 2026, mock-judge gate)

28 decisions logged onchain (seq 1–28), all finalized with readback
verified; 21 paired decision→action proofs, 7 pre-executor decisions
labelled honestly, 0 log-first violations. Recent live ticks: USFF/SOL
WATCH 90 (reserve $299,334, top-10 holders 1.16%); OKDT/USDT SKIP 46
despite $205,676 reserve — one wallet held 99.96% (RED flag override);
seq 28 (14 Dec, run from a clean copy following only this README):
XMR/USDT SKIP 54 — $498,480 reserve, but the top holder held 99.99%.
Mock-judge verification 14 Dec: clean copy, `npm install`, `.env` from
`.env.example`, all deterministic tests pass, CoinGecko smoke 200s,
dashboard replays 28/21 with no keypair and no funding, live tick
end to end. Full build history with per-day verification evidence:
`BUILD-LOG.md`. Demo script: `docs/DEMO-SCRIPT.md`.

## Limitations, stated plainly

- Devnet only: the paper allocation proves the log-before-act order; it
  is not real trading and the scores are not investment advice.
- Holder data is a beta Analyst endpoint and lags for fresh pools; the
  agent says so in every affected memo instead of guessing.
- The loop is a single process; run it under your own supervisor
  (systemd, pm2, cron) for unattended operation. Already-decided
  pools are skipped automatically.

## Data attribution

Market and onchain data provided by the CoinGecko API.

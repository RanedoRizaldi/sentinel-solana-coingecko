# Submit pack draft — Superteam Earn, Long Tail AI Agents

Prepared 13 Dec 2026; updated 14 Dec 2026 after the mock-judge gate
PASSED (clean copy, README only). Paste-ready fields; the remaining
placeholder is the public GitHub repo (owner step). The owner uploaded
the demo video and supplied its YouTube link on 14 Dec 2026 at
15:00 WIB. **Submit only after owner approval, by
15 Dec 2026 19:00 WIB at the latest.**

## Project name

Sentinel Solana — Auditable Long-Tail Token Scout

## Tagline

An autonomous Solana pool scout that logs every decision onchain
before it acts — grounded in CoinGecko data, provable by anyone.

## Description

New Solana pools appear by the minute; most long-tail launches are
illiquid, holder-concentrated, or both, and a scout bot that posts
"WATCH this token" asks you to trust it completely. Sentinel Solana
makes the scout itself auditable. Every tick it screens new Solana
pools with the CoinGecko megafilter (1–24h old, $10k–$500k reserve),
enriches each candidate with Token Info, top holders and hourly
OHLCV, and scores liquidity plus holder concentration with RED
security flags that force a SKIP. It then writes the decision as a
Solana Memo transaction and reads it back BEFORE acting; only then
does it publish a due-diligence memo in which every figure cites the
CoinGecko endpoint it came from, and record its action as a second
transaction referencing the decision signature (WATCH = 0.001 SOL
devnet paper allocation, SKIP = auditable no-trade). A proof
dashboard replays the agent wallet from Solana RPC — not local
files — and checks the log-first invariant. As of 14 Dec: 28
decisions logged onchain, 21 paired decision→action proofs, 7
pre-executor decisions labelled honestly, 0 violations. The proof
dashboard replays the published agent wallet by default, so anyone
can verify it with no keypair and no funding. The agent
runs autonomously in a loop with failure backoff, never re-decides a
pool, and records data it cannot verify as an explicit gap instead
of inventing it.

## How CoinGecko API is used

CoinGecko is the only market-data source. Megafilter discovers new
Solana pools; Token Info provides FDV/market cap/volume; the Analyst
top-holders endpoint measures holder concentration; hourly OHLCV
gives price change over the pool's lifetime. Scoring, RED/AMBER
flags and every memo figure are computed from those responses, each
cited in the memo. Full endpoint table in the README.

## How Solana is used

Every decision is a Solana devnet Memo Program transaction, verified
by RPC readback before the agent may act. The action is a second
transaction referencing the decision signature, with action slot
strictly after decision slot, enforced in code. The proof dashboard
replays the agent wallet from RPC and pairs decisions with actions.
Devnet only; no real funds.

## Links

- Live demo / repo: `https://github.com/RanedoRizaldi/sentinel-solana-coingecko`
- Demo video (≤3 min): https://youtu.be/7mDOSL4r-lo?si=l3it5IHWlNgVH3Q_
- Agent wallet (devnet): `GuHwnSk3LofoaASMjGW9Hi7vE1apAd1a87zq13mnMCaD`

## Built during the hackathon

All Solana and CoinGecko code was built 8–15 Dec 2026 during Long
Tail. The log-first architecture pattern is adapted from the
author's earlier Hedera agent (Sentinel HCS, ETHGlobal); no code,
credentials or data from that project are reused. See README and
BUILD-LOG.md for per-day verification evidence.

## Pre-submit checklist (14–15 Dec)

- [x] Mock-judge 14 Dec: clean copy, README only — install, tests,
      CoinGecko smoke, zero-setup dashboard replay (28/21), live tick
      seq 28 end to end. One defect found & fixed same day: fresh-judge
      dashboard replayed an empty local wallet (pairs=0); it now
      defaults to the published agent wallet (`--wallet` for your own)
- [x] Demo video ≤3 min recorded per docs/DEMO-SCRIPT.md; owner supplied
      YouTube link 14 Dec 2026 15:00 WIB:
      https://youtu.be/7mDOSL4r-lo?si=l3it5IHWlNgVH3Q_
- [ ] Public GitHub repo created by owner; `.env`, keypair, `logs/`
      absent; `.env.example` placeholder only; key-leak grep clean
- [x] README status numbers refreshed 14 Dec (28 decisions, 21 proven)
- [x] Owner approval recorded before submitting — approved 14 Dec 2026 14:52 WIB
- [ ] Submitted by 15 Dec 19:00 WIB; confirmation screenshot saved

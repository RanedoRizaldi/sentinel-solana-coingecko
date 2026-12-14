# YouTube title & description — Sentinel Solana demo

Prepared 14 Dec 2026 for the owner upload. Copy each block exactly.

## Title

```text
Sentinel Solana — Auditable Long-Tail Token Scout | CoinGecko × Superteam Long Tail Demo
```

## Description

```text
Sentinel Solana is an autonomous agent that scouts newly created Solana liquidity pools with CoinGecko data — and logs every decision to Solana (devnet) BEFORE it acts.

Every tick, the agent screens new Solana pools with the CoinGecko megafilter (1–24h old, $10k–$500k reserve), enriches each candidate with Token Info, top holders, and hourly OHLCV, and scores liquidity plus holder concentration. RED security flags — for example one wallet holding over 30% — force a SKIP no matter how high the score is.

The decision is then written as a Solana Memo transaction and read back from chain. Only after that receipt exists does the agent publish its due-diligence memo and record its action as a second transaction referencing the decision signature: WATCH = a 0.001 SOL devnet paper allocation, SKIP = an auditable no-trade record.

A proof dashboard replays the agent wallet from Solana RPC — not local files — and checks the log-first invariant. As of 14 Dec 2026: 28 decisions logged onchain, 21 paired decision→action proofs, 7 pre-executor decisions labelled honestly, 0 violations. Anyone can replay the proof with no keypair and no funding.

Built during the CoinGecko × Superteam "Long Tail" hackathon (8–15 Dec 2026), AI Agents track.

GitHub repo: https://github.com/RanedoRizaldi/sentinel-solana-coingecko
Agent wallet (Solana devnet): GuHwnSk3LofoaASMjGW9Hi7vE1apAd1a87zq13mnMCaD

Devnet only — the paper allocation proves the log-before-act order. This is not real trading and the scores are not investment advice.

Market data by CoinGecko.

#Solana #CoinGecko #AIAgents #Superteam #Hackathon
```

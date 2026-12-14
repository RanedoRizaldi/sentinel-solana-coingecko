# Demo video script — Sentinel Solana (≤3 minutes)

Target runtime **2:40–2:55**. One continuous screen recording, English
narration, no cuts that hide waiting (speed-ramp a slow tick if needed
and say so). The story is one sentence: *the agent logs its decision
onchain before it acts, and you can verify the order yourself.*

## Before recording (checklist)

- [ ] Terminal font large; window shows only this repo. **Never show
      `.env`, the API key, or `devnet-keypair.json`.**
- [ ] `npm run dashboard:export` run once, dashboard open in a tab.
- [ ] One WATCH memo and one SKIP memo open in tabs
      (`logs/briefs/decision-20.md`, `logs/briefs/decision-26.md`).
- [ ] Solana Explorer (devnet) tab ready for the agent wallet.
- [ ] Dry-run the loop command once so the recording tick is not the
      first run of the day.

## Script

### 0:00–0:25 — The problem (dashboard on screen)

> "New Solana pools appear by the minute, and most long-tail launches
> are illiquid or controlled by a handful of wallets. Scout bots post
> 'watch this token' and ask you to trust them. Sentinel Solana is a
> scout you don't have to trust — it logs every decision to Solana
> *before* it acts, so its history can't be rewritten."

### 0:25–0:55 — How it decides (README "How CoinGecko API is used")

> "Every five minutes it screens new Solana pools with the CoinGecko
> megafilter — pools one to twenty-four hours old, ten to five hundred
> thousand dollars of reserve. For each candidate it pulls Token Info,
> top holders, and hourly OHLCV. Liquidity and holder concentration
> make the score; red flags — a top holder over thirty percent, top
> ten over fifty — force a skip no matter the score. Data the API
> can't provide yet is recorded as a gap, never invented."

### 0:55–1:45 — Live autonomous tick (terminal)

Run, on camera:

```bash
npm run tick:loop -- --interval=60 --limit=1
```

> "This is the agent running on its own. It found a fresh pool, scored
> it, and the first thing it did was write the decision as a Solana
> memo transaction and read it back. Only after that receipt existed
> did it publish the due-diligence memo and record its action — a
> paper allocation for a watch, an explicit no-trade for a skip. The
> action transaction references the decision signature, and its slot
> is strictly later. That ordering is enforced in code."

(Let one tick finish on camera; stop with Ctrl-C and show the clean
`LOOP DONE` line. If the tick is slow, speed-ramp and narrate over it.)

### 1:45–2:20 — Grounded memo (WATCH memo, then SKIP memo)

> "Every number in the memo cites the CoinGecko endpoint it came from.
> This watch scored ninety: two hundred ninety-nine thousand dollars
> of reserve, top ten holders just one point one six percent. And this
> skip looked liquid — two hundred five thousand in reserve — until
> top holders showed one wallet holding ninety-nine point nine six
> percent. The red flag overrode the score. That is the whole point:
> the agent shows its work, including what it could not verify."

### 2:20–2:50 — Proof anyone can replay (dashboard + explorer)

```bash
npm run dashboard:export
```

> "Finally, the proof dashboard replays the agent's wallet from Solana
> RPC — not from local files. Twenty of twenty-seven decisions are
> paired with a later action transaction; the first seven predate the
> executor and are labelled, not hidden; zero violations. Delete the
> agent's logs and this proof still replays from chain. Sentinel
> Solana: an autonomous scout whose decisions are grounded in
> CoinGecko data and auditable on Solana. Market data by CoinGecko."

## Fallbacks

- **Live tick finds no fresh pool / API slow:** narrate the most recent
  completed tick from the terminal scrollback and the exported
  dashboard; do not fake a tick.
- **RPC 429:** the loop backs off and continues — that is a feature;
  say so on camera instead of restarting.
- **Recording runs long:** cut the README segment first; never cut the
  live tick or the dashboard proof.

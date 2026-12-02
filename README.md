# NairaQuote Pay

**The payout agent that refuses to pay at a bad rate.**

**Live demo:** https://georgeonweb3.github.io/nairaquote-pay/ — watch the guard take a fair Textile quote, then refuse an attacked one. No wallet, no install.

A client pays 10 USDT. NairaQuote Pay converts it to cNGN on Textile FX and pays a named freelancer in Nigeria, in one tagged onchain flow on Celo mainnet. But only if the rate is fair. A bad rate gets refused, the run halts, and the freelancer keeps the difference.

**Worked example, live numbers from 2026-12-01:** Textile quoted 10 USDT → 14,456.82 cNGN at 1,445.68 NGN/USDT (fair mid 1,445.90, independent reference 1,370.89), fee $0.002. The guard took it: the rate sat 1.51 bps under fair value, inside the 62 bps tolerance, so the freelancer's total cost versus fair value is about a third of a cent on a $10 payout. Then the same guard was fed an attacked quote 150 bps under fair value. It refused. That quote would have taken $0.15 from the freelancer; the attacker's take was $0. Full receipts: [docs/live-run-2026-12-01.md](docs/live-run-2026-12-01.md). Run the attack yourself: `npm run demo:adversary`.

**Proof, in one line:** 60/60 tests pass, the guard is exercised against the live Textile RFQ preview, and every number in this README comes from a recorded run in `docs/`. Deterministic code owns the safety decision: `takeDecision` in `src/engine/taker.ts` refuses; the orchestration only proposes.

Current state: the code is built, tested, and demoed against live prices. On 2026-12-02 the event faucets were claimed into the agent wallet (0.25 CELO + 0.10 USD₮; receipts in [docs/faucet-claims-2026-12-02.md](docs/faucet-claims-2026-12-02.md)), the payee's own MiniPay wallet was confirmed, and the agent registered its ERC-8004 identity onchain: **agentId 10207**, tx [`0xa32e4b86…49fef0`](https://celoscan.io/tx/0xa32e4b86bd952d6811f7ad7b0820dfd4a0ea30da2645a950a7cba6da4949fef0), tag verified on-chain (receipt: [docs/registration-2026-12-02.md](docs/registration-2026-12-02.md)). **No live payout has happened yet**: the USD₮ faucet pays one 0.10 claim per wallet (repeat claims revert `AlreadyClaimed()`), which cannot clear the payout's $1 RFQ floor, so the first conversion waits on a ~0.9 USD₮ top-up. The wallet holds 0.209 CELO for the payout's gas. No numbers here are mocked.

## How a payout works

1. The agent reads the live Textile USDT_NGN book and an independent NGN/USD reference. Both feeds must be healthy or the run halts; if they disagree by more than 1,000 bps, no price is trusted.
2. It previews the USDT → cNGN conversion on Textile RFQ v2 (free, no signing).
3. In live mode it requests a firm quote (signing the EIP-712 `TakerControl` proof only if Textile answers 401), then the guard checks the firm rate against fair value.
4. It approves exactly `takerPays` to the Textile LimitOrderReactor, never unlimited, waits for the receipt, re-checks the quote expiry, and broadcasts the swap with the ERC-8021 tag appended.
5. It sends the cNGN received to the payee, tagged, in the same run, verifies the tag on both transactions, and writes the fill and payout to a JSONL ledger with both tx hashes.

## The guard

The guard converts only if the firm rate is no worse than fair value by more than the true cost of converting: fee + gas + tolerance (five cents or 10 bps of size, whichever is larger), hard-capped at 1% under fair value at any size. At $10 the band is 62 bps. Worse than that is a bad rate: the run halts, logs why, and cancels the quote.

This rule was recalibrated on 2026-12-01, and the receipts show why. The first version required the firm price to **beat** fair value by fee + gas + min edge. That is a trader's rule, and it refused every fair fill: on 2026-11-23 a quote 3 bps under mid was refused against a 102 bps requirement, and on 2026-12-01 a quote 0.43 bps **above** mid was refused against 502 bps. A taker receives the bid side, at or just under mid, so an agent that demands to beat mid can never pay anyone. The recalibrated guard bounds the freelancer's loss versus fair value instead. Before/after numbers: [docs/live-run-2026-12-01.md](docs/live-run-2026-12-01.md).

The rest of the safety surface:

- **No payee, no run.** The payout step refuses to start until `PAYEE_ADDRESS` is set, and this repo never invents one.
- **Exact approvals.** Approve exactly `takerPays` to the reactor, resetting to zero first for USDT-style tokens when a standing allowance is positive but short.
- **Tagged everything.** Every transaction carries the ERC-8021 attribution tag `celo_f92cf52450d6` via `withAttribution` where the wallet client is built (`src/wallet.ts`). Verify with `npm run check:tag`.
- **Safe by default.** `LIVE=0` is dry-run: scan, preview, log, send nothing. Execution happens only in `--once` mode with `LIVE=1`; the planning loop never executes, so a runaway loop can never double-pay.
- **Ledger first.** Every fill and payout is recorded to a JSONL ledger (`src/engine/ledger.ts`). The dashboard (`npm run dashboard`) shows payouts, cNGN delivered, and both tx hashes per payout. No payout, no numbers.

The engine (`src/engine/quote.ts`, `src/engine/taker.ts`) is pure functions, unit-tested and replayable against history.

## What is real and what is not

| Layer | State | Evidence |
| --- | --- | --- |
| Pricing | Real. Live Textile book mid + RFQ v2 preview, checked against an independent NGN/USD reference. | [live run](docs/live-run-2026-12-01.md), [dry run](docs/dry-run-2026-11-23.md) |
| Guard decisions | Real. `takeDecision` runs on live preview numbers in dry-run and on the firm quote in live mode. | `npm run demo:adversary` (PASS 2026-12-01) |
| Adversary quotes | Constructed inputs against the real guard. The −150 bps quote and poisoned feed are simulated attacks; the refusal and the $0 attacker take are computed by the deployed code. | `scripts/adversary-demo.ts` |
| Chain writes | Real, one so far. The ERC-8004 registration tx (`0xa32e4b86…49fef0`, block 84296394, 201,338 gas, 0.040770945 CELO) was sent through the tagged wallet client and its ERC-8021 tag verified on-chain. The tagged conversion + payout writes have not run yet. | [registration receipt](docs/registration-2026-12-02.md) |
| Money moved | No payout yet. Agent wallet holds 0.209229055 CELO + 0.10 USD₮ (faucet claims minus registration gas). The first payout waits on a ~0.9 USD₮ top-up to clear the $1 RFQ floor. | [Celoscan](https://celoscan.io/address/0x77fBd73F31ab04334e7BF7a9027e08fc81686cE2), [faucet receipts](docs/faucet-claims-2026-12-02.md) |
| Demo page | Real live quotes via a proxy Worker (`demo/worker.js`); falls back to the recorded 2026-12-01 run, labelled as recorded, if the fetch fails. | https://georgeonweb3.github.io/nairaquote-pay/ |

**The honest weakness:** onchain activity so far is the two faucet claims and the ERC-8004 registration (both 2026-12-02, the registration carrying the attribution tag); the tagged conversion and payout Stablecoin Corridors scores have not run yet. The remaining gap is small and specific: the USD₮ faucet allows one 0.10 claim per wallet, under the $1 RFQ floor, so the first conversion needs a ~0.9 USD₮ top-up to the agent wallet. Everything else is in place: payee wallet confirmed, identity registered, 0.209 CELO held for gas, payout script written and tested, guard accepts fair fills. A second weakness: fair value leans on the Textile book mid, and that book is routinely crossed by a few bps. Mitigations in code: crossed books beyond 25 bps are rejected as malformed, the 1,000 bps reference-divergence halt catches a lying feed, and the firm quote is re-checked before broadcast.

## Onchain

- Agent wallet: `0x77fBd73F31ab04334e7BF7a9027e08fc81686cE2` — [Celoscan](https://celoscan.io/address/0x77fBd73F31ab04334e7BF7a9027e08fc81686cE2)
- Chain: Celo mainnet (42220). Textile LimitOrderReactor `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3`; USDT `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e`; cNGN `0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f`.
- ERC-8021 attribution: tag `celo_f92cf52450d6` on every transaction, appended in `src/wallet.ts`; for Textile swaps the tag rides on `transactions.swap.data`.
- ERC-8004 identity: **registered** 2026-12-02 as **agentId 10207** (`eip155:42220:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432:10207`), tx [`0xa32e4b86…49fef0`](https://celoscan.io/tx/0xa32e4b86bd952d6811f7ad7b0820dfd4a0ea30da2645a950a7cba6da4949fef0), 201,338 gas, 0.040770945 CELO, tag verified on-chain. Registration file `agent.json` carries the `registrations` entry. Receipt: [docs/registration-2026-12-02.md](docs/registration-2026-12-02.md).
- Payee: George's brother Collins Agbe, a Nigerian freelancer. His own MiniPay wallet `0xa867CeA7D630bf8F552dBb412B73434258854789` was confirmed 2026-12-02, so the payout lands with a recipient outside the team.

## Run

```sh
npm install
npm test               # 60 tests: engine, RFQ, taker guard, payout, ledger
npm run typecheck      # tsc --noEmit
npm run check:tag      # prints the ERC-8021 tag and its data suffix
npm run pay:once       # one payout cycle (LIVE=0: preview + plan, nothing signed or sent)
npm run demo:adversary # live quote vs attacked quote vs poisoned feed, guard decides
npm run dev            # planning loop every 60s (planning only, never executes)
npm run dashboard      # read-only dashboard over the ledger (PORT, default 8787)
```

No `.env` or key is needed for the dry-run commands. On a slow connection, raise the feed timeout: `FEED_TIMEOUT_MS=90000 npm run pay:once` (the tick still halts safely on a stalled feed). For wallet commands, copy `.env.example` to `.env` and set `AGENT_PRIVATE_KEY` (must belong to the agent wallet above; `src/wallet.ts` refuses any other key) and `PAYEE_ADDRESS`.

Live run, only when the payee is set and the wallet holds USDT plus a little CELO for gas:

```sh
LIVE=1 npm run pay:once
```

## Receipts

- [Live run + adversary demo, 2026-12-01](docs/live-run-2026-12-01.md): recalibrated guard takes the fair fill (−1.51 bps), refuses the −150 bps attack ($0.15 protected, attacker take $0), halts on a poisoned feed (1,765 bps divergence). Gas measured read-only.
- [Dry run, 2026-11-23](docs/dry-run-2026-11-23.md): first live preview (10 USDT → 14,469.66 cNGN @ 1,446.97) and the refusal that exposed the guard miscalibration. Kept verbatim, with a recalibration note.
- [Faucet claims, 2026-12-02](docs/faucet-claims-2026-12-02.md): 0.25 CELO + 0.10 USD₮ claimed into the agent wallet; repeat USD₮ claims revert `AlreadyClaimed()`, which is why the first payout waits on a top-up.
- [ERC-8004 registration, 2026-12-02](docs/registration-2026-12-02.md): agentId 10207 minted, tx `0xa32e4b86…49fef0`, tag verified on-chain, 0.209 CELO remaining.
- Live payouts: none yet. The first one lands here with both tx hashes when the USD₮ top-up clears.

## Status

- [x] Tagged wallet client, live Textile + reference feeds, quoting engine, 60/60 tests, typecheck clean
- [x] Textile RFQ v2 client (preview, firm request, submit, status, cancel) + EIP-712 TakerControl proof
- [x] Guard recalibrated for payouts (2026-12-01): bounded loss vs fair value, 1% hard cap, adversary demo passing
- [x] Payout orchestration (firm quote → exact approve → tagged swap → tagged cNGN payout → ledger), dry-run verified against live preview
- [x] Live demo page with real quotes and runnable attacks
- [x] ERC-8004 registration file (`agent.json`)
- [x] Payee's own wallet confirmed (Collins Agbe, MiniPay, 2026-12-02)
- [x] Agent wallet funded for gas (event faucets claimed 2026-12-02; payout size waits on a ~0.9 USD₮ top-up)
- [x] ERC-8004 registration onchain (agentId 10207, tagged tx verified, 2026-12-02)
- [ ] First live payout, tag verified on both transactions

All code in this repository was written during the hackathon (from 20 Nov 2026). The pricing engine, feeds, and risk checks are ported from NairaQuote (the previous programme's entry) as reference and rewritten for the payout agent; the payout orchestration, RFQ client, guard recalibration, and adversary demo are new. MIT licensed.

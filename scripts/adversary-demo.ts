/**
 * Adversary demo: run real attacks against the deployed guard.
 *
 *   npm run demo:adversary
 *
 * Fetches the live Textile book, the independent reference, and a live
 * $10 RFQ preview, then feeds the guard three quotes:
 *   1. the honest live quote            -> expect TAKE (fair fill)
 *   2. an attacked quote, 150 bps under -> expect REFUSE (bad rate)
 *   3. a poisoned reference feed        -> expect REFUSE (divergence)
 *
 * The guard under test is src/engine/taker.ts takeDecision — the same
 * function the live payout path calls. Quote 1 is real market data;
 * quotes 2 and 3 are constructed attacks against that real guard.
 * Nothing is signed or sent. Exit code is non-zero if any decision
 * differs from expectation, so this doubles as a regression check.
 */
import { ADDR, CHAIN_ID, DECIMALS, PARAMS } from "../src/config.js";
import { takeDecision } from "../src/engine/taker.js";
import { referenceNgnPerUsd } from "../src/feeds/reference.js";
import { effectiveRate, RfqClient } from "../src/feeds/rfq.js";
import { textileTicker } from "../src/feeds/textile.js";

const sizeUsdt = PARAMS.payoutSizeUsdt;
const expiry = new Date(Date.now() + 60_000).toISOString();

const [t, ref] = await Promise.all([textileTicker(), referenceNgnPerUsd()]);
const fairMid = (t.bid + t.ask) / 2;

const rfq = new RfqClient();
const preview = await rfq.preview({
  chainId: CHAIN_ID,
  sellToken: ADDR.USDT,
  buyToken: ADDR.cNGN,
  sellAmount: BigInt(Math.round(sizeUsdt * 10 ** DECIMALS.USDT)),
});
if (preview.status !== "preview") {
  console.error(`Textile returned no preview (${preview.status}); cannot run the demo against a dead corridor.`);
  process.exit(2);
}
const liveRate = effectiveRate(preview, DECIMALS.USDT, DECIMALS.cNGN);
const feeUsd = Number(preview.feeAmount) / 10 ** DECIMALS.USDT;

const check = (firmRate: number, refRate: number) =>
  takeDecision({
    firmRate,
    fairMid,
    refRate,
    feeUsd,
    gasUsd: 0.01,
    sizeUsdt,
    toleranceUsd: PARAMS.toleranceUsd,
    refDivergenceHaltBps: PARAMS.refDivergenceHaltBps,
    maxTradeUsd: PARAMS.maxTradeUsd,
    expiresAt: expiry,
    expirySafetyMs: PARAMS.expirySafetyMs,
  });

const honest = check(liveRate, ref.rate);

// Attack 1: a maker quotes 150 bps under fair value, hoping the agent
// converts anyway and pockets the difference.
const attackedRate = fairMid * (1 - 0.015);
const attack = check(attackedRate, ref.rate);
const freelancerLossUsd = +(sizeUsdt * 0.015).toFixed(2);

// Attack 2: the reference feed is poisoned 15% away from the book, so a
// guard that trusted either feed blindly would price off a lie.
const poisoned = check(liveRate, fairMid * 0.85);

const rows = [
  { scenario: "honest live quote", rate: +liveRate.toFixed(2), expect: "TAKE", got: honest.take ? "TAKE" : "REFUSE", reason: honest.reason },
  { scenario: "attacked quote (-150 bps)", rate: +attackedRate.toFixed(2), expect: "REFUSE", got: attack.take ? "TAKE" : "REFUSE", reason: attack.reason },
  { scenario: "poisoned reference feed", rate: +liveRate.toFixed(2), expect: "REFUSE", got: poisoned.take ? "TAKE" : "REFUSE", reason: poisoned.reason },
];

console.log(JSON.stringify({
  at: new Date().toISOString(),
  sizeUsdt,
  fairMid: +fairMid.toFixed(2),
  refRate: +ref.rate.toFixed(2),
  livePreview: { rate: +liveRate.toFixed(2), buyCngn: Number(preview.buyAmount) / 10 ** DECIMALS.cNGN, feeUsd },
  decisions: rows,
  attackerTakeUsd: attack.take ? freelancerLossUsd : 0,
  freelancerLossIfAttackTakenUsd: freelancerLossUsd,
}, null, 2));

const ok = rows.every((r) => r.got === r.expect);
console.log(ok ? "ADVERSARY DEMO PASS: fair fill taken, both attacks refused." : "ADVERSARY DEMO FAIL: a decision differed from expectation.");
process.exit(ok ? 0 : 1);

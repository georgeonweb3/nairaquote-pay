/**
 * Taker decision rule — pure, unit-tested. Decides whether a firm Textile
 * quote is worth taking for a payout, and whether an approval is needed.
 *
 * The rule: convert only if the firm rate is no worse than fair value by
 * more than the true cost of converting — fee + gas + a bounded tolerance
 * (five cents or 10 bps of size, whichever is larger) — and never more
 * than 1% under fair value at any size. A rate worse than that is a bad
 * rate: the run halts, logs why, and the freelancer keeps the difference.
 *
 * Why this shape (recalibrated 2026-12-01): the first version required the
 * firm price to BEAT fair value by fee + gas + min edge. That is a trader's
 * rule, and it is wrong for a payout agent: a taker selling USDT receives
 * the bid side, at or just under mid, so the old rule refused every fair
 * fill (live proof: 2026-11-23, a quote 3 bps under mid refused against a
 * 102 bps requirement; 2026-12-01, a quote 0.43 bps ABOVE mid refused
 * against 502 bps). An agent that can never convert can never pay anyone.
 * The payout-correct guard bounds the freelancer's loss versus fair value
 * instead: worst case fee + gas + tolerance, hard-capped at 1% of the
 * payout. See docs/dry-run-2026-11-23.md and docs/live-run-2026-12-01.md.
 */
export interface TakeCheck {
  firmRate: number; // NGN per USDT the firm quote pays
  fairMid: number; // engine mid, NGN per USDT
  refRate?: number; // independent NGN/USD reference
  feeUsd: number; // protocol fee, USD
  gasUsd: number; // estimated gas for the conversion leg, USD
  sizeUsdt: number;
  toleranceUsd: number; // max leakage vs fair value tolerated on top of fee + gas, USD
  refDivergenceHaltBps: number;
  maxTradeUsd: number;
  expiresAt: string; // ISO accept cutoff
  expirySafetyMs: number;
  nowMs?: number;
}

export interface TakeDecision {
  take: boolean;
  reason: string;
  edgeBps: number; // firm rate vs fair mid, bps (negative = under fair value)
  costBps: number; // acceptance band: how far under fair value is still acceptable, bps
}

/** Hard ceiling on rate slippage vs fair value, at any size: 1%. */
export const MAX_RATE_TOLERANCE_BPS = 100;

export function takeDecision(c: TakeCheck): TakeDecision {
  const nowMs = c.nowMs ?? Date.now();
  if (!(c.sizeUsdt >= 1)) {
    return { take: false, reason: `halt: size ${c.sizeUsdt} USDT below the $1 RFQ floor`, edgeBps: 0, costBps: 0 };
  }
  if (c.sizeUsdt > c.maxTradeUsd) {
    return { take: false, reason: `halt: size ${c.sizeUsdt} USDT exceeds max trade ${c.maxTradeUsd} USDT`, edgeBps: 0, costBps: 0 };
  }
  if (!(c.firmRate > 0) || !(c.fairMid > 0)) {
    return { take: false, reason: "halt: unusable firm rate or fair mid", edgeBps: 0, costBps: 0 };
  }
  if (c.refRate) {
    const divBps = (Math.abs(c.fairMid - c.refRate) / c.refRate) * 1e4;
    if (divBps > c.refDivergenceHaltBps) {
      return { take: false, reason: `halt: mid/reference divergence ${divBps.toFixed(0)} bps exceeds ${c.refDivergenceHaltBps} bps`, edgeBps: 0, costBps: 0 };
    }
  }
  const expiresMs = Date.parse(c.expiresAt);
  if (!Number.isFinite(expiresMs) || nowMs + c.expirySafetyMs >= expiresMs) {
    return { take: false, reason: "halt: firm quote too close to expiry to broadcast safely", edgeBps: 0, costBps: 0 };
  }
  const edgeBps = ((c.firmRate - c.fairMid) / c.fairMid) * 1e4;
  // Tolerance scales with size (10 bps) with a five-cent floor, so big
  // payouts get tighter rate discipline and micro payouts stay sane.
  const toleranceUsd = Math.max(c.toleranceUsd, c.sizeUsdt * 0.001);
  const costBps = Math.min(
    ((c.feeUsd + c.gasUsd + toleranceUsd) / c.sizeUsdt) * 1e4,
    MAX_RATE_TOLERANCE_BPS,
  );
  const detail = `fee $${c.feeUsd.toFixed(4)} + gas $${c.gasUsd.toFixed(4)} + tolerance $${toleranceUsd.toFixed(2)} on $${c.sizeUsdt}`;
  if (edgeBps < -costBps) {
    return {
      take: false,
      reason: `halt: firm rate ${edgeBps.toFixed(2)} bps vs fair value is worse than fee + gas + tolerance ${costBps.toFixed(2)} bps (${detail}) — refusing a bad rate`,
      edgeBps,
      costBps,
    };
  }
  return {
    take: true,
    reason: `take: firm rate ${edgeBps.toFixed(2)} bps vs fair value, within fee + gas + tolerance ${costBps.toFixed(2)} bps (${detail})`,
    edgeBps,
    costBps,
  };
}

/**
 * Exact-amount approval logic. Approve exactly takerPays to the reactor,
 * never unlimited. USDT-style tokens reject approve(nonzero -> nonzero),
 * so when a standing allowance is positive but short, reset it to zero
 * first. Skip the approval entirely when the allowance already covers it.
 */
export function approvalNeeded(
  allowance: bigint,
  required: bigint,
): { needed: boolean; resetFirst: boolean } {
  const needed = allowance < required;
  return { needed, resetFirst: needed && allowance > 0n };
}

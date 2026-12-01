import { describe, expect, it } from "vitest";
import { approvalNeeded, takeDecision, type TakeCheck } from "../src/engine/taker.js";

// Base mirrors the 2026-12-01 live capture shape: $10 payout, fee $0.002,
// gas estimate $0.01, tolerance floor $0.05. Acceptance band at $10:
// (0.002 + 0.01 + 0.05) / 10 = 62 bps under fair value.
const base: TakeCheck = {
  firmRate: 1410,
  fairMid: 1380,
  refRate: 1370,
  feeUsd: 0.002,
  gasUsd: 0.01,
  sizeUsdt: 10,
  toleranceUsd: 0.05,
  refDivergenceHaltBps: 1000,
  maxTradeUsd: 500,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  expirySafetyMs: 5_000,
};

describe("takeDecision", () => {
  it("takes when the firm rate beats fair value", () => {
    const d = takeDecision(base);
    expect(d.take).toBe(true);
    expect(d.reason).toContain("take:");
    // Edge (1410-1380)/1380 = 217.4 bps; band (0.062/10) = 62 bps.
    expect(d.edgeBps).toBeCloseTo(217.39, 1);
    expect(d.costBps).toBeCloseTo(62, 1);
  });

  it("takes a fair quote a few bps under fair value (the live 2026-12-01 shape)", () => {
    // Live capture: rate 1.54 bps under fair mid on $10. The pre-2026-12-01
    // rule refused this; a payout agent must take it.
    const d = takeDecision({ ...base, firmRate: 1380 * (1 - 0.000154) });
    expect(d.take).toBe(true);
    expect(d.edgeBps).toBeCloseTo(-1.54, 1);
  });

  it("refuses a bad rate 150 bps under fair value", () => {
    const d = takeDecision({ ...base, firmRate: 1380 * 0.985 });
    expect(d.take).toBe(false);
    expect(d.reason).toContain("refusing a bad rate");
    expect(d.edgeBps).toBeCloseTo(-150, 0);
  });

  it("takes just inside the tolerance boundary and halts just past it", () => {
    // Band is 62 bps at $10: -61.9 bps takes, -62.1 bps halts. (Exact
    // -62.00 is float-fragile to construct, so the test straddles it.)
    expect(takeDecision({ ...base, firmRate: 1380 * (1 - 0.00619) }).take).toBe(true);
    expect(takeDecision({ ...base, firmRate: 1380 * (1 - 0.00621) }).take).toBe(false);
  });

  it("caps the acceptance band at 100 bps at micro sizes", () => {
    // At $2 the raw band would be 302 bps; the 1% ceiling binds instead.
    const micro = { ...base, sizeUsdt: 2, feeUsd: 0.0004 };
    expect(takeDecision({ ...micro, firmRate: 1380 * (1 - 0.005) }).take).toBe(true); // -50 bps
    const d = takeDecision({ ...micro, firmRate: 1380 * 0.985 }); // -150 bps
    expect(d.take).toBe(false);
    expect(d.costBps).toBeCloseTo(100, 1);
  });

  it("tightens the band as size grows (tolerance scales at 10 bps)", () => {
    // At $500: tolerance = max($0.05, $0.50) = $0.50; band = (0.10+0.01+0.50)/500 = 12.2 bps.
    const big = { ...base, sizeUsdt: 500, feeUsd: 0.1 };
    expect(takeDecision({ ...big, firmRate: 1380 * (1 - 0.001) }).take).toBe(true); // -10 bps
    expect(takeDecision({ ...big, firmRate: 1380 * (1 - 0.002) }).take).toBe(false); // -20 bps
  });

  it("halts when the mid diverges sharply from the reference", () => {
    const d = takeDecision({ ...base, refRate: 1100 }); // ~25% away
    expect(d.take).toBe(false);
    expect(d.reason).toContain("divergence");
  });

  it("still takes when the reference is a typical ~1% away", () => {
    const d = takeDecision({ ...base, refRate: 1366 });
    expect(d.take).toBe(true);
  });

  it("halts when the quote is too close to expiry to broadcast safely", () => {
    const d = takeDecision({
      ...base,
      expiresAt: new Date(Date.now() + 2_000).toISOString(),
    });
    expect(d.take).toBe(false);
    expect(d.reason).toContain("expiry");
  });

  it("halts below the $1 RFQ floor and above the max trade", () => {
    expect(takeDecision({ ...base, sizeUsdt: 0.5 }).take).toBe(false);
    expect(takeDecision({ ...base, sizeUsdt: 501 }).take).toBe(false);
    // At $1 a fair rate still takes (within the 1% ceiling); a bad rate halts.
    expect(takeDecision({ ...base, sizeUsdt: 1, feeUsd: 0.0002 }).take).toBe(true);
    expect(
      takeDecision({ ...base, sizeUsdt: 1, feeUsd: 0.0002, firmRate: 1380 * 0.985 }).take,
    ).toBe(false);
  });

  it("halts on an unusable firm rate or mid", () => {
    expect(takeDecision({ ...base, firmRate: 0 }).take).toBe(false);
    expect(takeDecision({ ...base, fairMid: Number.NaN }).take).toBe(false);
  });
});

describe("approvalNeeded", () => {
  it("approves exactly when the allowance is short, reset first only when positive", () => {
    expect(approvalNeeded(0n, 10_000_000n)).toEqual({ needed: true, resetFirst: false });
    expect(approvalNeeded(5_000_000n, 10_000_000n)).toEqual({ needed: true, resetFirst: true });
    expect(approvalNeeded(10_000_000n, 10_000_000n)).toEqual({ needed: false, resetFirst: false });
    expect(approvalNeeded(99_000_000n, 10_000_000n)).toEqual({ needed: false, resetFirst: false });
  });
});

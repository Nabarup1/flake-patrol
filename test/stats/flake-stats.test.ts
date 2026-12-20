import { describe, expect, it } from "vitest";
import {
  formatOdds,
  luck,
  requiredRuns,
  verificationPlan,
  wilson,
} from "../../src/stats/flake-stats.ts";

describe("flake-stats", () => {
  it("wilson score interval", () => {
    const res = wilson(14, 50);
    expect(res.lo).toBeCloseTo(0.17474, 4);
    expect(res.hi).toBeCloseTo(0.41665, 4);

    const res2 = wilson(1, 200);
    expect(res2.lo).toBeCloseTo(0.000883, 5);
  });

  it("requiredRuns", () => {
    expect(requiredRuns(0.17474, 0.99)).toBe(24);
    expect(requiredRuns(0.002, 0.99)).toBe(2301);
  });

  it("luck", () => {
    expect(luck(0.002, 1500)).toBeCloseTo(0.04964, 4);
  });

  it("verificationPlan", () => {
    const plan = verificationPlan(
      { failures: 1, runs: 200 },
      { confidence: 0.99, maxRuns: 1500 },
    );
    expect(plan.runs).toBe(1500);
    expect(plan.capped).toBe(true);
    expect(plan.achievedConfidence).toBeCloseTo(0.9504, 4);
  });

  it("formatOdds", () => {
    expect(formatOdds(0.005)).toBe("≤ 1%");
    expect(formatOdds(1 / 2000)).toBe("1 in 2,000");
    expect(formatOdds(1e-10)).toBe("< 1 in a billion");
  });

  it("handles runs = 0", () => {
    expect(wilson(0, 0)).toEqual({ p: 0, lo: 0, hi: 0 });
  });

  it("validates requiredRuns inputs", () => {
    expect(() => requiredRuns(0, 0.99)).toThrow();
    expect(() => requiredRuns(0.1, 1)).toThrow();
  });
});

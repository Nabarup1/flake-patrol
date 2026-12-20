/**
 * Wilson score interval for the failure rate.
 * Handle runs = 0 by returning 0 rates.
 */
export function wilson(failures: number, runs: number, z = 1.959964) {
  if (runs === 0) return { p: 0, lo: 0, hi: 0 };
  const p = failures / runs;
  const denominator = 1 + z ** 2 / runs;
  const center = p + z ** 2 / (2 * runs);
  const spread = z * Math.sqrt((p * (1 - p) + z ** 2 / (4 * runs)) / runs);
  return {
    p,
    lo: Math.max(0, (center - spread) / denominator),
    hi: Math.min(1, (center + spread) / denominator),
  };
}

/**
 * Returns ceil(ln(1 - confidence) / ln(1 - pRef)).
 */
export function requiredRuns(pRef: number, confidence: number): number {
  if (pRef <= 0 || pRef >= 1)
    throw new Error("pRef must be between 0 and 1 (exclusive)");
  if (confidence <= 0 || confidence >= 1)
    throw new Error("confidence must be between 0 and 1 (exclusive)");
  return Math.ceil(Math.log(1 - confidence) / Math.log(1 - pRef));
}

/**
 * Returns max(wilson(...).lo, floor).
 */
export function referenceRate(
  failures: number,
  runs: number,
  floor = 0.002,
): number {
  const { lo } = wilson(failures, runs);
  return Math.max(lo, floor);
}

/**
 * The chance that a still-broken test passed every run by luck.
 */
export function luck(pRef: number, cleanRuns: number): number {
  return (1 - pRef) ** cleanRuns;
}

/**
 * Returns { pRef, required, capped, runs, achievedConfidence }.
 */
export function verificationPlan(
  { failures, runs: currentRuns }: { failures: number; runs: number },
  { confidence, maxRuns }: { confidence: number; maxRuns: number },
) {
  const pRef = referenceRate(failures, currentRuns);
  const required = requiredRuns(pRef, confidence);
  const capped = required > maxRuns;
  const runs = Math.min(required, maxRuns);
  const achievedConfidence = 1 - luck(pRef, runs);
  return { pRef, required, capped, runs, achievedConfidence };
}

/**
 * Human-readable odds or percentage.
 */
export function formatOdds(probability: number): string {
  if (probability <= 1e-9) return "< 1 in a billion";
  if (probability <= 0.001) {
    return `1 in ${Math.round(1 / probability).toLocaleString()}`;
  }
  if (probability <= 0.01) return "≤ 1%";
  return `${Math.round(probability * 100)}%`;
}

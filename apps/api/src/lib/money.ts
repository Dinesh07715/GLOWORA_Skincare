/** All money is stored and computed as whole paise (1 rupee = 100 paise). No floating point rupees anywhere. */
export const rupees = (paise: number) => (paise / 100).toFixed(2);
export const formatINR = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const pct = (amount: number, percent: number) => Math.round((amount * percent) / 100);

/** Splits `total` across weights so that the parts always add up to exactly `total`, and none exceeds its cap (its weight). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const t = Math.min(total, sum);
  const raw = weights.map((w) => (t * w) / sum);
  const out = raw.map(Math.floor);
  let left = t - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; if (out[i]! < weights[i]!) { out[i]!++; left--; } }
  return out;
}

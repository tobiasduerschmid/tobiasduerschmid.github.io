// How result readings turn measurements into numbers and words: unmeasured values stay null, and every
// formatted number keeps a small positive value from reading as zero and a strict share from reading as 0% or 100%.

export const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const small = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });

export const isNumber = value => typeof value === 'number' && Number.isFinite(value);
export const orNull = value => (isNumber(value) ? value : null);
/** The mean of an estimate over runs, or null when nothing was sampled. */
export const estimate = stats => (stats?.n ? orNull(stats.mean) : null);

/** The mean of several `{ n, meanMs }` parts weighted by their counts, or null when no part has a sample. */
export function weightedMean(parts) {
  let total = 0;
  let weight = 0;
  for (const { n, meanMs } of parts) {
    if (!n || !isNumber(meanMs)) continue;
    total += n * meanMs;
    weight += n;
  }
  return weight ? total / weight : null;
}

/** Milliseconds at a precision that keeps a small positive time from reading as zero. */
export function ms(value) {
  const format = Math.abs(value) >= 100 ? grouped : Math.abs(value) >= 1 || value === 0 ? precise : small;
  return `${format.format(value)} ms`;
}

export const count = (value, singular, plural = `${singular}s`) => `${grouped.format(value)} ${value === 1 ? singular : plural}`;

/** A whole percentage that never rounds a strict share up to 100% or down to 0%. */
export function percent(share) {
  const whole = Math.round(share * 100);
  if (share > 0 && whole === 0) return 'less than 1%';
  if (share < 1 && whole === 100) return 'more than 99%';
  return `${whole}%`;
}

/** A percentage to one decimal, for estimates, that never rounds a strict share to 100% or 0%. */
export function finePercent(share) {
  const tenths = Math.round(share * 1000) / 10;
  if (share > 0 && tenths === 0) return 'less than 0.1%';
  if (share < 1 && tenths === 100) return 'more than 99.9%';
  return `${precise.format(tenths)}%`;
}

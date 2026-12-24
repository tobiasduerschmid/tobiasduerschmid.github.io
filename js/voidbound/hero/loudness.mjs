/**
 * How loud a recording is at each moment, for a mouth that follows it. The student's questions have no word timing, and
 * this needs none: a line that is recorded again is followed as it is.
 *
 * - `loudness(samples, rate)` → `(seconds) → 0 … 1`, against the loud syllables of the same recording.
 * - `loudnessOf(url)` → Promise of the same, for a recording to fetch.
 */
const STEP = .025;
const RATE = 16000;

export function loudness(samples, rate) {
  const size = Math.round(STEP * rate);
  const levels = Array.from({ length: Math.ceil(samples.length / size) }, (_, step) => {
    const part = samples.subarray(step * size, (step + 1) * size);
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
  });
  const loud = levels.toSorted((a, b) => a - b)[Math.floor(levels.length * .97)] || 1;
  return seconds => Math.min(1, (levels[Math.floor(seconds / STEP)] ?? 0) / loud);
}

export async function loudnessOf(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('No recording at ' + url);
  const decoded = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await response.arrayBuffer());
  return loudness(decoded.getChannelData(0), RATE);
}

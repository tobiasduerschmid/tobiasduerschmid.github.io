// Exercise 2 on one board (tmp/stargazer-exercise-2/design.md, sections 6 and 7): what a replay measures, the
// scenarios' default measures, and the kind of result Kite reacts to after a replay.
import { PRIMES, lastNight, tonight } from './new-instrument-board-recordings.mjs';
import { checkPipes, replay } from './new-instrument-board-replay.mjs';
import { NEEDS, familyOf, stagesOf } from './new-instrument-board-design.mjs';

/** The scenarios' measures as the design sets them; the student may set others. */
// Nine in ten dims with heat, Sophia's own share (script review A4); a wait in a pipe beyond half a second means the
// chain has stopped keeping up, and its lines come after the next burst.
export const LIMITS = Object.freeze({ minutesToDawn: 70, heatShare: 0.9, longestWaitMs: 500 });
/** A heat change smaller than this, in the heat camera's units, reads "the plates did not warm". */
export const SAME_HEAT = 10;
/**
 * The heat camera was switched on tonight and its own glow still drifts. Without Calibrate the plates' level, while
 * closed, rises from burst to burst; a rise of more than this between the first line and the last reads "the plates
 * seem to warm through the night" (script review A2).
 */
export const LEVEL_DRIFT = 20;

const statsOf = values => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return { median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
};
/** Each of the star's bursts with the report line that covers it most, or null. */
function linesFor(result) {
  const { star } = result.recording;
  return star.bursts.map((burst, i) => {
    let line = null, most = 0;
    for (const l of result.report) { const overlap = Math.min(l.end, burst.end) - Math.max(l.start, burst.start); if (overlap > most) { most = overlap; line = l; } }
    return { burst, line, deadline: star.bursts[i + 1]?.end ?? Infinity };
  });
}

/** Last night: the report shall list the primes from 2 to 157 in order, each line before the next burst ends. */
export function measureLastNight(result) {
  const counts = result.report.map(line => line.count);
  const lateLines = linesFor(result).filter(({ line, deadline }) => !line || line.at > deadline).length;
  return { primesInOrder: counts.length === PRIMES.length && counts.every((c, i) => c === PRIMES[i]), counts, lateLines };
}

/** Tonight's tail: the counts, how many dims got a heat reading, what heat and laser say, how late the lines are. */
export function measureTonight(result) {
  const lines = result.report;
  const heat = lines.map(l => l.partners.heat).filter(Boolean);
  return {
    countsRight: lines.length === result.recording.star.bursts.length && lines.every((l, i) => l.count === result.recording.star.bursts[i].count),
    dims: result.recording.star.dims.length,
    heatDims: heat.reduce((s, h) => s + h.dims, 0),
    heatLevels: heat.map(h => h.level),
    heatDrifts: heat.length > 1 && Math.abs(heat.at(-1).level - heat[0].level) > LEVEL_DRIFT,
    heatSays: { warmer: heat.filter(h => h.change > SAME_HEAT).length, cooler: heat.filter(h => h.change < -SAME_HEAT).length, same: heat.filter(h => Math.abs(h.change) <= SAME_HEAT).length },
    laserMm: lines.map(l => l.partners.laser?.change ?? null),
    lateMs: statsOf(linesFor(result).filter(x => x.line).map(x => x.line.at - x.burst.end)),
    longestWaitMs: Math.max(...Object.values(result.processors).map(p => p.longestWaitMs)),
  };
}

/**
 * The kind of result of a design (design section 7, Support), from both recordings, with `minutes` the Kite's minutes
 * it took. The first kind that applies, in this order: 'refused-pipe', 'open-port', 'filter-missing', 'filter-twice',
 * 'last-night-broken', 'last-night-late', 'tonight-wrong', 'no-heat-matched', 'too-few-matched', 'not-keeping-up',
 * 'over-the-clock', then 'holds' with its `family` (familyOf).
 */
export function kindOfResult(design, { minutes, limits = LIMITS } = {}) {
  for (const recording of [lastNight(), tonight()]) {
    const { refusals } = checkPipes(design, recording);
    if (refusals.some(r => r.problem !== 'open-port')) return { kind: 'refused-pipe' };
    if (refusals.length) return { kind: 'open-port' };
  }
  const stages = stagesOf(design);
  for (const [branch, has] of Object.entries(stages)) {
    if (NEEDS[branch].some(stage => !has.includes(stage))) return { kind: 'filter-missing' };
    if (new Set(has).size < has.length) return { kind: 'filter-twice' };
  }
  const night = measureLastNight(replay(design, lastNight()));
  if (!night.primesInOrder) return { kind: 'last-night-broken' };
  if (night.lateLines) return { kind: 'last-night-late' };
  const tail = measureTonight(replay(design, tonight()));
  const laserWrong = stages.laser && tail.laserMm.some(mm => mm === null || mm > -1 || mm < -10);
  if (!tail.countsRight || tail.heatSays.warmer || tail.heatSays.cooler || tail.heatDrifts || laserWrong) return { kind: 'tonight-wrong' };
  if (stages.heat && tail.heatDims === 0) return { kind: 'no-heat-matched' };
  if (stages.heat && tail.heatDims < limits.heatShare * tail.dims) return { kind: 'too-few-matched' };
  if (tail.longestWaitMs > limits.longestWaitMs) return { kind: 'not-keeping-up' };
  if (minutes > limits.minutesToDawn) return { kind: 'over-the-clock' };
  return { kind: 'holds', family: familyOf(design) };
}

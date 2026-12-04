// Lay out the first run's availability timeline as bands: each interval and each watchdog decision as a share
// of the run, so a renderer only scales them. Pure: the engine's timeline in, plain data out. A band keeps its
// first `limit` intervals, and `omitted` says how many it and the engine left out.

const share = (timeMs, horizonMs) => (horizonMs > 0 ? Math.min(1, Math.max(0, timeMs / horizonMs)) : 0);

function band(row, marks, horizonMs, limit) {
  const shown = row.intervals.slice(0, limit);
  const cutAtMs = shown.length < row.intervals.length ? shown.at(-1)?.toMs ?? 0 : Infinity;
  return {
    id: row.id, role: row.role,
    segments: shown.map(({ state, fromMs, toMs }) => ({
      state, start: share(fromMs, horizonMs), width: share(toMs - fromMs, horizonMs), fromMs, toMs,
    })),
    marks: marks.filter(mark => mark.component === row.id && mark.timeMs <= cutAtMs)
      .map(({ timeMs, kind, watchdog }) => ({ at: share(timeMs, horizonMs), kind, watchdog, timeMs })),
  };
}

/**
 * Bands of `timeline` (the engine's `availabilityTimeline`): `{ rows: [{ id, role, segments, marks }], omitted }`.
 * `start`, `width` and `at` are shares of the horizon from 0 to 1. A mark sits on the band of the component it
 * concerns and is left out with the intervals after the cut.
 */
export function timelineBands(timeline, limit = 60) {
  const horizonMs = timeline.horizonMs;
  const rows = timeline.rows.map(row => band(row, timeline.marks ?? [], horizonMs, limit));
  const cut = timeline.rows.reduce((total, row) => total + Math.max(0, row.intervals.length - limit), 0);
  return { rows, omitted: (timeline.omitted ?? 0) + cut };
}

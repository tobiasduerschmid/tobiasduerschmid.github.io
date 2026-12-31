// Consecutive shots that use one set. A later return to it needs its own
// list of views. Respect the same left-closed cut points as sceneAt.
export function runsFrom(shots, makerOf, time) {
  const runs = [];
  const first = Math.max(0, shots.findLastIndex(shot => shot.from <= time));
  for (let i = first; i < shots.length; i++) {
    const shot = shots[i], make = makerOf(shot);
    if (runs.at(-1)?.make === make) runs.at(-1).shots.push(shot);
    else runs.push({ make, shots:[shot] });
  }
  return runs;
}

// The reef includes an evening set, a row of flowers and an insert with
// a different camera. A seek can enter on any one of those layouts.
export function firstViews({ make, shots }) {
  const seen = new Set();
  return shots.filter(shot => {
    const view = make.layout?.(shot);
    if (seen.has(view)) return false;
    seen.add(view);
    return true;
  });
}

export function openingViews(time, [now, next]) {
  // The viewer already has the current picture. Prepare any new layouts
  // in this run and the entrance to a set that follows closely behind it.
  const views = now ? firstViews(now).slice(1) : [];
  if (next && next.shots[0].from - time <= (next.make.lead ?? 14)) views.push(...firstViews(next));
  return views;
}

// Keep a returning set if it would already need to be loading again.
// The short trip to the window between two visits to the garden reuses
// the same room, water, actors and light programs.
export function withinReach(runs, time, limit) {
  return runs.filter(({ make, shots }, i) => i < limit || shots[0].from - time <= (make.lead ?? 0));
}

// Short inserts should not have to load the whole scene that follows.
// Start the nearest missing view. Do not turn or relight the active set.
export function nextRun([current, ...upcoming], time, loaded, due) {
  if (!current || time < (current.make.protectUntil ?? 0)) return;
  return upcoming.find(({ make, shots }) => {
    if (make === current.make || shots[0].from - time > (make.lead ?? 20)) return false;
    if (!loaded.has(make)) return true;
    return make.layout && firstViews({ make, shots }).some(due);
  });
}

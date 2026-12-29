// The motion is authored at 24 pictures per second. Keep the sharpest picture that can
// sustain that cadence. A display that runs at 24 or 30 Hz is already keeping up.
const steps = [
  [2, 3840], [2, 2880], [2, 2208],
  [1, 1600], [1, 1344],
  [0, 1280], [0, 960], [0, 736], [0, 544],
];
const late = 45, veryLate = 75, early = 23, budget = 38;
const first = level => steps.findIndex(([detail]) => detail === level);

// A rung must help even on a small screen. Within a detail level, shed pixels.
// Changing level already cuts geometry, lighting and samples, so keep the resolution if it fits.
function widthAt(screen, start, step) {
  let width = Math.min(screen, steps[start][1]);
  for (let i = start + 1; i <= step; i++) {
    if (steps[i][0] === steps[i - 1][0]) width = Math.min(width, Math.max(544, width * .82));
    width = Math.min(width, steps[i][1]);
  }
  return width;
}

/** A clock in milliseconds and the playhead in seconds. No measurement during a seek,
 * while preparing other sets, or in a hidden tab. A locked take never changes detail. */
export function frameBudget(level, locked = false, forecast, initial = level) {
  const start = first(level);
  let step = first(Math.min(initial,level)), previous, shot, quietUntil = 0, paused = true;
  let missed = 0, severe = 0, headroom = 0, busy = 0, retry = 0, raised;
  let nextChange = 0, nextEstimate = 0, target = start, due = Infinity, spare = false;
  let keepFree = 0, consecutive = 0;
  function clear() {
    missed = severe = headroom = busy = quietUntil = 0;
  }
  function adjust(to, now) {
    if (step === to) return;
    if (to < step) raised = now;
    // A failed attempt to go up should not cause pulsing in a long shot.
    else if (raised !== undefined && now - raised < 2600) {
      retry = now + 12000;
      raised = undefined;
    }
    step = Math.min(steps.length - 1, to);
    nextChange = now + 500;
    nextEstimate = 0;
    clear();
  }
  function lookAhead(time, now, screen) {
    if (!forecast || now < nextEstimate) return;
    nextEstimate = now + 150;
    const choices = steps.map(([level], i) => ({ level, width:widthAt(screen,start,i) }));
    target = start;
    due = Infinity;
    spare = false;
    // Meet every deadline, including a nearer rise before the largest one.
    for (const {at,costs} of forecast(time,choices)) {
      let needed = start;
      while (needed < choices.length-1 && costs[needed] > budget) needed++;
      target = Math.max(target,needed);
      if (needed > step) due = Math.min(due, at-.65-.55*(needed-step));
      if (at <= time) spare = costs[step] < early;
    }
  }
  function measure(gap, now, disturbed, time) {
    // Spread changes across the lead-in, with time to settle before the busy
    // passage. A prediction may ask for several steps but never takes two at once.
    if (target > step && now >= nextChange && time >= due) {
      adjust(step+1,now);
      return;
    }
    if (disturbed) {
      // Ask preparation to yield, briefly, before blaming the picture for a slow load.
      busy = gap > late ? busy + 1 : 0;
      if (busy >= 5 && !quietUntil) quietUntil = now + 700;
      return;
    }
    busy = 0;
    missed = gap > late ? missed + 1 : Math.max(0, missed - 2);
    severe = gap > veryLate ? severe + 1 : Math.max(0, severe - 2);
    // On a 24 or 30 Hz display, only a measured render tells us the card is idle.
    headroom = gap < early || (gap <= late && spare) ? headroom + gap : Math.max(0, headroom - 5*gap);
    if (severe >= 5) adjust(step + (gap > 105 ? 2 : 1), now);
    else if (missed >= 11) adjust(step + 1, now);
    else if (step > target && headroom >= 2500 && now >= retry) adjust(step - 1, now);
  }
  return {
    get level() { return steps[step][0]; },
    get quiet() { return quietUntil > 0; },
    get playing() { return !paused; },
    width(screen) { return widthAt(screen, start, step); },
    // A late frame or a long CPU submission reserves the next few frames
    // for playback. Keep one in three free to calibrate without preparation.
    room(now) { return !quietUntil && consecutive < 2 && now > keepFree; },
    finished(now) {
      if (previous && now-previous.now > 11) keepFree = Math.max(keepFree,now+100);
    },
    note(name, time, now, worked = -Infinity, hidden = false, screen = 3840) {
      const gap = now - previous?.now, advance = time - previous?.time;
      paused = hidden || !(gap > 0 && gap < 750 && advance > 0 && advance < .08 + gap*.002);
      const changed = name !== shot;
      if (changed) { retry = 0; raised = undefined; }
      if (quietUntil && now >= quietUntil) quietUntil = busy = 0;
      if (paused || changed) {
        clear();
        consecutive = 0;
        nextEstimate = 0;
      } else {
        const disturbed = worked >= previous.now;
        consecutive = disturbed ? consecutive+1 : 0;
        if (gap > late) keepFree = now+120;
        if (!locked) {
          lookAhead(time, now, screen);
          measure(gap, now, disturbed, time);
        }
      }
      previous = hidden ? undefined : { now, time };
      shot = name;
    },
  };
}

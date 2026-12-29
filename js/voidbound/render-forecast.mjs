// The workload sheet follows the edit in seconds within each shot. No device
// timing lives in the sheet. A device learns what a unit of this work costs now.
const lead = 4;
const clamp = (n,low,high) => Math.max(low,Math.min(high,n));

// Command processing and transformed primitives don't get cheaper with fewer
// pixels. Full-screen work does, while reflections and shadows have their
// own targets. Point sprites do less vertex work than solid triangles.
export function renderWork(section,level,width,counts) {
  const [primitives,draws,pixels,fixed] = section[level+1];
  const visible = counts ? (counts.triangles + .35*counts.points + .5*counts.lines)/1000 : primitives;
  const calls = counts?.calls ?? draws;
  const area = (width/1280)**2;
  return .35 + .0008*visible + .012*calls + pixels*area + fixed;
}

function schedule(shots,work) {
  const boundaries = [];
  for (const {name,from,duration} of shots) {
    const rows = work[name];
    if (!rows) {
      boundaries.push({ at:from, section:null });
      continue;
    }
    for (const section of rows) if (section[0] < duration)
      boundaries.push({ at:from+section[0], section });
  }
  return boundaries;
}

function sectionAt(events,time) {
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const mid = (lo+hi) >> 1;
    if (events[mid].at <= time) lo = mid+1;
    else hi = mid;
  }
  return lo-1;
}

/** Calibrate against completed frames, never shader compilation, a seek or
 * the display's refresh interval. Repeated outside GPU load matters while
 * it's there. An isolated stall cannot drag the whole film down with it. */
export function renderForecast(shots, work) {
  const events = schedule(shots,work), samples = [];
  let rate, last = -Infinity;
  function observe({ time, level, width, counts }, milliseconds) {
    const section = events[sectionAt(events,time)]?.section;
    if (!section || !(milliseconds > 0 && milliseconds < 750)) return;
    if (time < last || time-last > 1) {
      samples.length = 0;
      rate = undefined;
    }
    last = time;
    const cost = renderWork(section,level,width,counts);
    samples.push(milliseconds/cost);
    if (samples.length > 11) samples.shift();
    if (samples.length < 5) return;
    const middle = [...samples].sort((a,b)=>a-b)[samples.length >> 1];
    if (rate === undefined) rate = middle;
    else rate += .18*(clamp(middle,rate*.4,rate*2.5)-rate);
  }
  function plan(time,choices) {
    const result = [];
    if (!rate || time-last > 1 || time < last) return result;
    for (let i=Math.max(0,sectionAt(events,time)); i<events.length; i++) {
      const {section,at} = events[i];
      if (at > time + lead) break;
      if (!section) continue;
      const costs = choices.map(({level,width}) => rate*renderWork(section,level,width));
      result.push({at,costs});
    }
    return result;
  }
  return { observe, plan };
}

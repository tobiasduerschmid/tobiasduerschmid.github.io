import { openingAudio } from './opening-cues.mjs';
import { jumpStart } from './flight-clock.mjs';

export const dockStop = 10.44;

// Milliseconds to settle into the shot, hold the last reaction and dissolve
// the outgoing frame. The score opens the film over the star before Sophia
// speaks. Shorten the holds after the jump to fit the emergency report
// into the score, keeping both silent groups of pulses in full.
const beats = {
  lost:           [ 410,  590, 1400],
  shipyard:       [ 390,  590, 1400],
  preface:        [ 390,  580, 1400],
  distress:       [ 390,  590, 1200],
  crossing:       [ 390, 1400,  570],
  'arrival-dark': [ 950,  390,  920],
  charter:        [1500,  390, 1100],
  'air-loss':     [ 950,  390,  940],
  kite:           [ 320,  390,  930],
  reunion:        [1670, 2600, 1590],
  'your-watch':   [ 320,  440, 1030],
};

export const blackout = 1350;

export function timing(id) {
  const [lead, tail, dissolve] = beats[id] ?? [380, 580, 530];
  return { lead, tail, dissolve };
}

// Join camera marks with continuous velocity. The harmonic mean preserves
// forward motion even when two adjacent stretches have very different speeds.
function trajectory(...marks) {
  const keys = [[0, 0], ...marks];
  const slopes = marks.map(([time, value], i) => (value - keys[i][1]) / (time - keys[i][0]));
  const tangent = slopes.map((s, i) => i ? 2*s*slopes[i-1]/(s+slopes[i-1]) : s);
  tangent.push(slopes.at(-1));
  return seconds => {
    const i = marks.findIndex(([time]) => time >= seconds);
    if (i < 0) return marks.at(-1)[1] + (seconds - marks.at(-1)[0]) * tangent.at(-1);
    const [a, start] = keys[i];
    const [b, end] = marks[i];
    const t = (seconds-a)/(b-a);
    const speed = (1-t)*tangent[i] - t*tangent[i+1];
    return start + (end-start)*t*t*(3-2*t) + (b-a)*t*(1-t)*speed;
  };
}

function camera(id) {
  const { starts, duration } = openingAudio[id];
  const { lead, tail } = timing(id);
  const at = i => lead/1000 + starts[i];
  const end = lead/1000 + duration + tail/1000;
  switch (id) {
    // Follow the ship through its orbit while Sophia describes the star.
    case 'lost': return trajectory([end, 10]);
    case 'shipyard': return trajectory([end, dockStop]);
    // His eyes lift as the incoming call resolves into Sophia's voice.
    case 'distress': return trajectory([at(1)+.12, 5.96], [at(1)+3, 8.84]);
    // All the render passes, including debris, hit the hull breach together.
    case 'crossing': return trajectory([lead/1000+jumpStart-1.43, 2.1], [at(3), 4.7], [at(4), 6], [end, 8.7]);
    case 'air-loss': return trajectory([at(1), 5.27], [at(2), 7.8]);
    default: return elapsed => elapsed;
  }
}

const cameras = new Map(Object.keys(openingAudio).map(id => [id, camera(id)]));
export function sceneTime(id, elapsed) {
  return cameras.get(id)?.(elapsed) ?? elapsed;
}

// Real seconds since the picture began, for a moment on its scene clock.
// A camera never runs backwards, so the search has one answer.
export function shotTime(id, sceneSeconds) {
  let low = 0, high = 120;
  while (high-low > 1e-6) {
    const middle = (low+high)/2;
    if (sceneTime(id,middle) < sceneSeconds) low = middle;
    else high = middle;
  }
  return high;
}

// Start each scene on a painted frame. Sound drives the action between the
// two handles. Keep the camera alive during them, including the final beat
// before the bridge appears. The director can pause at any of these points.
export function screening(id, audio, read, advance, paused, edit = {}) {
  const { lead, tail } = timing(id);
  // A picture can span two takes. Preserve each take's recorded timecode
  // for lips, effects and camera marks even when playing a shorter handle.
  const runIn = edit.lead ?? lead;
  const hold = edit.hold ?? tail;
  const inPoint = edit.inPoint ?? 0;
  if (inPoint) audio.currentTime = inPoint;
  let phase = 'waiting';
  let at, timeout, elapsed = 0;
  function age() {
    return elapsed + (paused ? 0 : performance.now()-at);
  }
  function schedule() {
    if (paused || phase === 'waiting') return;
    if (phase === 'voice') return read();
    timeout = setTimeout(() => {
      if (phase === 'tail') return advance();
      phase = 'voice';
      read();
    }, (phase === 'lead' ? runIn : hold)-elapsed);
  }
  function start(next) {
    phase = next;
    elapsed = 0;
    at = performance.now();
    schedule();
  }
  audio.onended = () => start('tail');
  function position() {
    if (phase === 'waiting') return inPoint + (lead - runIn)/1000;
    const elapsedLead = phase === 'lead' ? lead - runIn + Math.min(age(),runIn) : lead;
    const before = elapsedLead * (cameras.has(id) ? .001 : .0004);
    const after = phase === 'tail' ? Math.min(age(),hold)*.001 : 0;
    return before + Math.max(inPoint, audio.currentTime) + after;
  }
  return {
    position, inPoint,
    get active() {
      return !paused && phase !== 'waiting' && (phase !== 'voice' || !audio.paused && audio.readyState >= 2);
    },
    ready() {
      if (phase === 'waiting') start('lead');
    },
    voiceTime() {
      return position() - lead / 1000;
    },
    seconds() {
      return sceneTime(id, position());
    },
    // Carry the same camera trajectory across the dissolve after audio disposal.
    continuation() {
      const cut = position();
      return offset => sceneTime(id, cut + offset);
    },
    remaining() {
      // The picture and its titles continue through an internal splice.
      return phase === 'tail' && !edit.continues ? Math.max(0,hold-age()) : Infinity;
    },
    get paused() { return paused; },
    pause(value) {
      if (value === paused) return;
      if (value) {
        clearTimeout(timeout);
        if (phase !== 'waiting') elapsed = age();
        audio.pause();
      } else at = performance.now();
      paused = value;
      if (!paused) schedule();
    },
    dispose() {
      clearTimeout(timeout);
      audio.onended = null;
      audio.pause();
      paused = true;
    },
  };
}

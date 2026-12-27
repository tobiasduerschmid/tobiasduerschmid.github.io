import { openingAudio } from './opening-cues.mjs';
import { jumpStart } from './flight-clock.mjs';
import { prologue } from './narrative.mjs';

export const dockStop = 10.44;
// The loudest attack of the launch, in seconds of the opening score.
export const launchAccent = 67.47;

// Milliseconds to settle into the shot, hold the last reaction and, first of
// all, to dissolve the frame of the shot before. With 0 the shot begins with a cut. The score opens the film over the star before Sophia
// speaks. Shorten the holds after the jump to fit the emergency report
// into the score, keeping both silent groups of pulses in full. The last hold
// lets Mara's promise ring out over the bridge before the game begins.
const beats = {
  lost:           [ 410,  590, 1400],
  shipyard:       [ 390,  590,    0],
  preface:        [ 390,  580,  600],
  distress:       [ 390,  590,    0],
  crossing:       [ 390, 1400,  390],
  'arrival-dark': [ 950,  390,  680],
  charter:        [1500,  390,    0],
  'air-loss':     [ 950,  390,  770],
  // Cut from Mara in the bay to her portrait before her first word.
  // A dissolve here would show her twice.
  kite:           [ 320,  390,    0],
  reunion:        [1670, 2600, 1590],
  'your-watch':   [ 320, 1650,  500],
  // Clip 1. The breaker falls before Mara speaks, and only the fans are heard. The music
  // begins when the captain has said “cabins”, and from there the cuts lie on its grid, see
  // clip-clock.mjs. The beginning is quiet and has time. The hologram opens on the first phrase,
  // with a cut right after Malik's words over the ship, and the antenna comes three bars before the
  // music turns warm. The star is there with a cut, on the strike. The ship alone comes with the
  // captain's word, see leftAlone in orbit-shots.mjs. Then follow the launch on the hush, the
  // ringed world on the three blows, and the captain's last word on the last chord.
  'still-turning': [2200, 1100,  900],
  'cabins-open':   [1515, 115,  900],
  'all-clear':     [1600, 892,    0],
  'far-from-home': [1975, 4440,  900],
  plates:          [290, 213,    0],
  theories:        [100, 1614,  360],
  'two-cameras':   [400, 616,  600],
  'buoy-away':     [500, 7411,    0],
  'past-the-rings': [1150, 1605,  160],
  'before-dawn':   [ 865, 3600,  800],
};

export const blackout = 1350;

export function timing(id) {
  const [lead, tail, dissolve] = beats[id] ?? [380, 580, 530];
  return { lead, tail, dissolve };
}

// How long a shot is on screen, in seconds.
function running(id) {
  const { lead, tail } = timing(id);
  return (lead+tail)/1000 + openingAudio[id].duration;
}

/**
 * When each of these shots begins and when each of its lines, in seconds of the whole
 * reel. The edit stays in integer milliseconds, with the handles on both sides of the
 * recorded dialogue.
 */
export function cueSheet(shots) {
  let cursor = 0;
  const cues = {};
  for (const { id } of shots) {
    const { lead, tail } = timing(id);
    const { duration, starts } = openingAudio[id];
    cues[id] = {
      start: cursor / 1000,
      lines: starts.map(at => (cursor + lead) / 1000 + at),
    };
    cursor += lead + Math.round(duration * 1000) + tail;
  }
  return cues;
}

// The film comes back to the bridge. Outside, the orbit went on meanwhile, so
// the clock of the later shot starts where the earlier one would be by then.
const returns = { 'your-watch':'arrival-dark' };
function clockStart(id) {
  const film = prologue.map(shot => shot.id);
  const away = returns[id] ? film.slice(film.indexOf(returns[id]),film.indexOf(id)) : [];
  return away.reduce((sum,shot) => sum + running(shot),0);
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
  const { starts } = openingAudio[id];
  const { lead } = timing(id);
  const at = i => lead/1000 + starts[i];
  const end = running(id);
  switch (id) {
    // Follow the ship through its orbit while Sophia describes the star.
    case 'lost': return trajectory([end, 10]);
    case 'shipyard': return trajectory([end, dockStop]);
    // His eyes lift as the incoming call resolves into Sophia's voice.
    case 'distress': return trajectory([at(1)+.12, 5.96], [at(1)+3, 8.84]);
    // All the render passes, including debris, hit the hull breach together.
    case 'crossing': return trajectory([lead/1000+jumpStart-1.43, 2.1], [at(3), 4.7], [at(4), 6], [end, 8.7]);
    default: {
      const start = clockStart(id);
      return elapsed => start + elapsed;
    }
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

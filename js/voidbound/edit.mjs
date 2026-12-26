import { openingAudio } from './opening-cues.mjs';
import { jumpStart } from './flight-clock.mjs';
import { prologue } from './narrative.mjs';
import { pictureClock } from './picture-clock.mjs';

export const dockStop = 10.44;

// Milliseconds to settle into the shot, hold the last reaction and, first of
// all, to dissolve the frame of the shot before. With 0 the shot begins with a cut. The score opens the film over the star before Sophia
// speaks. Shorten the holds after the jump to fit the emergency report
// into the score, keeping both silent groups of pulses in full. The last hold
// lets Mara's promise ring out over the bridge before the game begins.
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
  'your-watch':   [ 320, 1650, 1030],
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
  theories:        [100, 1614,  600],
  'two-cameras':   [400, 616,  600],
  'buoy-away':     [500, 7411,  300],
  'past-the-rings': [1150, 1605,  400],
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

/**
 * How many milliseconds a recording takes to begin after it is asked to. That depends on the
 * machine: some need five, some sixty. The scenes of a film share one of these. Each learns
 * from the ones before and asks for its recording that much earlier.
 */
export const punctuality = () => ({ late:5 });
const latest = 120;
// The first picture of a scene takes a moment. The time of the scene runs meanwhile, or the
// film would stand still at every cut and fall behind its music. After a longer wait it makes
// up no more than this, in milliseconds, so that nobody speaks before the scene is seen.
const madeUp = 300;
// The last hold of a scene never gets shorter than this for it, in milliseconds.
const shortest = 80;
// An MP3 file ends up to this many milliseconds after its sound.
const longestPadding = 150;
// A recording that is further off than this did not begin late. Somebody has moved it.
const moved = 1000;

// Start each scene on a painted frame. Sound drives the action between the
// two handles. Keep the camera alive during them, including the final beat
// before the bridge appears. The director can pause at any of these points.
// The scene should begin at EDIT.DUE, by the clock of the page. ADVANCE hears when the next one should.
export function screening(id, audio, read, advance, paused, edit = {}) {
  const { lead, tail } = timing(id);
  // A picture can span two takes. Preserve each take's recorded timecode
  // for lips, effects and camera marks even when playing a shorter handle.
  const runIn = edit.lead ?? lead;
  const hold = edit.hold ?? tail;
  const inPoint = edit.inPoint ?? 0;
  const { delay = () => 0, due, habit = punctuality() } = edit;
  if (inPoint) audio.currentTime = inPoint;
  const pictureTime = pictureClock(audio, { start:inPoint-runIn/1000, inPoint, delay });
  let phase = 'waiting';
  let at, timeout, elapsed = 0;
  // Where the picture stood when the recording ended, and what is left to hold.
  let last, rest;
  // How many milliseconds this scene began later than the film wanted. Its last hold pays them
  // back, and what is still missing is left to the next scene.
  let owed = 0, unpaid = 0;
  // How many milliseconds too late the recording was asked to begin, because the lead was too short.
  let hurried = 0;
  function age() {
    return elapsed + (paused ? 0 : performance.now()-at);
  }
  // Seconds of the recording. The handles count as time before and after it.
  function voiceTime() {
    if (phase === 'tail') return last + Math.min(age(),rest)*.001;
    return pictureTime(performance.now(), !paused && phase !== 'waiting');
  }
  function speak() {
    read();
    voiceTime();
  }
  function headStart() {
    const wait = runIn-habit.late-1000*delay();
    hurried = Math.max(0,elapsed-wait);
    return wait;
  }
  function schedule() {
    if (paused || phase === 'waiting') return;
    if (phase === 'voice') return speak();
    timeout = setTimeout(() => {
      if (phase === 'tail') return advance(at+rest-elapsed-unpaid);
      phase = 'voice';
      speak();
    }, (phase === 'lead' ? headStart() : rest)-elapsed);
  }
  function start(next, since = performance.now()) {
    clearTimeout(timeout);
    phase = next;
    at = performance.now();
    elapsed = at-since;
    // The picture runs from there, too.
    if (elapsed) pictureTime(since, true);
    voiceTime();
    schedule();
  }
  audio.onended = () => {
    // A second report must not start a second countdown to the next scene.
    if (phase !== 'voice') return;
    last = voiceTime();
    // The ear hears the end a little later. What the recording was late is taken off the
    // hold, so that the next scene begins when the edit says, and the music with it.
    const late = age()+1000*delay() - runIn - 1000*(audio.currentTime-inPoint);
    const known = Math.abs(late) < moved;
    // A short lead cannot make up for slow headphones. That says nothing about the machine.
    if (known) habit.late = Math.min(latest,Math.max(0,habit.late+late-hurried));
    // The file goes on for a moment after the last sound, and the edit does not know of that.
    const empty = 1000*(audio.currentTime-openingAudio[id]?.duration), padding = empty > 0 && empty < longestPadding ? empty : 0;
    const wanted = padding + (known ? late+owed : 0);
    rest = Math.max(Math.min(hold,shortest),hold+1000*delay()-Math.min(madeUp,wanted));
    unpaid = Math.max(0,wanted-(hold+1000*delay()-rest));
    start('tail');
  };
  function position() {
    return lead/1000 + voiceTime();
  }
  return {
    position, voiceTime, inPoint,
    get active() {
      return !paused && phase !== 'waiting' && (phase !== 'voice' || !audio.paused && audio.readyState >= 2);
    },
    ready() {
      if (phase !== 'waiting') return;
      const now = performance.now();
      const since = due == null || paused ? now : Math.max(due, now-Math.min(madeUp, .75*runIn));
      // After a long wait the film goes on from there. Nobody could catch up with that unnoticed.
      owed = since-(due ?? since) < moved ? since-(due ?? since) : 0;
      start('lead', since);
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
      return phase === 'tail' && !edit.continues ? Math.max(0,rest-age()) : Infinity;
    },
    get paused() { return paused; },
    pause(value) {
      if (value === paused) return;
      if (value) {
        clearTimeout(timeout);
        voiceTime();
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

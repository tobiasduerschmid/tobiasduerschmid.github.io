// Browsers report the position of a recording in steps: Firefox every 48 ms,
// so that three of five pictures would show the moment before once more. This
// clock runs with real time in between and is led gently to the recording.

// A reading lags behind the recording by up to a step. The one furthest ahead
// of real time within these milliseconds says where the recording really is.
const memory = 500;
// Seconds in which the picture makes up most of a difference, and how much
// faster than real time it runs for that at most.
const approach = .25, fastest = 1.5;
// Further apart, somebody has moved the recording. Go there at once.
const leap = .25;
// Milliseconds without a new reading until the recording counts as standing
// still. A page that hangs sees none either, so one look counts for little.
const patience = 150, look = 50;
// After this long without a look the computer slept. Do not make up the time.
const slept = 1000;

/**
 * Follows `audio` from the picture time `start`, both in seconds of the
 * recording. A picture that begins earlier runs up to `inPoint` by itself.
 * `delay` returns the seconds until the ear hears what `audio` reports.
 */
export function pictureClock(audio, { start, inPoint = 0, delay = () => 0 }) {
  let picture = start;
  let reading = inPoint;
  let moving = false;
  let playing = false;
  let expected = false;
  let sought = false;
  let unchanged = 0;
  let readings = [];
  let at;

  function halt() {
    moving = false;
    unchanged = 0;
    readings = [];
  }

  // The sound begins a few milliseconds after somebody asks for it, but the
  // first report of that comes a step later. Do not let the picture wait.
  function begin(now) {
    halt();
    if (audio.readyState < 3) return;
    moving = expected = true;
    reading = Math.max(inPoint,audio.currentTime);
    readings.push({ at:now, ahead:reading-now/1000 });
  }

  function read(now, passed) {
    const last = reading;
    // While a recording is loaded once more it reports its beginning.
    if (audio.readyState && !audio.seeking) reading = Math.max(inPoint,audio.currentTime);
    if (Math.abs(reading-last) < .001) {
      unchanged += Math.min(passed,look);
      if (unchanged > patience) halt();
      return;
    }
    // Behind a jump the older readings say nothing about this place.
    sought = reading < last || reading > last+passed/1000+leap;
    if (expected || sought) readings = [];
    moving = true;
    expected = false;
    unchanged = 0;
    readings = readings.filter(entry => now-entry.at < memory);
    readings.push({ at:now, ahead:reading-now/1000 });
  }

  function follow(now, passed) {
    const heard = now/1000 + Math.max(...readings.map(({ ahead }) => ahead)) - delay();
    const off = heard-picture-passed;
    if (off > leap || sought && off < -leap) picture = heard;
    else picture += passed*Math.min(fastest,Math.max(0,1+off/approach));
    sought = false;
  }

  /** The time of the picture at `now`. It stands still unless `running`. */
  return function pictureTime(now, running) {
    const passed = Math.max(0,now-(at ?? now));
    at = now;
    if (!running || passed > slept) halt();
    if (!running) {
      playing = false;
      // Somebody can also move a recording that is paused.
      if (audio.readyState && audio.currentTime > inPoint && Math.abs(audio.currentTime-picture) > leap) picture = audio.currentTime;
      return picture;
    }
    if (playing !== !audio.paused) {
      playing = !playing;
      if (playing) begin(now);
    } else if (playing) read(now,passed);
    // Nobody knows yet whether the sound has begun while the page hung.
    if (moving) follow(now,(expected ? Math.min(passed,look) : passed)/1000);
    else if (picture < inPoint) picture = Math.min(inPoint,picture+passed/1000);
    return picture;
  };
}

// Plays clip 5 in the workshop. The live Ember cut is the default. Use ?script= to review a specific edit.
//   ?at=61.5   begins there     ?fine=0, 1 or 2   asks for a fineness     ?bare   hides everything but the picture
// Programs that draw pictures wait for window.ready and then ask for window.live.still(seconds).
import { createFilm } from '/js/clip5-film.mjs';
import { readScript } from '/js/clip5-script.mjs';
import { createFilmClock } from '/js/voidbound/film-clock.mjs';
import { lineAt, sceneAt, transcriptOf } from '/js/voidbound/film-in-words.mjs';

const byId = id => document.getElementById(id);
const player = byId('player'), sound = byId('sound'), slider = byId('time'), play = byId('play'), begin = byId('begin');
const captions = byId('captions'), motion = byId('motion'), read = byId('read'), full = byId('full'), status = byId('status');
const query = new URLSearchParams(location.search), bare = query.has('bare'), preferredMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

let timeline, film, at = 0, playing = false, covered = !query.has('at') && !bare, animation, caption;
/** Behind the title the first scenes get ready, until somebody presses Play. */
const waiting = new AbortController();

// --- What time it is -----------------------------------------------------------------------------------------------------------
const heard = createFilmClock(sound);
let since;
/** As long as there is a recording, it says what time it is, because the pictures belong to its words. Behind its end, or without one, the film has a clock of its own. */
const inRecording = () => at < timeline.recorded && !sound.ended;
function timeNow(stamp) {
  const passed = since === undefined ? 0 : (stamp - since)/1000;
  since = stamp;
  return Math.min(timeline.length, inRecording() ? heard(stamp) : at + passed);
}

// A cut can change the time slider’s spoken title within a single second.
let currentShot;
function position(time) {
  const shot = sceneAt(timeline, time);
  const updateClock = shot !== currentShot || Math.floor(time) !== Math.floor(at);
  currentShot = shot;
  at = time;
  slider.value = at;
  const line = !covered && captions.checked ? lineAt(timeline, at) : undefined;
  if (line !== caption) {
    caption = line;
    byId('caption').hidden = !line;
    byId('speaker').textContent = line?.speaker ?? '';
    byId('words').textContent = line?.words ?? '';
  }
  if (!updateClock) return;
  byId('clock').textContent = clock(at) + ' / ' + clock(timeline.length);
  slider.setAttribute('aria-valuetext', `${clock(at)} of ${clock(timeline.length)}, ${currentShot.title}`);
}

// --- Pictures ------------------------------------------------------------------------------------------------------------------
const pictureTime = () => covered ? timeline.cover : motion.checked && !bare ? currentShot.held : at;
// The browser can reclaim a WebGL context while it is in use. A new
// renderer also needs new reflection probes, shadows and per-set caches.
// Allow one unattended restart per Play. A second loss leaves control
// with the viewer. The offline projector handles its own retries.
let replacing = false, attempted = false, closed = false;
function watchCanvas() {
  film.lens.renderer.domElement.addEventListener('webglcontextlost', () => {
    if (closed) return;
    replacing = true;
    requested = undefined;
    cancelAnimationFrame(animation);
    sound.pause();
    if (!attempted) {
      attempted = true;
      void prepare(true).catch(failed);
    } else {
      pause();
      status.textContent = 'Graphics interrupted. Press Play to resume here.';
    }
  }, { once:true });
}

async function replaceCanvas() {
  status.textContent = 'Restoring the picture…';
  await film.dispose();
  if (closed) return;
  film = createFilm(byId('film'), timeline);
  watchCanvas();
  replacing = false;
  report();
}

let drawn, drawing;
/** Draws the picture for this moment, or says that its set is not there yet. */
function draw() {
  const time = pictureTime();
  if (drawn !== time && !film.show(time)) return false;
  drawn = time;
  return true;
}
/** Loads what the picture needs, while the sound waits. Somebody who drags the slider asks for many moments: only the last one is drawn. */
let requested;
function prepare(cue = false) {
  requested = { cue };
  drawn = undefined;
  if (drawing) return drawing;
  cancelAnimationFrame(animation);
  sound.pause();
  return drawing = (async () => {
    for (;;) {
      if (replacing && requested) await replaceCanvas();
      if (closed || !requested) return;
      const request = requested;
      await film.open(pictureTime());
      const changed = () => request !== requested;
      if (changed() || !draw()) continue;
      const next = request.cue && playing && film.cue(at, () => !playing || changed());
      if (next) {
        status.textContent = 'Getting the next scene ready…';
        await next;
        if (replacing) continue;
        report();
        if (!changed()) {
          // If another view of this set was tried, restore the visible pose.
          drawn = undefined;
          draw();
        }
      }
      if (!changed()) return;
    }
  })().finally(() => { drawing = undefined; }).then(resume);
}

// --- Playing -------------------------------------------------------------------------------------------------------------------
function pause() {
  playing = false;
  play.textContent = 'Play';
  cancelAnimationFrame(animation);
  sound.pause();
}
function failed(error) {
  pause();
  console.error(error);
  status.textContent = 'The clip has stopped: ' + error.message;
}
function resume() {
  if (!playing || drawing || closed) return;
  since = undefined;
  if (inRecording()) sound.play().catch(error => { if (error.name !== 'AbortError') { pause(); status.textContent = 'Playback stopped. Press Play to try again.'; } });
  animation = requestAnimationFrame(frame);
}
function frame(stamp) {
  if (!playing) return;
  position(timeNow(stamp));
  if (at >= timeline.length) return pause();
  try {
    film.anticipate(at);
    if (!draw()) return void prepare().catch(failed);
  } catch (error) { return failed(error); }
  animation = requestAnimationFrame(frame);
}
function uncover() {
  waiting.abort();
  covered = false;
  player.classList.add('started');
  begin.hidden = true;
  play.hidden = false;
}
function seek(time) {
  if (covered) uncover();
  position(time);
  if (timeline.recorded) sound.currentTime = Math.min(at, timeline.recorded);
  return prepare(true).catch(failed);
}
function start() {
  attempted = false;
  playing = true;
  play.textContent = 'Pause';
  if (covered || at >= timeline.length) { void seek(0); play.focus({ preventScroll:true }); } else void prepare(true).catch(failed);
}

// --- The room ------------------------------------------------------------------------------------------------------------------
function stamp(time) {
  return Object.assign(document.createElement('time'), { dateTime:'PT' + time.toFixed(2) + 'S', textContent:clock(time) });
}
function chapter({ from, title, picture, lines }) {
  const section = document.createElement('section'), heading = document.createElement('h3'), button = Object.assign(document.createElement('button'), { type:'button' });
  button.append(stamp(from));
  button.setAttribute('aria-label', `Go to ${clock(from)}, ${title}`);
  button.addEventListener('click', () => { closeReader(); void seek(from); play.focus(); });
  heading.append(button, title);
  section.append(heading);
  if (picture) section.append(Object.assign(document.createElement('p'), { className:'picture', textContent:picture }));
  for (const { at:said, speaker, words } of lines) {
    const paragraph = document.createElement('p');
    paragraph.append(stamp(said), Object.assign(document.createElement('strong'), { textContent:speaker + ': ' }), words);
    section.append(paragraph);
  }
  return section;
}
function openReader() {
  pause();
  read.setAttribute('aria-expanded', 'true');
  player.classList.add('reading');
  byId('transcript').scrollTop = 0;
  byId('back').focus();
}
function closeReader() {
  read.setAttribute('aria-expanded', 'false');
  player.classList.remove('reading');
  read.focus();
}
/** What whoever writes the script has to know: which shots are not there, and why. */
function report() {
  const { unbuilt, broken, shots } = film, notes = [...timeline.problems, ...broken.map(([scene, reason]) => `The scene “${scene}” does not work: ${reason}`)];
  if (unbuilt.length) notes.unshift(`${unbuilt.length} of ${shots.length} shots are still empty.`);
  status.textContent = notes.join(' ');
}
function furnish() {
  document.title = `${timeline.title} · Stargazer · Clip 5`;
  byId('title').textContent = timeline.title;
  byId('about').textContent = timeline.about ?? '';
  byId('scenes').replaceChildren(...transcriptOf(timeline).map(chapter));
  slider.disabled = begin.disabled = read.disabled = false;
  begin.addEventListener('click', start);
  play.addEventListener('click', () => playing ? pause() : start());
  // A browser or media key can pause the recording without a click here.
  // A seek also pauses it briefly, but owns its own automatic resume.
  sound.addEventListener('pause', () => {
    if (playing && !drawing && !replacing && sound.paused && inRecording()) pause();
  });
  slider.addEventListener('input', () => void seek(slider.valueAsNumber));
  captions.addEventListener('change', () => position(at));
  read.addEventListener('click', openReader);
  byId('back').addEventListener('click', closeReader);
  for (const control of [motion, preferredMotion]) control.addEventListener('change', () => { if (control === preferredMotion) motion.checked = preferredMotion.matches; void prepare().catch(failed); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  new ResizeObserver(() => { if (!playing && !player.classList.contains('reading')) void prepare().catch(failed); }).observe(byId('film'));
  if (!document.fullscreenEnabled) return;
  full.hidden = false;
  full.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : player.requestFullscreen()).catch(() => { status.textContent = 'Full screen is not possible in this browser.'; }));
  document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
}

async function open() {
  player.classList.toggle('bare', bare);
  motion.checked = preferredMotion.matches;
  timeline = await readScript(query.get('script'));
  // Set the range before positioning a deep link beyond the HTML default of 100.
  slider.max = timeline.length;
  const host = byId('film');
  // Only the headless recorder opts into subpixel sampling. The live player stays on adaptive quality.
  const samples = bare ? Number(query.get('master') ?? 0) : 0;
  let capture;
  if (samples) {
    const { exposure } = await import('/js/whirl-master/exposure.mjs');
    capture = exposure({ width:16*Math.round(host.clientWidth*devicePixelRatio/16), samples,
      trace:!query.has('norays'), shutter:Math.min(360,Math.max(0,Number(query.get('shutter'))||0)), fps:24 });
  }
  film = createFilm(host, timeline, capture);
  if (capture) {
    capture.install(film.lens.renderer);
    film.lens.renderer.setSize(capture.width, capture.width*9/16, false);
  }
  if (!bare) watchCanvas();
  addEventListener('pagehide', event => {
    if (event.persisted) return;
    closed = true;
    void film.dispose();
  });
  if (!covered) uncover();
  if (!bare && timeline.sound) {
    // Then the clip goes on without it, on its own clock.
    sound.addEventListener('error', () => { timeline.recorded = 0; status.textContent = 'The recording cannot be loaded. The clip plays without it.'; });
    sound.src = timeline.sound;
  }
  position(Math.min(timeline.length, Math.max(0, Number(query.get('at')) || 0)));
  if (!bare && at) sound.currentTime = Math.min(at, timeline.recorded);
  await prepare();
  if (!bare) { furnish(); report(); }
  window.live = {
    get film() { return film; }, timeline, shotAt:seconds => sceneAt(timeline, seconds).name,
    async still(seconds) { pause(); await seek(seconds); },
  };
  window.ready = true;
  if (covered) film.settle(waiting.signal).then(report, console.error);
}
open().catch(failed);

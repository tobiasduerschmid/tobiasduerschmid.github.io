import { pilotCues } from './flight-clock.mjs';
import { sentenceCues } from './narration-cues.mjs';
import { countCaptions, scorePosition, soundCaptions, syncFoley } from './foley.mjs';
import { blackout, punctuality, screening, timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { continueProjection, holdFrame, project, refresh, endProjection } from './motion.mjs';
import { enableVoices, prepareSpeech, soundEnabled, speech, stopVoice } from './sound.mjs';
import { startOpening, startClip, alignOpening, cueOpening, pauseOpening, continueOpening, finishOpening, finishClip, prepareTheme, scoreScene, setUnderscore } from './score.mjs';
import { interludes, prologue, speakers } from './narrative.mjs';
import { returnMediaKeys, takeMediaKeys, tellMediaKeys } from './media-keys.mjs';
import { soundDelay } from './mixer.mjs';
import { openingGuide } from './opening-guides.mjs';
import { descriptions } from './descriptions.mjs';

const cover = {
  scene: 'lost', location: 'A software architecture adventure', title: 'Stargazer',
  words: 'A star twelve light-years away is counting in prime numbers. You’re the software architect aboard the Stargazer, the ship built to find out who is counting.',
  film: prologue,
};

// A clip that somebody opens by its address waits behind this until they press play.
const clipCover = {
  scene: 'shell', location: 'After the first repair', title: 'Eyes on the star',
  words: 'The fans run again. Now the crew of the Stargazer looks up at the star that counts, and sees what surrounds it.',
};

// Minho's answer and order share a recording, but only the order belongs
// over the ship. Keep his answer on the private channel. The takes already
// contain about 350 ms of room tone between them.
const takes = {
  distress: { hold: 40, continues: true },
  reply: { lead: 160 },
  crossing: { inPoint: openingAudio.crossing.starts[1] },
};
const shipCut = takes.crossing.inPoint - timing('crossing').lead/1000;
const removedHandles = (timing('distress').tail + timing('crossing').lead - takes.distress.hold - takes.reply.lead)/1000;

function musicPosition(id) {
  const start = scorePosition(id);
  // The music runs continuously over the splice. A manual seek should
  // still land on the downbeat heard during uninterrupted playback.
  if (start < scorePosition('crossing')) return start;
  return start - removedHandles + (takes[id]?.inPoint ?? 0);
}

// A clip between two exercises is a film like the opening, with music and sounds of its
// own. The older scenes after a repair are single pictures over the theme of the bridge.
const isInterlude = shots => Object.values(interludes).includes(shots);
const isFilm = shots => shots === prologue || isInterlude(shots);

function alignScore(id, elapsed) {
  if (Object.values(interludes).flat().some(shot => shot.id === id)) return alignOpening(scorePosition(id,elapsed));
  // The spliced recordings begin their shots at other marks.
  if (scorePosition(id) >= 0 && !takes[id]) alignOpening(musicPosition(id)+elapsed);
}

function continueCamera(camera, take) {
  const first = take.voiceTime();
  return {
    get paused() { return take.paused; },
    ready: take.ready,
    remaining: take.remaining,
    voiceTime: take.voiceTime,
    seconds: () => camera(take.voiceTime() - first),
    continuation() {
      const at = take.voiceTime() - first;
      return offset => camera(at + offset);
    },
  };
}

function spokenLine(person, words) {
  const cue = document.createElement('span');
  cue.className = 'scene-line';
  const name = document.createElement('strong');
  name.textContent = speakers[person];
  cue.append(name, ' ', words);
  return cue;
}

// Tell screen readers what the picture shows when it shows it, as a description
// track would. Nobody sees these words during the film.
function describing(region, shot) {
  const notes = descriptions[shot.id] ?? [];
  let told;
  return time => {
    const note = notes.findLast(([at]) => time >= at);
    if (note === told) return;
    told = note;
    region.textContent = note[1];
  };
}

function pictureNote([start, words]) {
  const cue = document.createElement('span');
  cue.className = 'scene-picture';
  cue.textContent = words;
  return { cue, start };
}

// So many milliseconds after a cut the sounds stop if there is still no picture.
const soundsWait = 600;

// Give spoken words and meaningful sounds their own caption slots. Silent
// reading instead gets one continuous transcript in chronological order.
function captions(story, described, shot, playback, startScore) {
  const guide = openingGuide(story, shot, playback);
  const describe = describing(described, shot);
  described.textContent = '';
  // The voices already say the subtitles. Read out what has no voice.
  if (playback) story.setAttribute('aria-live', 'off');
  else story.removeAttribute('aria-live');
  if (!shot.lines) {
    story.textContent = shot.words;
    return;
  }
  const { starts, duration } = openingAudio[shot.id];
  const sounds = [...soundCaptions[shot.id] ?? []];
  function caption(person, words, start, end, narration) {
    return { cue: spokenLine(person, words), start, end, narration };
  }
  const lines = shot.lines.flatMap(({ person, words, narration }, i) => {
    if (i < (shot.firstLine ?? 0)) return [];
    const next = shot.lines[i+1];
    const end = next ? starts[i+1] - Math.max(0,next.pause-.32) : duration;
    // Narration takes in one thought at a time, and the jump clock one
    // number at a time. Silent reading keeps each line continuous.
    const parts = playback && (narration ? sentenceCues(shot,i) : shot.id === 'crossing' && pilotCues(i,words));
    if (!parts) return caption(person,words,starts[i],end,narration);
    return parts.map((part,j) => caption(person,part.words,part.start,parts[j+1]?.start ?? end,narration));
  });
  // The star's count runs under the narration that describes it. Note it
  // beside those words. Where nobody speaks, it takes its own caption.
  const counted = new Map();
  const groups = countCaptions[shot.id] ?? [];
  for (const [i,[start,end,label]] of groups.entries()) {
    // A group can begin just before speech resumes. Carry its note
    // alongside the speech instead of flashing a standalone caption.
    const carry = end-start < 1.5 && lines.find(line => line.start === end);
    const line = carry || lines.find(line => line.narration && line.start < end && start < line.end);
    if (!line) {
      sounds.push([start,end,label]);
      continue;
    }
    if (!counted.has(line)) counted.set(line, []);
    const until = carry ? Math.min(line.end,groups[i+1]?.[0] ?? line.end) : end;
    counted.get(line).push({ start,end:until,label });
  }
  for (const [line,marks] of counted) {
    const note = document.createElement('span');
    note.className = 'scene-count';
    note.append(document.createElement('br'));
    note.append(marks.map(({ label }) => '['+label+']').join(' '));
    if (playback) {
      note.lastChild.textContent = '['+marks[0].label+']';
      note.setAttribute('aria-hidden','true');
    }
    line.cue.append(note);
    line.counts = { note, marks };
  }
  for (const [start,end,label] of sounds) {
    const overlap = lines.find(line => line.start >= start && line.start < end);
    if (overlap) {
      overlap.cue.querySelector('strong').after(' [' + label + ']');
      continue;
    }
    const previous = lines.filter(line => line.start < start).sort((a,b) => a.start-b.start).at(-1);
    if (previous) previous.end = Math.min(previous.end, start);
    const cue = document.createElement('span');
    cue.className = 'scene-sound';
    cue.textContent = '['+label+']';
    lines.push({ cue,start,end });
  }
  if (!playback) lines.unshift(...(descriptions[shot.id] ?? []).map(pictureNote));
  lines.sort((a,b) => a.start-b.start);
  const first = Math.max(0, playback?.voiceTime() ?? 0);
  const spoken = lines.find(line => line.start >= 0 && line.end > first);
  for (const line of lines) {
    line.showing = !playback || playback.paused && line === spoken;
    if (!line.showing) line.cue.setAttribute('aria-hidden','true');
  }
  story.replaceChildren(...lines.map(line => line.cue));
  if (!playback) return;

  // Run independently of the camera, including when motion is reduced.
  const cut = performance.now();
  return () => {
    if (!playback.active) {
      // The sounds run on over a cut while the first picture of the scene is drawn.
      if (playback.paused || performance.now()-cut > soundsWait) syncFoley();
      return;
    }
    const time = playback.voiceTime();
    guide?.(time);
    describe(time);
    syncFoley(shot.id,playback.position(),true);
    if (scorePosition(shot.id, playback.position()) >= 0) startScore();
    scoreScene(shot.id,time);
    alignScore(shot.id,playback.position());
    for (const line of lines) {
      if (line.counts) showCount(line.counts,time);
      const visible = time >= line.start && time < line.end;
      if (visible === line.showing) continue;
      line.showing = visible;
      if (visible) line.cue.removeAttribute('aria-hidden');
      else line.cue.setAttribute('aria-hidden','true');
    }
  };
}

// Keep the note's line reserved, so the words above it never move.
function showCount({ note, marks }, time) {
  const mark = marks.find(({ start,end }) => time >= start && time < end);
  if (mark) note.lastChild.textContent = '['+mark.label+']';
  if (!!mark === !note.hasAttribute('aria-hidden')) return;
  if (mark) note.removeAttribute('aria-hidden');
  else note.setAttribute('aria-hidden','true');
}

// How many milliseconds a recording may stand still before the viewer can read on instead, and how
// late a timer has to be to tell that the whole page stood still.
const patience = 10000, hung = 1000;

// Some static servers ignore byte ranges and silently reset a seek to
// zero. For a direct chapter entry only, make the same audio element
// seekable from a local copy, retaining its volume and mixer connection.
async function playFrom(audio, inPoint, signal) {
  if (inPoint && audio.currentTime <= inPoint && !audio.src.startsWith('blob:') &&
      (!audio.seekable.length || audio.seekable.end(0) < inPoint)) {
    const response = await fetch(audio.src, { signal });
    if (!response.ok) throw new Error('Dialogue unavailable');
    const recording = await response.blob();
    if (signal.aborted) return;
    audio.src = URL.createObjectURL(recording);
    audio.currentTime = inPoint;
  }
  return audio.play();
}

/** Advance at the end of the spoken line. Silent and paused screenings remain fully player-paced. */
export function cinema() {
  const room = document.querySelector('#prologue');
  const place = room.querySelector('#location');
  const title = room.querySelector('h2');
  const advance = room.querySelector('#advance');
  const silent = room.querySelector('#silent-start');
  const pause = room.querySelector('#pause-intro');
  const previous = room.querySelector('#previous');
  const replay = room.querySelector('#repeat-scene');
  const skip = room.querySelector('#skip-intro');
  const story = room.querySelector('#story');
  const controls = room.querySelector('.opening-copy .actions');
  const described = document.createElement('p');
  described.className = 'sr-only';
  described.setAttribute('aria-live', 'polite');
  controls.before(described);
  let clip;
  let playback;
  let reply;
  let reading;
  let interrupted;
  let queued;
  let shots;
  let index;
  let paused;
  let complete;
  let scoring;
  let cueTimer;
  const habit = punctuality();
  let idleTimer;

  // Keep transport controls available to keyboard users. The first tap
  // on the film pauses and brings the controls back at the same time.
  function revealTools() {
    clearTimeout(idleTimer);
    room.classList.remove('unattended');
    if (isFilm(shots) && clip && !paused) {
      idleTimer = setTimeout(() => room.classList.add('unattended'), 2900);
    }
  }
  room.addEventListener('pointermove', revealTools);
  room.addEventListener('focusin', revealTools);

  // The buttons wrap on narrow screens and with larger text. Measure them, so
  // the subtitles can rest in their place while they are hidden. If the film
  // is taller than the screen, stay above the part that needs scrolling.
  const stage = room.querySelector('.opening');
  const layout = new ResizeObserver(() => {
    const below = stage.offsetHeight-room.clientHeight;
    room.style.setProperty('--subtitle-drop', Math.max(0, controls.offsetHeight-below)+'px');
  });
  for (const box of [room, stage, controls]) layout.observe(box);

  function startScore() {
    if (scoring || !isFilm(shots) || !soundEnabled()) return;
    scoring = true;
    if (!paused) continueOpening();
  }

  /** `runsOn` says that the next scene follows without a break. The room of the film keeps its sound then. */
  function stop(runsOn = false) {
    reading?.abort();
    clearInterval(cueTimer);
    if (!runsOn) syncFoley();
    playback?.dispose();
    if (clip?.src.startsWith('blob:')) URL.revokeObjectURL(clip.src);
    playback = clip = reply = undefined;
  }

  /** `ranOut` says that the film played to its end, without a press that hurried it on. */
  function finish(ranOut = false) {
    if (!room.open) return;
    const enterBridge = endProjection();
    stop();
    returnMediaKeys();
    queued = undefined;
    revealTools();
    room.close();
    if (shots === prologue && index >= 0) finishOpening(soundEnabled());
    if (isInterlude(shots)) finishClip();
    setUnderscore(false);
    complete(shots === prologue && index === shots.length - 1 && !!soundEnabled(), ranOut);
    enterBridge?.();
  }

  /** DUE is when the next scene should begin, if the film runs on into it by itself. */
  function next(seek = false, due) {
    if (index === shots.length - 1) finish(!seek);
    else show(index + 1, seek, due);
  }

  function setPause(value) {
    if (value) reading?.abort();
    paused = value;
    pause.textContent = value ? 'Resume' : 'Pause';
    if (isFilm(shots)) {
      if (value) pauseOpening();
      else if (scoring) continueOpening();
    }
    playback?.pause(value);
    if (value) syncFoley();
    if (clip) tellMediaKeys(value ? 'paused' : 'playing');
    revealTools();
    refresh();
  }

  function startCaptions(shot) {
    const update = captions(story, described, shot, playback, startScore);
    if (update) cueTimer = setInterval(() => {
      update();
      if (reply && playback.active && playback.voiceTime() >= shipCut) cutToShip();
    }, 50);
  }

  function showTranscript() {
    setPause(true);
    interrupted = true;
    clearInterval(cueTimer);
    room.classList.remove('cinematic');
    const shot = shots[index];
    // If the second recording stalls, the fallback must include the
    // private reply on the same picture where the player heard it.
    captions(story, described, shot.id === 'crossing' ? { ...shot, firstLine: 1 } : shot);
    if (reply) {
      const { person, words } = reply.lines[0];
      story.append(spokenLine(person, words));
    }
    const notice = document.createElement('span');
    notice.className = 'scene-sound';
    notice.textContent = 'Dialogue stopped. Retry the recording or continue reading.';
    story.prepend(notice);
    pause.textContent = 'Retry dialogue';
    replay.textContent = 'Continue silently';
  }

  // A media request can stall after play() resolves. Only actual progress
  // buys more time. Pausing or changing scenes cancels the entire attempt.
  function read() {
    const attempt = new AbortController();
    reading = attempt;
    const { signal } = attempt;
    let deadline;
    let position;
    function wait() {
      position = clip.currentTime;
      clearTimeout(deadline);
      const until = performance.now()+patience;
      deadline = setTimeout(() => {
        // On a busy computer the page itself can stand still. Then this comes late, or before the
        // news that the recording went on.
        if (performance.now()-until > hung || clip.currentTime !== position) wait();
        else showTranscript();
      }, patience);
    }
    function progress(event) {
      // A recording that still comes in is not stuck yet.
      if (event?.type !== 'progress' && position === clip.currentTime || clip.error) return;
      wait();
    }
    // A recording that fails is asked for again before the viewer hears of it.
    const pauses = [500, 2000];
    let again;
    function fail() {
      // The player and its request to play both report the same failure.
      if (signal.aborted || again) return;
      if (!clip.error || !pauses.length) return showTranscript();
      again = setTimeout(resume, pauses.shift(), Math.max(playback.inPoint, position));
    }
    function resume(from) {
      again = undefined;
      clip.load();
      if (from) clip.currentTime = from;
      play(from);
    }
    function play(from) {
      playFrom(clip, from, signal).catch(fail);
    }
    signal.addEventListener('abort', () => {
      clearTimeout(deadline);
      clearTimeout(again);
    }, { once: true });
    clip.addEventListener('error', fail, { signal });
    // Something outside the page can pause the recording, such as a headset
    // that is taken off. The player itself says so before it pauses.
    clip.addEventListener('pause', () => {
      if (!paused && !clip.ended && !clip.error && !again) setPause(true);
    }, { signal });
    clip.addEventListener('timeupdate', progress, { signal });
    clip.addEventListener('progress', progress, { signal });
    clip.addEventListener('ended', () => attempt.abort(), { signal });
    progress();
    play(playback.inPoint);
  }

  function narrate(shot, following, due) {
    // The recordings include a breath at each cut. Reuse the buffered player
    // only for its intended shot, since Back and Replay can change the order.
    clip = queued?.shot === shot && !queued.audio.error ? queued.audio : speech(shot.id);
    clip.preload = 'auto';
    const edit = { ...reply ? takes.reply : takes[shot.id], delay:soundDelay, due, habit };
    playback = screening(shot.id,clip,read,edit.continues ? answer : at => next(false, at),paused,edit);
    queued = following && { shot: following, audio: speech(following.id) };
    if (queued) queued.audio.preload = 'auto';
    const later = shots[shots.indexOf(shot)+2];
    if (later) prepareSpeech(later.id);
  }

  function answer() {
    const camera = playback.continuation();
    stop();
    reply = shots[index + 1];
    narrate(reply, shots[index + 2]);
    startCaptions(reply);
    continueProjection({ ...reply, scene: shots[index].scene }, continueCamera(camera, playback));
  }

  // Navigation follows the picture. The already playing take supplies
  // both sides of this cut, including when motion is reduced.
  function cutToShip() {
    holdFrame(0);
    index++;
    setScene(reply);
    project(reply, playback, shots[index + 1].scene, true);
    reply = undefined;
  }

  function setScene(shot) {
    room.dataset.scene = shot.scene;
    place.textContent = shot.location;
    title.textContent = shot.title;
    // Only the cover shows its place and title. In a scene they still name
    // the dialog and tell screen readers where the crew is.
    for (const line of [place, title]) line.classList.toggle('sr-only', index >= 0);
  }

  function show(step, seek = false, due) {
    const remaining = playback?.remaining() ?? Infinity;
    if (index !== -1 || step !== 0) {
      holdFrame(shots[index]?.id === 'crossing' ? Math.max(0, 1-remaining/blackout) : 0);
    }
    stop(due != null);
    index = step;
    const intro = shots === prologue;
    const shot = shots[index] ?? (intro ? cover : { ...clipCover, film: shots });
    const narrated = index >= 0 && soundEnabled();
    setScene(shot);
    room.classList.toggle('cinematic', narrated);
    advance.textContent = index < 0 ? intro ? 'Play intro' : 'Play scene' : index === shots.length - 1 ? 'Enter bridge' : 'Next scene';
    silent.hidden = index >= 0;
    // The film had stopped by itself, not the viewer. Whoever goes on wants to see it.
    if (interrupted && narrated) {
      paused = false;
      if (scoring) continueOpening();
    }
    interrupted = false;
    replay.textContent = 'Replay dialogue';
    pause.hidden = !narrated;
    previous.hidden = index <= 0;
    replay.hidden = !narrated;
    skip.textContent = intro ? 'Skip intro' : 'Skip scene';
    pause.textContent = paused ? 'Resume' : 'Pause';
    const following = shots[index + 1];
    if (narrated) {
      narrate(shot, following, due);
      takeMediaKeys(value => { if (value !== paused) pause.click(); });
      tellMediaKeys(paused ? 'paused' : 'playing');
    } else returnMediaKeys();
    const film = isFilm(shots);
    if (film && (!intro || scorePosition(shot.id) >= 0)) startScore();
    else if (scoring && intro) {
      scoring = false;
      pauseOpening();
    }
    if (intro && narrated && (seek || shot.id === 'lost')) {
      cueOpening(musicPosition(shot.id));
    }
    if (film && !intro && narrated && (seek || !index)) cueOpening(scorePosition(shot.id));
    if (intro && index >= shots.length-3) prepareTheme();
    startCaptions(shot);
    if (!narrated || !room.classList.contains('unattended')) revealTools();
    project(shot, playback, following?.scene ?? 'bridge', !seek);
    // A long text begins at its first line, wherever the last one was left.
    if (!narrated) room.scrollTop = 0;
  }

  // Keep the whole voyage in full screen, including dialogs opened after the intro.
  const root = document.documentElement;
  const fullscreenChange = root.requestFullscreen ? 'fullscreenchange' : 'webkitfullscreenchange';
  document.addEventListener(fullscreenChange, () => {
    if (!room.open || (document.fullscreenElement ?? document.webkitFullscreenElement) !== root) return;
    // The browser just put the fullscreen root above the open dialog.
    // Return the same dialog to the top layer without restarting the shot.
    const focus = document.activeElement;
    const scroll = room.scrollTop;
    room.close();
    room.showModal();
    if (room.contains(focus)) focus.focus({ preventScroll: true });
    room.scrollTop = scroll;
  });

  async function enterFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
    try {
      await request?.call(root);
    } catch {
      // A browser or embedding page may deny the request. Continue in the current viewport.
    }
  }

  // Space pauses and plays, as in every other player. Without a voice there is
  // nothing to pause, and the reader goes on instead.
  function focusTransport() {
    if (pause.hidden) advance.focus({ preventScroll: true });
    else pause.focus();
  }

  function begin(audio) {
    enableVoices(audio);
    scoring = false;
    if (isInterlude(shots)) {
      if (audio) startClip();
    } else {
      if (audio) startOpening();
      pauseOpening();
    }
    show(0);
    focusTransport();
    void enterFullscreen();
  }

  // A key press leaves the focus where it is, so that it can be repeated.
  function restAfterClick(event) {
    if (room.open && event.detail) focusTransport();
  }

  advance.onclick = event => {
    if (index < 0) return begin(true);
    next(true);
    restAfterClick(event);
  };
  pause.onclick = () => {
    if (interrupted) {
      // Resume this player synchronously within the gesture that grants
      // permission. A broken media resource needs a fresh load first.
      interrupted = false;
      replay.textContent = 'Replay dialogue';
      room.classList.add('cinematic');
      if (clip.error && shots[index].id === 'crossing') {
        show(index, true);
        setPause(false);
        return;
      }
      if (clip.error) clip.load();
      startCaptions(reply ?? shots[index]);
    }
    setPause(!paused);
  };
  room.addEventListener('click', event => {
    if (interrupted || !isFilm(shots) || event.target.closest('button') || !window.getSelection().isCollapsed) return;
    if (index < 0) begin(true);
    else if (holding()) finish();
    else if (clip) setPause(!paused);
  });
  silent.onclick = () => begin(false);
  previous.onclick = () => { show(index - 1, true); focusTransport(); };
  replay.onclick = event => {
    if (interrupted) {
      enableVoices(false);
      paused = false;
      show(index);
      advance.focus();
      return;
    }
    show(index, true);
    if (paused) setPause(false);
    restAfterClick(event);
  };
  skip.onclick = () => {
    if (index < 0) void enterFullscreen();
    finish();
  };

  // The last word of the film is spoken, and the bridge stands for a moment.
  function holding() {
    return isFilm(shots) && index === shots.length - 1 && !paused && playback?.remaining() < Infinity;
  }

  // Escape is also the way out of full screen, so it must not cost anybody the
  // film. It stops it and shows the controls, and Skip intro ends it.
  function escape() {
    if (index < 0 || holding()) finish();
    else if (clip && !paused) setPause(true);
  }
  // Browsers close a dialog on the second Escape in a row, whatever its cancel
  // event says. They leave it alone if the key itself is taken.
  document.addEventListener('keydown', event => {
    const { key, target } = event;
    if (!room.open || document.querySelector('dialog[open]:not(#prologue)') || event.defaultPrevented
      || event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) escape();
    } else if (holding() && !event.repeat && /^( |Enter|Arrow\w+)$/.test(key)) {
      // The keys that go on anywhere else go on here. Only the other buttons
      // keep their own meaning, and letters stay free for speech control.
      const other = target.closest?.('button');
      if (other && other !== pause && !key.startsWith('Arrow')) return;
      event.preventDefault();
      finish();
    }
  });
  // The back gesture of a phone arrives without a key. When the browser no
  // longer lets the page refuse, end the film properly.
  room.oncancel = event => {
    if (!event.cancelable) return finish();
    event.preventDefault();
    escape();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && room.open && clip && !paused) setPause(true);
  });

  /** COVERED puts the cover before a clip, which plays at once otherwise. The opening always has one. */
  return (sequence, onBridge, covered = sequence === prologue) => {
    stopVoice();
    shots = sequence;
    complete = onBridge;
    paused = false;
    scoring = false;
    if (isInterlude(sequence)) {
      if (soundEnabled() && !covered) startClip();
    } else if (sequence !== prologue && soundEnabled()) setUnderscore(true);
    // On a slow line the first recording would wait behind the pictures.
    if (covered) prepareSpeech(sequence[0].id);
    show(covered ? -1 : 0);
    room.showModal();
    // Without a cover nobody pressed Play here, but Space has to pause all the same.
    if (!covered) focusTransport();
    room.scrollTop = 0;
  };
}

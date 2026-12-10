/**
 * Speakers for the guided tour. A speaker says one cue at a time and tells the player how long it takes; the player
 * keeps everything else on the timeline.
 *
 * speaker.speak(cue, { speed, from, follow }) → { duration, done, pause(), resume(), stop(), heard() }
 * - `from` (seconds at speed 1, default 0) starts the narration that far in, as a seek does;
 * - `follow` (optional) is the cue's time, for a speaker whose narration sets it: { hold(), release(), at(seconds) },
 *   seconds from the cue's start at speed 1. A recording that is heard holds the cue's time until it plays, sets it
 *   to its own position while it plays, and holds it while it waits for data; a silent speaker leaves it to the clock;
 * - `duration` is the narration's whole length in seconds at speed 1, from its start whatever `from` is;
 * - `done` resolves when the narration has ended at `speed`; it never resolves after `stop()`;
 * - `heard()` says whether this cue's narration can be heard (a recording that plays), not only read;
 * - `words` (a recording only) lists [character offset in `say`, seconds from the cue's start at speed 1] of the words
 *   the recording was heard to say, so the player can place anchors and subtitles on them.
 *
 * speaker.measure(cue) → { duration, words } tells the same without saying the cue, for the tour's timeline.
 */
import { narrationSeconds } from './tour-spec.mjs';

/**
 * `ms` of time running down on `clock` that can be held and let go again. `onEnd` runs when the time is up, just
 * before `done` resolves. `go()` says whether it started the time again (not when it runs already or has ended);
 * `rescale(ratio)` multiplies the time that is left (a change of speed), running or held.
 */
function countdown(clock, ms, onEnd = () => {}) {
  let remaining = ms;
  let startedAt = 0;
  let cancel = null;
  let ended = false;
  let finish;
  const done = new Promise(resolve => { finish = resolve; });
  const hold = () => {
    if (!cancel) return;
    cancel();
    cancel = null;
    remaining -= clock.now() - startedAt;
  };
  const go = () => {
    if (cancel || ended) return false;
    startedAt = clock.now();
    cancel = clock.after(remaining, () => {
      cancel = null;
      ended = true;
      onEnd();
      finish();
    });
    return true;
  };
  go();
  return {
    done,
    hold,
    go,
    rescale(ratio) {
      const running = Boolean(cancel);
      hold();
      remaining *= ratio;
      if (running) go();
    },
    end() {
      hold();
      ended = true;
    },
  };
}

/** Seconds of a narration of `duration` seconds left after `from`: none past its end. */
const leftAfter = (duration, from) => Math.max(0, duration - Math.max(0, from));

/** A speaker that only keeps time, by reading speed. `clock` is { now(): ms, after(ms, fn): cancel }. */
export function silentSpeaker(clock) {
  return {
    measure: cue => ({ duration: narrationSeconds(cue.say), words: [] }),
    speak(cue, { speed = 1, from = 0 } = {}) {
      const duration = narrationSeconds(cue.say);
      let rate = speed;
      const time = countdown(clock, leftAfter(duration, from) * 1000 / rate);
      return {
        duration,
        done: time.done,
        pause: time.hold,
        resume() { time.go(); },
        stop: time.end,
        // What is left of the cue takes the new speed from now on.
        setSpeed(next) {
          time.rescale(rate / next);
          rate = next;
        },
        heard: () => false,
      };
    },
  };
}

/**
 * How long a recording that should be playing may not move before its cue is given up on and keeps silent time: a
 * word that is merely late still moves, and is waited for.
 */
const RECORDING_LAG_MS = 2000;

/**
 * How long a cue's recording may take to start moving at all. The first sound a page plays can take seconds, while the
 * browser opens the audio device (seen in Firefox): the cue's time stands still meanwhile, so nothing is missed.
 */
const RECORDING_START_MS = 10_000;

/**
 * How often the speaker reads the recording's position while it plays. `timeupdate` comes only every 250 ms or so,
 * later on a busy page.
 */
const POLL_MS = 40;

/**
 * How far into the silence after a cue its recording plays on before it is stopped, in seconds of recording: what is
 * heard runs a little behind the position the element reports. The renderer leaves a guard of 2 s of silence after
 * every cue (and the next cue starts with a short lead of silence). The stop comes from a timer on the clock for the
 * moment the recording reaches it at the rate it plays (armed again whenever the position, the rate, a pause or a seek
 * moves that moment), backed by the polls. Only a page too busy to run any timer stops it late, and the guard absorbs
 * (2 − SILENT_TAIL_S) / speed of such lateness: 2 s at 0.75×, 1.5 s at 1×, 1 s at 1.5×, 0.6 s at 2.5× (the speech
 * tests hold the page that long at each speed).
 */
export const SILENT_TAIL_S = 0.5;

/** The rendered stretch of every cue of `tour`, keyed by the cue object, from a timing file's `<step>/<cue>` entries. */
function cueSegments(tour, timing) {
  const rendered = new Map();
  for (const scene of timing?.scenes ?? []) {
    for (const cue of scene.cues ?? []) rendered.set(`${scene.id}/${cue.id}`, cue);
  }
  const segments = new Map();
  for (const step of tour.steps) {
    for (const cue of step.cues) {
      const segment = rendered.get(`${step.id}/${cue.id}`);
      if (Number.isFinite(segment?.start) && Number.isFinite(segment?.speech_end) && segment.speech_end > segment.start) {
        segments.set(cue, segment);
      }
    }
  }
  return segments;
}

/**
 * A speaker that plays each cue's stretch of the tour's one recording: it seeks to the cue's `start` (plus `from`),
 * plays at `speed` and stops `SILENT_TAIL_S` after its `speech_end`, in the silence before the next cue. While the
 * recording is heard the cue's time is the recording's: `follow` is held until it plays, set to its position on every
 * poll, and held while it does not move; the cue's narration is done when the recording reaches `speech_end`. Muted,
 * the recording plays all the same, so the timing is identical with Sound off.
 *
 * - `tour` is the checked tour the player plays (cues are recognized as its own cue objects);
 * - `timing` is the renderer's timing file (`scenes[].cues[]` with `start`, `speech_end`, `end`; a step is a scene);
 * - `audio` is an HTMLAudioElement or anything with `currentTime`, `playbackRate`, `error`, `ended`, `play()` (a
 *   promise), `pause()`, `addEventListener(type, fn)` and `removeEventListener(type, fn)` (`error`, `timeupdate`,
 *   `playing`, `waiting`, `stalled`);
 * - `onFallback(reason)` is called once, the first time a cue cannot be heard: `'error'` (the file failed to load),
 *   `'missing'` (the cue has no rendered stretch), `'refused'` (the browser refused to play, as autoplay rules do) or
 *   `'stalled'` (the recording did not start within RECORDING_START_MS, or stopped moving for RECORDING_LAG_MS).
 *
 * A cue that cannot be heard keeps time silently on the clock: by the silent speaker's estimate when the audio failed
 * before it or the cue is missing, and for the rest of its rendered length when play() was refused, the recording
 * stalled or failed during it. After a refusal or a stall the next cue tries to play again.
 */
export function audioSpeaker({ tour, timing, audio, clock, onFallback = () => {} }) {
  const silent = silentSpeaker(clock);
  const segments = cueSegments(tour, timing);
  let failed = Boolean(audio.error);
  let reported = false;
  let owner = null;
  const fallBack = reason => {
    if (reported) return;
    reported = true;
    onFallback(reason);
  };
  audio.addEventListener('error', () => {
    failed = true;
    fallBack('error');
  });

  const wordsOf = segment => (segment.words ?? []).map(([offset, start]) => [offset, start]);

  return {
    measure(cue) {
      const segment = segments.get(cue);
      if (failed || !segment) return silent.measure(cue);
      return { duration: segment.speech_end - segment.start, words: wordsOf(segment) };
    },
    speak(cue, { speed = 1, from = 0, follow = null } = {}) {
      let rate = speed;
      const segment = segments.get(cue);
      if (failed || !segment) {
        fallBack(failed ? 'error' : 'missing');
        return silent.speak(cue, { speed, from });
      }
      // The audio element is shared: only the latest cue may play or pause it.
      const token = {};
      owner = token;
      const ownsAudio = () => owner === token;
      const duration = segment.speech_end - segment.start;
      const stopAt = Math.min(segment.speech_end + SILENT_TAIL_S, segment.end ?? Infinity);
      let wanted = false; // the tour wants the recording to play: not paused, stopped or over
      let said = false; // the narration has reached its speech end
      let over = false; // the recording has reached stopAt and is stopped for good
      let silentTime = null; // the countdown of a cue that keeps silent time after all
      let heard = true;
      let started = false; // the recording has moved at least once for this cue
      let lastPosition = -Infinity;
      let movedAt = 0;
      let cancelPoll = null;
      let cancelStop = null;
      let finish;
      const done = new Promise(resolve => { finish = resolve; });
      const position = () => audio.currentTime - segment.start;
      const sayDone = () => {
        if (said) return;
        said = true;
        finish();
      };

      const onWaiting = () => { if (wanted && ownsAudio()) follow?.hold(); };
      const listen = on => {
        const method = on ? 'addEventListener' : 'removeEventListener';
        audio[method]('timeupdate', check);
        audio[method]('playing', check);
        audio[method]('waiting', onWaiting);
        audio[method]('stalled', onWaiting);
      };
      const poll = () => {
        cancelPoll = clock.after(POLL_MS, () => {
          cancelPoll = null;
          check();
          if (wanted) poll();
        });
      };
      /**
       * Arm the stop for the moment the recording reaches `stopAt` at the rate it plays, so the silence after the cue
       * is never played into the next cue's words while waiting for a poll. On time, the speaker checks: stopped there,
       * or armed again for what is left (a recording that started late or waited for data).
       */
      function armStop() {
        cancelStop?.();
        cancelStop = null;
        if (!wanted || over) return;
        const left = Math.max(0, stopAt - audio.currentTime) * 1000 / rate;
        cancelStop = clock.after(Math.max(left, 1), () => {
          cancelStop = null;
          check();
          if (wanted && !over) armStop();
        });
      }
      function quiet() {
        wanted = false;
        cancelPoll?.();
        cancelPoll = null;
        cancelStop?.();
        cancelStop = null;
        listen(false);
        if (ownsAudio()) audio.pause();
      }
      /** The rest of this cue keeps time on the clock, from where the recording got to. */
      function keepSilentTime(reason) {
        if (silentTime || said) return;
        heard = false;
        fallBack(reason);
        quiet();
        follow?.release();
        silentTime = countdown(clock, leftAfter(duration, Math.max(from, lastPosition)) * 1000 / rate, sayDone);
      }
      function check() {
        if (!wanted) return;
        if (!ownsAudio()) {
          // The next cue has taken the audio over: this one is done.
          quiet();
          follow?.release();
          return sayDone();
        }
        if (failed) return keepSilentTime('error');
        const now = clock.now();
        const at = position();
        if (at > lastPosition + 1e-6) {
          lastPosition = at;
          movedAt = now;
          started = true;
          follow?.release();
          follow?.at(at);
          armStop();
        } else {
          // Not moving: the cue's time stands still with it, and a recording that does not move at all is given up.
          follow?.hold();
          if (now - movedAt >= (started ? RECORDING_LAG_MS : RECORDING_START_MS)) return keepSilentTime('stalled');
        }
        if (at >= duration || audio.ended) sayDone();
        if (audio.currentTime >= stopAt || audio.ended) {
          over = true;
          quiet();
          follow?.release();
        }
      }
      function play() {
        if (!ownsAudio() || over || silentTime || failed) return;
        wanted = true;
        follow?.hold();
        movedAt = clock.now();
        lastPosition = position();
        audio.playbackRate = rate;
        listen(true);
        poll();
        armStop();
        // A pause() while play() is pending also rejects it; only a rejection while still meant to play is a refusal.
        const start = () => {
          if (!wanted || !ownsAudio()) return;
          Promise.resolve(audio.play()).catch(() => {
            if (wanted && ownsAudio()) keepSilentTime('refused');
          });
        };
        // A seek still under way is finished first: playing into a pending seek has started without sound in Firefox.
        if (audio.seeking) audio.addEventListener('seeked', start, { once: true });
        else start();
      }

      // A seek starts that far into the cue's stretch; one past its speech has nothing left to say.
      if (leftAfter(duration, from) === 0) {
        over = true;
        sayDone();
      } else {
        audio.currentTime = segment.start + Math.max(0, from);
        play();
      }
      return {
        duration,
        done,
        pause() {
          if (silentTime) silentTime.hold();
          else quiet();
        },
        resume() {
          if (silentTime) silentTime.go();
          else play();
        },
        stop() {
          silentTime?.end();
          quiet();
        },
        // The rest of the cue plays at the new speed from where it is: the recording's rate, and the stop after it.
        setSpeed(next) {
          silentTime?.rescale(rate / next);
          rate = next;
          if (wanted && ownsAudio()) audio.playbackRate = next;
          armStop();
        },
        heard: () => heard && !failed,
        words: wordsOf(segment),
      };
    },
  };
}

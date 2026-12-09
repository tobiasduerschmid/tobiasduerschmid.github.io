/**
 * The recorded narration of a tour whose script names it under `media` (spec section "Audio, later";
 * docs/architecture-studio-tour-audio.md): the speaker the player uses and the state of the panel's Sound switch.
 *
 * The narration plays through audioSpeaker (tour-speech.mjs) once its timing file and the whole recording have
 * arrived; a cue spoken before then keeps time silently. The recording is fetched whole and played from memory, so a
 * seek to a cue never waits for the server or depends on how it answers a request for part of the file. Sound off mutes the recording, so the cues keep the recording's own timing and the
 * subtitles and actions stay where they were. The choice is not stored.
 *
 * When the recording or its timing cannot be used, `onFallback` is called once, at the first cue spoken from then on
 * (never before the tour starts), and the tour goes on with silent timing.
 */
import { audioSpeaker, silentSpeaker } from './tour-speech.mjs';

/**
 * `tour` is the checked tour with its `media`; `clock` the player's clock; `base` the URL the media paths are relative
 * to. Returns { speaker, setOn(on), heard() }: `heard()` says whether the narration is heard now, so the subtitle need
 * not be announced over it.
 */
export function createTourSound({ tour, clock, base, onFallback }) {
  const silent = silentSpeaker(clock);
  const audio = new Audio();
  let recorded = null;
  let on = true;
  let spoken = false;
  // The narration of the cue spoken last: whether it is heard is decided cue by cue.
  let speech = null;
  // Whether a fallback came before any cue was spoken, to be reported at the first one.
  let fellBack = false;
  let reported = false;

  const report = () => {
    if (reported) return;
    reported = true;
    onFallback();
  };
  /** A cue cannot be heard: report it once, at the first cue spoken from then on. */
  const fallBack = () => {
    fellBack = true;
    if (spoken) report();
  };

  /** The answer to a request for one of the narration's files, or an error naming the file. */
  const fetched = async path => {
    const response = await fetch(new URL(path, base));
    if (!response.ok) throw new Error(`The narration's ${path} answered ${response.status}.`);
    return response;
  };
  Promise.all([
    fetched(tour.media.timing).then(response => response.json()),
    fetched(tour.media.audio).then(response => response.blob()),
  ])
    .then(([timing, recording]) => {
      audio.src = URL.createObjectURL(recording);
      recorded = audioSpeaker({ tour, timing, audio, clock, onFallback: fallBack });
    })
    .catch(fallBack);

  return {
    speaker: {
      // Before the recording has arrived a cue is measured by its silent time; after, by its recording.
      measure: cue => (recorded ?? silent).measure(cue),
      speak(cue, options) {
        spoken = true;
        if (fellBack) report();
        speech = (recorded ?? silent).speak(cue, options);
        return speech;
      },
    },
    setOn(value) {
      on = value;
      audio.muted = !value;
    },
    // Before the recording has arrived the cues keep silent time, so nothing is heard yet; once it has, a cue is heard
    // unless its recording failed or the browser refused to play it.
    heard: () => on && recorded !== null && (speech?.heard() ?? true),
  };
}

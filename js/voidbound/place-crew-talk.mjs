/**
 * A talk with a crew member in a place (place-view.mjs): the crew interview's frame (interview-place.mjs), docked
 * small in the place, with the person's live face, the line they speak as a caption beside it, and the question or
 * answer the beat allows under the caption. The place, its things, its open panel and Kite stay as they were.
 *
 * mountCrewTalk(dock, { ctx, place, onClose }) → { show(talk, thing), update(), focus(), dispose() }
 * - ctx is the place's (place-view.mjs): session, exercise, getState, change, refresh, notebook, talked.
 * - talk is the place's talk: `{ speaker, turns }` or `{ speaker, script }`, with `scene` if the person talks from
 *   another place (a call on the intercom) and `acting` if a board's voice says the lines (board-crew-face.mjs); thing
 *   is the person's thing.
 * - onClose() runs when the student leaves the talk (its back button or Escape in it).
 * While a crew line plays, Kite falls silent (sound.mjs voiceStarts) and the music ducks; `crewTalkSpeaking()` says
 * whether one is playing now, so Kite's voice can hold its next line (kite-voice.mjs `quiet`).
 */
import { motionControl } from './motion.mjs';
import { interviewVoices, voiceStarts } from './sound.mjs';
import { setUnderscore } from './score.mjs';
import { voices } from './mixer.mjs';

let speakingTalks = 0;

/** Whether a crew member is speaking in a place's talk now. */
export const crewTalkSpeaking = () => speakingTalks > 0;

// Keep the last complete call in flow while its successor is being laid out.
// There is at most one pending call, even during a rapid A → B → A switch.
export function mountCrewTalk(dock, options) {
  let current, pending;
  const connecting = document.createElement('p');
  connecting.className = 'place-talk-connecting';
  connecting.textContent = 'Connecting to the crew…';
  connecting.setAttribute('role', 'status');
  dock.append(connecting);

  function focus() {
    if (!current || pending) return;
    dock.scrollIntoView({ block: 'nearest' });
    current.focus();
  }

  return {
    show(talk, thing) {
      dock.setAttribute('aria-busy', 'true');
      pending?.dispose();
      current?.hold();
      const origin = document.activeElement;
      const call = createCall(options, talk, thing, () => {
        if (pending !== call) return;
        current?.dispose();
        current = call;
        pending = null;
        connecting.remove();
        dock.dataset.speaker = talk.speaker;
        call.slot.inert = false;
        call.slot.className = 'place-talk-dock';
        dock.removeAttribute('aria-busy');
        // A slow connection must not steal focus back from another control.
        if (document.activeElement === origin) focus();
      });
      pending = call;
      dock.append(call.slot);
    },
    update: () => (pending ?? current)?.update(),
    focus,
    dispose() {
      pending?.dispose();
      current?.dispose();
      pending = current = null;
      connecting.remove();
      dock.removeAttribute('aria-busy');
      delete dock.dataset.speaker;
    },
  };
}

function createCall({ ctx, place, onClose }, talk, thing, ready) {
  const slot = document.createElement('div');
  slot.className = 'place-talk-loading';
  slot.dataset.thingPanel = thing.id;
  const frame = document.createElement('iframe');
  frame.title = thing.label;
  frame.className = 'place-talk-frame';
  frame.src = new URL('interview/', document.baseURI).href;
  // Until the crew is ready the frame can hold an error page: keep it out of the reading order.
  slot.inert = true;
  slot.append(frame);
  let api = null;
  let speaking = false;
  function duck(now) {
    if (now === speaking) return;
    speaking = now;
    speakingTalks += now ? 1 : -1;
    if (now) voiceStarts.dispatchEvent(new Event('start'));
    setUnderscore(now);
  }
  frame.voidboundInterview = {
    index: ctx.exercise.missionIndex, session: ctx.session, sound: interviewVoices(), motion: motionControl,
    connectInterviewAudio: (trigger, player) => voices.connect(player),
    ready,
    close: () => onClose(),
    place: {
      speaker: talk.speaker, scene: talk.scene ?? place.backdrop.scene, title: thing.label,
      exitLabel: place.talkBack ?? 'Back to ' + place.name,
      ...(talk.script ? { script: talk.script, ctx } : { turnIds: talk.turns }),
      ...(talk.acting ? { acting: talk.acting } : {}),
      onHeard: () => { ctx.talked?.(); ctx.refresh(); },
      onSpeech: duck,
      resized: height => { frame.style.blockSize = height + 'px'; },
      attach(handle) { api = handle; },
    },
  };
  return {
    slot,
    hold() {
      slot.inert = true;
      slot.className = 'place-talk-held';
      delete slot.dataset.thingPanel;
      api?.pause();
      duck(false);
    },
    update: () => api?.update(),
    focus: () => api.focus(),
    dispose() {
      api?.pause();
      duck(false);
      slot.remove();
    },
  };
}

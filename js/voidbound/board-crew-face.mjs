/**
 * A crew member's live face on a board (design section 39): the portrait of the crew interviews (place-crew-talk.mjs),
 * without its frame's controls, acting the line the crew's voice says (board-crew-voice.mjs, board-crew-acting.mjs). It
 * fills its container and is decoration: every line stands as text beside it. Someone this exercise's interview does
 * not cast (Malik in Dead Air) is lent the cast of the exercise that does. Wherever no live face can be drawn, the still
 * portrait shows; while one is on its way nobody does, as the still holds the head differently and would jump.
 *
 * mountCrewFace(container, { person: { id, name, scene }, services, content, voice, acts(line)?, calls? }) →
 *   { ready, react(event) → Promise, hear(), watch(ms), dispose() }
 * - `ready`: settles once the face that will speak is on screen and its facial solves are in (a solve that comes later
 *   counts from the next line on). The voice waits at most 4.5 seconds including the greeting.
 *   The container says `data-connecting` only until the portrait shows.
 * - `calls`: the face opens as a call does: in the pose it is painted in, then turning to the student; `ready` waits for it.
 * - `acts`: which of the lines said on the board are this face's own; the face of a conversation takes every one.
 * - `react`: one small movement about something that happened; `hear`: the student said something; `watch`: they look
 *   at the diagram for `ms`.
 * A face that is disposed of leaves its still portrait.
 */
import { boardCrewLines, crewVoiced, exerciseCrewLines } from './crew-clips.mjs';
import { createCrewActing } from './board-crew-acting.mjs';
import { crewScenario } from './crew-dialogue.mjs';

// The frame's own controls and captions: the board says the words itself.
const FACE_ONLY = `
.interview-stage__speech, .interview-prompts, .crew-place-answers, .crew-speaker, .interview-header,
.interview-audio-menu, .interview-exit, .interview-console { display: none !important; }
.interview, .interview-page, .interview-stage__scene { padding: 0 !important; margin: 0 !important; inset: 0 !important; }
.crew-place-portrait { padding: 0 !important; margin: 0 !important; }
.interview-stage__scene { inline-size: 100vw !important; block-size: 100vh !important; max-inline-size: none !important; }
.interview-stage { padding: 0 !important; margin: 0 !important; grid-template-columns: minmax(0, 1fr) !important; }
html, body { overflow: hidden !important; }`;

/** A crew member's still portrait. */
export const stillPortrait = id => new URL(`../../assets/voidbound/portraits/calls/${id}.webp`, import.meta.url).href;

function faceOnly(frame) {
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  const inject = () => {
    const doc = frame.contentDocument;
    if (!doc?.head || doc.getElementById('board-face-only')) return Boolean(doc?.getElementById('board-face-only'));
    const style = doc.createElement('style');
    style.id = 'board-face-only';
    style.textContent = FACE_ONLY;
    doc.head.append(style);
    return true;
  };
  frame.addEventListener('load', inject);
  const timer = setInterval(() => { if (!frame.isConnected || inject()) clearInterval(timer); }, 100);
}

// A slow machine waits this long for the live face before the voice starts without it.
const PATIENCE = 4500;
let draws;
/** Whether this browser can draw a live face at all. */
function canDraw() {
  if (draws === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2');
    draws = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return draws;
}
/** The live face is on screen: its frame shows, and the first picture is drawn in it. */
const drawn = container => {
  const frame = container.querySelector('.place-talk-dock iframe');
  return Boolean(frame?.contentDocument?.querySelector('.crew-actor:not([hidden])'));
};
// One deadline for the entire first line, whether it starts with a still or a live portrait.
function firstLine() {
  const waiting = new AbortController();
  const release = () => waiting.abort();
  const ready = new Promise(resolve => {
    const deadline = setTimeout(release, PATIENCE);
    waiting.signal.addEventListener('abort', () => {
      clearTimeout(deadline);
      resolve();
    }, { once: true });
  });
  return { ready, release, signal: waiting.signal };
}

const MISSIONS = [0, 1, 2, 3];
/** The interview session with `id` in its cast: as it is, or with that person from the exercise that casts them. */
export function sessionWith(session, id) {
  const { scenario } = session;
  if (scenario.stakeholders.some(item => item.id === id)) return session;
  const person = MISSIONS.flatMap(index => crewScenario(index)?.stakeholders ?? []).find(item => item.id === id);
  if (!person) return null;
  const lent = { ...scenario, stakeholders: [...scenario.stakeholders, person] };
  return new Proxy(session, { get(target, key) {
    if (key === 'scenario') return lent;
    const value = Reflect.get(target, key);
    return typeof value === 'function' ? value.bind(target) : value;
  } });
}

/**
 * The recorded clips of person `id` on every board: exercise 1's and each later exercise's (exercise 2's Sophia speaks
 * only on its board). The face acts a line only with its clip among these.
 */
export const clipsFor = id => [...boardCrewLines, ...Object.values(exerciseCrewLines).flat()]
  .filter(line => line.person === id && crewVoiced(line.text)).map(line => line.clip);

/** The board's voice as one face hears it: a line that is someone else's is silence. */
export function ownVoice(voice, acts) {
  const own = () => Boolean(voice.line()) && acts(voice.line());
  const { audio } = voice;
  return {
    line: () => (own() ? voice.line() : null),
    audio: {
      get currentSrc() { return own() ? audio.currentSrc : ''; },
      get currentTime() { return own() ? audio.currentTime : 0; },
      get duration() { return own() ? audio.duration : NaN; },
      get paused() { return !own() || audio.paused; },
      get ended() { return own() && audio.ended; },
      get error() { return own() ? audio.error : null; },
      hasAttribute: name => own() && audio.hasAttribute(name),
      addEventListener: (...listener) => audio.addEventListener(...listener),
    },
  };
}

/** Hold the voice for the live portrait, its first line's facial motion and the turn at the start of a call. */
export function connectCrewFace(container, { acting, calls, reduced }) {
  const line = firstLine();
  let timer, solved;
  const motion = new Promise(resolve => { solved = resolve; });
  if (reduced) solved(); // No solve is requested when the portrait holds still.
  const loading = solves => Promise.resolve(solves).then(solved, solved);
  container.dataset.connecting = '';
  const greets = calls && !reduced;
  if (greets) acting.callComing(line.signal);
  line.signal.addEventListener('abort', () => {
    clearTimeout(timer);
    delete container.dataset.connecting;
  }, { once: true });
  function show() {
    if (!drawn(container)) {
      timer = setTimeout(show, 60);
      return;
    }
    container.dataset.live = '';
    delete container.dataset.connecting;
    // Let the painted pose and the turn play while the solves are still on their way.
    if (greets) timer = setTimeout(() => Promise.all([motion, acting.answer()]).then(line.release), 300);
    else motion.then(line.release);
  }
  show();
  return { ready: line.ready, loading, dispose: line.release };
}

function connectStill(still) {
  const line = firstLine();
  still.decode().then(line.release, line.release);
  return { ready: line.ready, dispose: line.release };
}

export function mountCrewFace(container, { person, services, content, voice, acts = () => true, calls = false }) {
  const heard = ownVoice(voice, acts);
  const acting = createCrewActing(heard);
  let talk = null;
  let over = false;
  // Decoration: neither read nor focused, its own status lines included.
  container.inert = true;
  const still = document.createElement('img');
  still.className = 'board-crew-still';
  still.alt = '';
  still.src = stillPortrait(person.id);
  container.replaceChildren(still);
  const stopListening = voice.onChange(acting.changed);

  const live = services?.session?.();
  const session = live && canDraw() ? sessionWith(live, person.id) : null;
  const connection = session
    ? connectCrewFace(container, { acting, calls, reduced: document.documentElement.classList.contains('still') })
    : connectStill(still);
  if (session) {
    const { loading } = connection;
    import('./place-crew-talk.mjs').then(({ mountCrewTalk }) => {
      if (over) return;
      const ctx = { exercise: content, session, getState: services.getState, change: services.change, refresh: () => {}, talked: () => {} };
      const place = { name: 'the board', talkBack: 'Back to the board', backdrop: { scene: person.scene } };
      talk = mountCrewTalk(container, { ctx, place, onClose: () => {} });
      // The board's voice says the lines; the frame only draws the face, so its script is one silent line.
      const clips = clipsFor(person.id);
      talk.show({ speaker: person.id, script: [{ id: 'board', speaker: person.id, text: person.name, recorded: false, unrecorded: true }],
        acting: { ...acting, audio: heard.audio, clips, loading } }, { id: 'crew-' + person.id, label: person.name });
      const frame = container.querySelector('iframe');
      if (frame) faceOnly(frame);
    }).catch(() => { /* The still portrait stays. */ });
  }

  return {
    person: person.id,
    ready: connection.ready,
    react: event => acting.react(event, person.id),
    hear: acting.hear,
    watch: acting.watch,
    dispose() {
      over = true;
      connection.dispose();
      delete container.dataset.connecting;
      delete container.dataset.live;
      stopListening();
      talk?.dispose();
      container.replaceChildren(still);
    },
  };
}

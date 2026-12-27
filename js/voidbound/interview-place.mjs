/**
 * The crew interview as a talk in a place on the ship (place-crew-talk.mjs hosts it): the same frame, player, face and
 * captions as the crew interviews, drawn small beside a caption strip, for one person and only what the place's beat
 * allows. Runs inside the interview frame, which calls it when the host passes `place` on its channel.
 *
 * openPlaceTalk(channel, { arrangeOverlays })
 * channel: the crew interview's (interview-dialog.mjs interviewCrew) — index, session, sound, motion, ready, close,
 *   connectInterviewAudio — plus `place`:
 *   { speaker, scene, exitLabel, title,
 *     turnIds?, autoPin?, onHeard?(turnId)          a talk of the crew's turns: one next question at a time, each
 *                                                   asked once; a reply with evidence is pinned, so it reaches the
 *                                                   notebook
 *     script?, ctx?                                 a scripted talk (place-talk.mjs mountScriptedTalk's lines and
 *                                                   ctx): each line is spoken as it opens, its answer control under it
 *     acting?                                       how a face acts another player's audio (board-crew-acting.mjs)
 *     onSpeech?(speaking), resized?(height), attach?({ update(), focus(), pause() }) }
 * The host calls `update()` after the products change and `focus()` to move into the talk.
 */
import { crewRecordings, recordingRevision } from './interviewer.mjs';
import { mountInterview } from '../stakeholder-interview/player.mjs';
import { openOverlay } from '../stakeholder-interview/overlays.mjs';
import { animateInterview } from './interview-motion.mjs';
import { answerControl } from './place-talk.mjs';

/**
 * The live interview seen through one place: one person, the place's turns, and nothing else of the voyage's
 * conversation. Asking and pinning go to the live session, so the exercise saves them as it always has.
 */
function placeSession(live, person, { autoPin, onAsked }) {
  const own = new Set(person.turns.map(turn => turn.id));
  const next = () => person.turns.find(turn => !live.heard.has(turn.id) && live.unlocked(turn)) ?? null;
  const entries = new Map([...live.entries].map(([id, entry]) => [id, own.has(id) ? { person, turn: entry.turn } : entry]));
  const history = () => live.history.filter(id => own.has(id));
  const overrides = {
    scenario: { ...live.scenario, stakeholders: [person], opening: null, debrief: [] },
    entries,
    // The person of this place is the one who speaks, whoever the student talked to last elsewhere.
    get speaker() { return person.id; },
    get history() { return history(); },
    choices: () => [next()].filter(Boolean),
    suggestion: () => next(),
    upcoming: () => [next()].filter(Boolean).map(turn => ({ person, turn, steps: 1 })),
    available: () => person.turns.filter(turn => live.unlocked(turn)),
    leads: () => [],
    uninterviewed: () => [],
    lastReply: () => entries.get(history().at(-1))?.turn ?? null,
    ask(speaker, id) {
      const turn = live.ask(speaker, id);
      const pinned = autoPin && Boolean(turn.evidence) && !live.pins.has(id);
      if (pinned) live.pin(id);
      onAsked(id, pinned);
      return turn;
    },
  };
  return new Proxy(live, {
    get(target, key) {
      if (key in overrides) return overrides[key];
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** The recordings of a script: a recorded line's own clip, also as the greeting when the talk opens on it. */
function scriptClips(person, lines, first) {
  const clip = line => line.id + '.mp3' + recordingRevision;
  const clips = Object.fromEntries(lines.filter(line => line.recorded).map(line => [person.id + '/' + line.id, clip(line)]));
  if (first.recorded) clips[person.id + '/intro'] = clip(first);
  return clips;
}

// The stage publishes the speaker, byline and decoded picture together.
// loadSettingImages also finishes on error or timeout, with a text reply.
function firstPortrait(stage) {
  if (stage.dataset.person) return;
  return new Promise(resolve => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      resolve();
    });
    observer.observe(stage, { attributes: true, attributeFilter: ['data-person'] });
  });
}

export async function openPlaceTalk({ index, session: live, sound, motion, ready, close, connectInterviewAudio, place }, { arrangeOverlays }) {
  const root = document.querySelector('[data-interview]');
  const crew = live.scenario.stakeholders.find(item => item.id === place.speaker);
  const reduced = () => window.frameElement.ownerDocument.documentElement.classList.contains('still');
  root.dataset.placeTalk = place.script ? 'script' : 'turns';
  root.querySelector('.interview-exit').lastChild.textContent = ' ' + place.exitLabel;
  root.querySelector('h1').textContent = place.title;
  connectInterviewAudio(root.querySelector('[data-audio-settings]'), root.querySelector('[data-stage-audio]'));
  const guidance = root.querySelector('[data-crew-guidance]');
  const audio = root.querySelector('[data-stage-audio]');
  const aloud = root.querySelector('[data-sound]');
  // With motion reduced, a line is read from the captions and heard on the student's press of Play.
  aloud.checked = sound && !reduced();
  const backdrop = root.querySelector('template[data-setting-for]').content.querySelector('[data-stage-src]');
  // Use the live camera's framing while WebGL starts or motion is off.
  const image = 'portraits/calls/' + place.speaker + '.webp';
  backdrop.dataset.stageSrc = new URL(image, new URL(backdrop.dataset.stageSrc, document.baseURI)).href;
  for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, () => place.onSpeech?.(event === 'playing'));

  // ---------------------------------------------------------------- A talk of the crew's turns, or a script
  const lines = place.script ?? [];
  const state = () => place.ctx.getState();
  const lineDone = line => !line.answer || line.answer.done(state().products, state().view);
  // The open line: the first not yet answered, else the last.
  const openLine = () => lines.find(line => !lineDone(line)) ?? lines.at(-1);
  let shownLine = place.script ? openLine() : null;
  const person = {
    ...crew,
    turns: place.script ? [] : place.turnIds.map(id => crew.turns.find(turn => turn.id === id)).filter(Boolean),
    // A script opens on its open line, spoken where the person's greeting would be.
    ...(place.script ? { intro: shownLine.text, unrecorded: !shownLine.recorded } : {}),
  };
  const ask = root.querySelector('#interview-ask');
  const choices = root.querySelector('[data-choices]');
  ask.textContent = 'Ask ' + crew.name;
  const session = placeSession(live, person, {
    autoPin: place.autoPin ?? true,
    onAsked(id, pinned) {
      guidance.textContent = pinned ? 'Added to your notebook.' : '';
      place.onHeard?.(id);
    },
  });
  const clips = place.script ? scriptClips(person, lines, shownLine) : crewRecordings(index, session.scenario);
  // A short line is read whole, the reply first, as in the crew interviews.
  root.querySelector('[data-interview-stage]').dataset.readReplyFirst = '';
  const speech = root.querySelector('.interview-stage__speech');
  speech.tabIndex = -1;
  function markAsked() {
    root.toggleAttribute('data-place-asked', !place.script && !session.choices().length);
  }
  const player = mountInterview(root, { scenario: session.scenario, clips }, {
    session, canPin: () => false, onReply: markAsked,
    // After a reply, the next question; once all are asked, the reply itself.
    focusAfterAsk: () => choices.querySelector('button') ?? speech,
  });
  arrangeOverlays(root);
  root.querySelector('.interview-audio-menu').open = false;
  // The name and role stand under the face, the caption strip beside them.
  const stage = root.querySelector('[data-interview-stage]');
  const portrait = document.createElement('div');
  portrait.className = 'crew-place-portrait';
  stage.prepend(portrait);
  portrait.append(stage.querySelector('.interview-stage__scene'), root.querySelector('.crew-speaker'));
  animateInterview(root, place.scene, motion, () => ({ seconds: 0, count: 0, gpu: true }), place.acting);

  // ---------------------------------------------------------------- The script's answer controls
  const answers = document.createElement('div');
  answers.className = 'crew-place-answers';
  root.querySelector('.interview-prompts').append(answers);
  const saidOf = line => (line?.answer?.kind === 'say' ? line.answer.said?.(state().products) : undefined);
  // What the last answer's feedback said stays above the next line's answer, so a right choice is still explained.
  function showAnswer({ focus, feedback = '' }) {
    const said = document.createElement('p');
    said.className = 'crew-place-feedback';
    said.textContent = feedback;
    answers.replaceChildren(...(feedback ? [said] : []),
      ...(shownLine.answer ? [answerControl(shownLine.answer, place.ctx, 'crew-place-' + shownLine.id)] : []));
    if (focus) answers.querySelector('input:checked, input, textarea, button')?.focus();
  }
  function update() {
    markAsked();
    if (!place.script) return;
    const line = openLine();
    if (line === shownLine) return;
    const before = lines[lines.indexOf(line) - 1];
    const feedback = answers.querySelector('.place-talk-feedback')?.textContent ?? '';
    shownLine = line;
    player.speak(person, { id: line.id, reply: line.text }, { play: aloud.checked, said: saidOf(before) });
    // Focus follows the student's own press into the next answer.
    showAnswer({ focus: root.contains(document.activeElement) || document.activeElement === document.body, feedback });
  }
  if (place.script) showAnswer({ focus: false });
  markAsked();

  // ---------------------------------------------------------------- Leaving, size and focus
  function leave() {
    document.activeElement?.blur();
    audio.pause();
    place.onSpeech?.(false);
    close();
  }
  root.querySelector('.interview-exit').addEventListener('click', event => {
    event.preventDefault();
    leave();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (document.querySelector('dialog[open], ' + openOverlay)) return;
    event.preventDefault();
    leave();
  });
  // A dialog of the ship (the notebook) makes the talk inert and blurs it: back in the talk, focus returns where it was.
  let lastFocus = null;
  document.addEventListener('focusin', event => { lastFocus = event.target; });
  window.addEventListener('focus', () => {
    if ((document.activeElement === document.body || !document.activeElement) && lastFocus?.isConnected) lastFocus.focus();
  });
  // Keep receiving exercise updates while the first portrait is loading.
  // The host only calls focus() after the frame is measured and interactive.
  place.attach?.({
    update,
    pause: () => audio.pause(),
    focus() {
      const target = choices.querySelector('button') ?? answers.querySelector('input:checked, input, textarea, button') ?? speech;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest' });
    },
  });
  // Size before handing off focus. Otherwise the browser scrolls the
  // question into the iframe's provisional viewport, cropping the face.
  await firstPortrait(stage);
  if (!window.frameElement) return;
  const fit = () => place.resized?.(Math.ceil(root.getBoundingClientRect().height));
  fit();
  // A caption wrapping as fonts load can push an already focused question
  // below the host's scrollport. Follow it only while the talk has focus.
  new ResizeObserver(() => {
    fit();
    const target = document.activeElement;
    if (document.hasFocus() && choices.contains(target)) target.scrollIntoView({ block: 'nearest' });
  }).observe(root);
  ready?.();
}

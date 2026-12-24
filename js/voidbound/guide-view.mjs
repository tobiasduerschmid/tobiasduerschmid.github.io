/**
 * Kite's panel in the exercise room: one region in one fixed place beside the step, independent of the step views. It
 * shows the guide (guide.mjs) for the step on screen: a screen's orientation one part at a time, then the open stop's
 * three layers (what you are seeing, what to do, and once done what it showed), "Show me", "Why?", the background
 * Kite offers once a concept has been seen, follow-up questions and "Where are we?". It points at what it talks about
 * with a ring (guide-targets.mjs) and, inside the Studio frame, through mission mode (studio-console.mjs).
 *
 * Updates are announced politely, once per new instruction; focus stays where the student is, except in what the
 * student opens here. Nothing animates when motion is reduced, and nothing prints.
 *
 * Kite speaks (kite-voice.mjs): each new line he shows plays its recording once, if it has one; with "Just tell me
 * what to do next" only his instructions do. A line he says has a "Hear again" button after it; one without a
 * recording is text only. The speaker switch in the header turns his voice off and on, saved in the guide record
 * as `voice`. He stays silent under a crew line, an open interview and a playing picture; the text is the caption.
 *
 * mountGuide(room, { content, getState, record(), change(mutate(record) → record), handbook, studioConsole(),
 *   shownStep(), topicOf(question), ownWhere = true }) → { update(), stepShown(stepId), studioEvent(event), pictures, dispose() }
 *
 * `ownWhere: false` leaves "Where are we?" to the step on screen (a place shows it beside its objective); the panel
 * then keeps only the backgrounds so far. In an exercise played as places, the step's way on is the place's leave
 * button. While a picture plays, the room carries the class `kite-picture-playing`, so nothing else in it moves.
 *
 * `pictures` is the one interface for the pictures a background or follow-up may carry: `mount(id) → boolean` draws
 * the registered picture `id` (registerPicture) into the panel's picture region, `pose(seconds)` shows it at a time,
 * `unmount()` removes it.
 */
import { element, button } from './console.mjs';
import {
  answerTyped, countUse, guideOf, offersBackground, openBackground, pendingPart, position, problemNow, reachableFollowUps,
  seePart, settingOf, skip, stepChange, unlockedConcepts, withSetting,
} from './guide.mjs';
import { findTarget } from './guide-targets.mjs';
import { cards } from './handbook-cards.mjs';
import { placeOf } from './place-model.mjs';
import { createKiteVoice } from './kite-voice.mjs';
import { kiteSpeedControl, kiteSpeedOf, withKiteSpeed } from './kite-speed.mjs';
import { voiceSpeaking } from './sound.mjs';
import { crewTalkSpeaking } from './place-crew-talk.mjs';

const POINTED = 'kite-pointed';
const PLAYING = 'kite-picture-playing';
const pictureFactories = new Map();
const pictureDetails = new Map();

/**
 * Registers the drawing of picture `id`: `factory(container, { reduced, onDone }) → { pose(seconds), steps?: number[],
 * play?(), pause?(), replay?(), dispose?() }`. `reduced` is true when the game's own setting (the `still` class) or the
 * system asks for reduced motion: the picture then shows one settled still and runs no frame loop. A picture that
 * plays calls `onDone` when it reaches its end; with `play` and `pause` it gets a Pause and Play button.
 * Until a picture is registered, a background that names it shows no picture region at all. `details.description`
 * says in words what the picture shows; it names the picture region.
 */
export function registerPicture(id, factory, details = {}) {
  pictureFactories.set(id, factory);
  pictureDetails.set(id, details);
}

/** The registered picture `id`: `{ factory, details }`, or null. The board's Kite column draws pictures through it. */
export function registeredPicture(id) {
  return pictureFactories.has(id) ? { factory: pictureFactories.get(id), details: pictureDetails.get(id) ?? {} } : null;
}

let panelCount = 0;
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function heading(level, text, className) {
  const node = element('h' + level, text, className);
  return node;
}

export function mountGuide(room, { content, getState, record, change, handbook, studioConsole, shownStep, topicOf, ownWhere = true }) {
  const guide = guideOf(content);
  const id = 'kite-guide-' + ++panelCount;
  const panel = element('section', '', 'kite-guide');
  panel.setAttribute('aria-labelledby', id + '-title');
  const title = heading(3, 'Kite · Your guide', 'kite-guide-title');
  title.id = id + '-title';
  title.tabIndex = -1;
  // His voice: a switch in the header, and a "Hear again" button after each line that has a recording.
  const voiceOn = () => record().voice !== false;
  const interviewOpen = () => [...document.querySelectorAll('iframe[title="Crew interviews"]')].some(frame => frame.offsetParent);
  const voice = createKiteVoice({
    on: voiceOn,
    quiet: () => room.classList.contains(PLAYING) || voiceSpeaking() || crewTalkSpeaking() || interviewOpen(),
  });
  const voiceSwitch = button('Kite’s voice', () => {
    const on = !voiceOn();
    if (!on) voice.stop();
    change(current => ({ ...current, voice: on }));
    voiceSwitch.setAttribute('aria-pressed', String(on));
  }, 'kite-guide-voice');
  voiceSwitch.setAttribute('aria-pressed', String(voiceOn()));
  // How fast he speaks, kept with his voice switch; a change reaches the line he is saying.
  voice.setSpeed(kiteSpeedOf(record()));
  const speedControl = kiteSpeedControl(document, {
    id: id + '-speed', value: kiteSpeedOf(record()), className: 'kite-guide-speed',
    onChange: speed => {
      voice.setSpeed(speed);
      change(current => withKiteSpeed(current, speed));
    },
  });
  const header = element('div', '', 'kite-guide-header');
  header.append(title, voiceSwitch, speedControl);
  const replays = new Map();
  // Sets `node`'s words; the line Kite says is `said` (the words without a lead such as "It showed:").
  function spoken(node, text, said = text) {
    node.textContent = text ?? '';
    let replay = replays.get(node);
    if (!replay && voice.voiced(said)) {
      replay = button('Hear again', () => voice.replay(replay.dataset.said), 'kite-guide-replay');
      node.after(replay);
      replays.set(node, replay);
    }
    if (replay) replay.dataset.said = voice.voiced(said) ? said : '';
  }
  // A replay button shows only beside a line that is on screen and recorded.
  function syncReplays() {
    for (const [node, replay] of replays) replay.hidden = node.hidden || !node.textContent || !replay.dataset.said || !node.isConnected;
  }
  const announcer = element('p', '', 'sr-only');
  announcer.setAttribute('role', 'status');

  const transition = element('p', '', 'kite-guide-transition');
  const forStep = element('p', '', 'kite-guide-for');

  // A screen's orientation, one part at a time.
  const orient = element('div', '', 'kite-guide-orient');
  const orientText = element('div');
  const orientNext = button('Next', () => seeCurrentPart());
  const orientSkip = button('I know this', () => skipCurrent({ kind: 'part' }));
  orient.append(orientText, orientNext, orientSkip);

  // The open stop's layers.
  const stopArea = element('div', '', 'kite-guide-stop');
  const seeTitle = heading(4, 'What you are seeing');
  const seeText = element('p', '', 'kite-guide-see');
  const seeSkip = button('I know this', () => skipCurrent({ kind: 'see' }));
  const seeLayer = element('div', '', 'kite-guide-layer');
  seeLayer.append(seeTitle, seeText, seeSkip);
  const doTitle = heading(4, 'What to do');
  const showedText = element('p', '', 'kite-guide-showed');
  const todoText = element('p', '', 'kite-guide-todo');
  const yoursText = element('p', '', 'kite-guide-yours');
  const retryText = element('p', '', 'kite-guide-retry');
  const conceptAgain = element('p', '', 'kite-guide-again');
  const showMe = button('Show me', () => doShowMe());
  const shownMe = element('p', '', 'kite-guide-done');
  const whyButton = button('Why?', () => toggleWhy());
  whyButton.setAttribute('aria-expanded', 'false');
  const whyText = element('p', '', 'kite-guide-why');
  whyText.id = id + '-why';
  whyButton.setAttribute('aria-controls', whyText.id);
  const doLayer = element('div', '', 'kite-guide-layer');
  const actions = element('div', '', 'kite-guide-actions');
  actions.append(showMe, whyButton);
  doLayer.append(doTitle, showedText, todoText, yoursText, retryText, conceptAgain, actions, shownMe, whyText);
  stopArea.append(seeLayer, doLayer);

  // The offer to keep to instructions after three skips in a row.
  const offer = element('div', '', 'kite-guide-offer');
  offer.append(element('p', 'You know a lot of this already. Shall I keep to what to do next from here on?'),
    button('Just tell me what to do next', () => { change(current => withSetting(current, content, 'instructions')); offer.hidden = true; }),
    button('Keep explaining', () => { offer.hidden = true; }));
  offer.hidden = true;

  // The background, offered once its stop is done and opened on request.
  const backgroundOffer = button('', () => openConcept(offeredConcept, backgroundOffer));
  const background = element('section', '', 'kite-guide-background');
  background.setAttribute('aria-labelledby', id + '-background');
  const backgroundTitle = heading(4, '', 'kite-guide-background-title');
  backgroundTitle.id = id + '-background';
  backgroundTitle.tabIndex = -1;
  const backgroundBody = element('div');
  const picture = element('figure', '', 'kite-guide-picture');
  const pictureStage = element('div', '', 'kite-guide-picture-stage');
  const pictureControls = element('div', '', 'kite-guide-picture-controls');
  picture.append(pictureStage, pictureControls);
  picture.hidden = true;
  const backgroundSkip = button('I know this', () => skipCurrent({ kind: 'background' }));
  const backgroundClose = button('Close background', () => closeConcept());
  background.append(backgroundTitle, picture, backgroundBody, backgroundSkip, backgroundClose);
  background.hidden = true;

  // Follow-up questions, and the student's own.
  const followToggle = button('Ask a follow-up', () => toggleFollowUps());
  followToggle.setAttribute('aria-expanded', 'false');
  const follow = element('div', '', 'kite-guide-follow');
  follow.id = id + '-follow';
  followToggle.setAttribute('aria-controls', follow.id);
  const followList = element('ul', '', 'kite-guide-follow-list');
  const answer = element('div', '', 'kite-guide-answer');
  answer.tabIndex = -1;
  const form = element('form', '', 'kite-guide-ask');
  const askLabel = element('label', 'Your own question');
  const askInput = element('input');
  askInput.type = 'text';
  askInput.id = id + '-ask';
  askInput.placeholder = 'A question about what is on screen now';
  askLabel.htmlFor = askInput.id;
  const askButton = element('button', 'Ask Kite');
  askButton.type = 'submit';
  form.append(askLabel, askInput, askButton);
  follow.append(followList, answer, form);
  follow.hidden = true;

  // Where are we?
  const where = element('details', '', 'kite-guide-where');
  const whereSummary = element('summary', 'Where are we?');
  const whereText = element('div');
  const whereConcepts = element('div', '', 'kite-guide-concepts');
  where.append(whereSummary, whereText);
  if (ownWhere) where.append(whereConcepts);

  panel.append(header, transition, forStep, orient, stopArea, offer, backgroundOffer, background, followToggle, follow,
    ...(ownWhere ? [where] : [whereConcepts]), announcer);
  const body = room.querySelector('.exercise-body');
  body.querySelector('#exercise-step').before(panel);

  let stepId = null;
  let shownStop = null;
  let shownPart = null;
  let offeredConcept = null;
  let openConceptId = null;
  let lastAnnounced = '';
  let pointed = null;
  let partTarget = null;
  let pictureHandle = null;
  const events = new Set();
  const lifetime = new AbortController();

  const setting = () => settingOf(record(), content);
  const state = () => getState();
  const stopById = stopId => guide.stops.find(stop => stop.id === stopId);

  // ---------------------------------------------------------------- Pointing
  function point(targetId, studioTarget, { scroll }) {
    const target = targetId ? findTarget(room, targetId) : null;
    if (target !== pointed) {
      pointed?.classList.remove(POINTED);
      target?.classList.add(POINTED);
      pointed = target;
    }
    if (!scroll || !target) return;
    // Never move what the student is working in.
    if (!target.contains(document.activeElement)) target.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    if (studioTarget) studioConsole()?.point(studioTarget);
  }

  function announce(text) {
    if (!text || text === lastAnnounced) return;
    lastAnnounced = text;
    announcer.textContent = text;
  }

  // ---------------------------------------------------------------- Orientation
  function currentScreens() {
    const screens = ['overview', 'room'];
    if (stepId === 'diagnose' && state().products.diagnose.ranBroken) screens.push('instrument');
    const frame = stepId === 'design' ? findTarget(room, 'studio') : null;
    if (frame) screens.push('studio');
    if (frame && state().products.design.plans?.length && !frame.querySelector('iframe')?.inert) screens.push('studio-open');
    return screens;
  }

  function pendingOrientation() {
    if (setting() !== 'full') return null;
    const { seen } = record();
    for (const screen of currentScreens()) {
      if (screen === 'overview') {
        if (!seen.includes('overview')) return { id: 'overview', target: 'now', overview: true };
        continue;
      }
      const part = pendingPart(guide, screen, seen);
      if (part) return part;
    }
    return null;
  }

  function seeCurrentPart() {
    if (!shownPart) return;
    change(current => seePart(current, shownPart.id));
  }

  // Acting on the part a screen's orientation names dismisses it, as a tour stop does. In a place, so does acting on
  // anything there: the student has moved on, and Kite's next instruction must not wait behind the introduction.
  function watchPart(part) {
    partTarget?.abort();
    partTarget = null;
    const target = findTarget(room, part.target);
    const place = room.querySelector('[data-step-body] .place-view');
    const watched = [...(target && !part.overview ? [target] : []), ...(place ? [place] : [])];
    if (!watched.length) return;
    const watch = new AbortController();
    partTarget = watch;
    // From the next task on: the press that brought this part on screen is still being dispatched, and must not
    // dismiss it.
    setTimeout(() => {
      if (watch.signal.aborted) return;
      for (const element of watched) {
        for (const kind of ['click', 'change']) element.addEventListener(kind, () => seeCurrentPart(), { signal: watch.signal, once: true });
      }
    });
  }

  function renderPart(part) {
    for (const node of [...replays.keys()].filter(node => orientText.contains(node))) replays.delete(node);
    const said = (tag, text) => {
      const node = element(tag);
      return { node, text };
    };
    if (part.overview) {
      const list = element('ol', '', 'kite-guide-overview');
      const lead = said('p', guide.overview.lead);
      const steps = content.steps.map(step => said('span', guide.overview.steps[step.id]));
      for (const { node } of steps) {
        const item = element('li');
        item.append(node); // spoken() places the replay control immediately after the text.
        list.append(item);
      }
      orientText.replaceChildren(lead.node, list);
      for (const item of [lead, ...steps]) spoken(item.node, item.text);
      voice.say([lead, ...steps].map(item => item.text));
    } else {
      const line = said('p', part.text);
      orientText.replaceChildren(line.node);
      spoken(line.node, line.text);
      voice.say(part.text);
    }
    orientSkip.hidden = Boolean(part.overview);
  }

  // ---------------------------------------------------------------- Skips, Show me, Why?
  function skipCurrent({ kind }) {
    const skipId = kind === 'part' ? shownPart?.id : kind === 'see' ? shownStop?.id : openConceptId;
    if (!skipId) return;
    let offered = false;
    change(current => {
      const result = skip(current, { kind, id: kind === 'see' ? 'see:' + skipId : skipId });
      offered = result.offer;
      // "I know this" to what you are seeing hides that layer for this stop.
      return kind === 'see' ? { ...result.record, seen: [...new Set([...result.record.seen, 'see:' + skipId])] } : result.record;
    });
    if (kind === 'background') closeConcept();
    if (offered) offer.hidden = false;
  }

  function doShowMe() {
    const stop = shownStop;
    if (!stop?.showMe) return;
    const action = stop.showMe;
    const target = findTarget(room, action.press);
    change(current => countUse(current, 'showMe', stop.id));
    if (action.setPlan) setSpareToPlan();
    else if (stop.target === 'rail-cuts') [...(target?.querySelectorAll('button') ?? [])].find(control => control.getAttribute('aria-pressed') !== 'true')?.click();
    else target?.click();
    spoken(shownMe, action.say);
    syncReplays();
    if (setting() === 'full') voice.say(action.say, { asked: true });
  }

  // Show me for the spare's rail does what the student's own plan says: the simple controls, set to the plan's rail.
  function setSpareToPlan() {
    const plan = state().products.design.plans?.at(-1);
    if (!plan) return;
    const toggle = [...room.querySelectorAll('button')].find(control => control.textContent.trim() === 'Use simple controls');
    if (toggle && toggle.getAttribute('aria-pressed') !== 'true') toggle.click();
    const group = findTarget(room, 'spare-rail');
    [...(group?.querySelectorAll('input[type=radio]') ?? [])].find(input => input.value === plan.rail)?.click();
  }

  function toggleWhy() {
    const open = whyButton.getAttribute('aria-expanded') !== 'true';
    whyButton.setAttribute('aria-expanded', String(open));
    whyText.hidden = !open;
    syncReplays();
    if (open && setting() === 'full') voice.say(shownStop.why, { asked: true });
    if (!open) voice.stop();
    if (open) change(current => countUse(current, 'why', shownStop.id));
  }

  // ---------------------------------------------------------------- Background
  let returnFrom = null;
  function openConcept(conceptId, from) {
    const concept = guide.concepts[conceptId];
    if (!concept) return;
    openConceptId = conceptId;
    returnFrom = from;
    change(current => openBackground(current, conceptId));
    backgroundTitle.textContent = 'Background: ' + concept.name;
    const links = element('p', '', 'kite-guide-links');
    const book = element('a', concept.book.label);
    book.href = new URL('../..' + concept.book.href, import.meta.url).href;
    book.target = '_blank';
    book.rel = 'noopener';
    links.append(book);
    if (concept.card) links.append(' · ', handbook.termButton(concept.card, 'Handbook card'));
    const text = element('p');
    backgroundBody.replaceChildren(text, links, checkQuestion(conceptId, concept.check));
    spoken(text, concept.text);
    showPicture(concept.picture);
    background.hidden = false;
    syncReplays();
    // Opened by the student; while its picture plays he waits for it to end.
    afterPicture = [concept.text, concept.check.prompt];
    if (!room.classList.contains(PLAYING)) sayAfterPicture();
    backgroundTitle.focus();
  }

  let afterPicture = null;
  function sayAfterPicture() {
    const texts = afterPicture;
    afterPicture = null;
    if (texts && setting() === 'full') voice.say(texts, { asked: true });
  }

  // Closing what the student opened gives focus back to where they opened it; a step change only hides it.
  function closeConcept({ focusBack = true } = {}) {
    const wasOpen = !background.hidden;
    afterPicture = null;
    if (wasOpen) voice.stop();
    background.hidden = true;
    openConceptId = null;
    pictures.unmount();
    if (!wasOpen || !focusBack) return;
    if (returnFrom?.isConnected && !returnFrom.hidden) returnFrom.focus();
    else title.focus();
  }

  // The one-line question a background ends with, answered by a choice.
  function checkQuestion(conceptId, check) {
    const set = element('fieldset', '', 'kite-guide-check');
    set.append(element('legend', check.prompt));
    const feedback = element('p', '', 'kite-guide-check-feedback');
    feedback.setAttribute('role', 'status');
    check.choices.forEach((option, index) => {
      const label = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = id + '-check-' + conceptId;
      input.value = String(index);
      input.addEventListener('change', () => {
        feedback.textContent = option.feedback;
        if (setting() === 'full') voice.say(option.feedback, { asked: true });
      });
      label.append(input, element('span', option.label));
      set.append(label);
    });
    const legend = set.querySelector('legend');
    if (voice.voiced(check.prompt)) legend.after(replayOf(check.prompt));
    set.append(feedback);
    return set;
  }

  // A "Hear again" button for a line whose node is not reused.
  const replayOf = said => button('Hear again', () => voice.replay(said), 'kite-guide-replay');

  // ---------------------------------------------------------------- Pictures
  function showPicture(spec) {
    pictures.unmount();
    picture.hidden = true;
    if (!spec || !pictureFactories.has(spec.id)) return;
    const description = spec.description ?? pictureDetails.get(spec.id)?.description;
    if (description) picture.setAttribute('aria-label', description);
    else picture.removeAttribute('aria-label');
    picture.hidden = false;
    pictures.mount(spec.id);
  }

  const pictures = {
    /** Draws registered picture `id` into the region; false when no picture of that id is registered. */
    mount(pictureId) {
      pictures.unmount();
      const factory = pictureFactories.get(pictureId);
      if (!factory) return false;
      const still = reduced();
      // A picture that plays offers Pause and Play; it says when it has reached its end.
      const playPause = button('Pause picture', () => {
        if (playPause.textContent === 'Pause picture') pictureHandle.pause();
        else pictureHandle.play();
        playing(playPause.textContent !== 'Pause picture');
      });
      const playing = (now) => {
        playPause.textContent = now ? 'Pause picture' : 'Play picture';
        room.classList.toggle(PLAYING, now);
        // Kite never talks over a picture: he stops as it starts, and says what waited once it ends.
        if (now) voice.stop();
        else sayAfterPicture();
      };
      pictureHandle = factory(pictureStage, { reduced: still, onDone: () => playing(false) });
      const steps = pictureHandle?.steps ?? [];
      let index = 0;
      const replay = button('Replay picture', () => {
        index = 0;
        if (pictureHandle.replay) pictureHandle.replay(); else pictureHandle.pose(0);
        playing(!still);
      });
      const back = button('Previous moment', () => { index = Math.max(0, index - 1); pictureHandle.pose(steps[index] ?? 0); playing(false); });
      const next = button('Next moment', () => { index = Math.min(steps.length - 1, index + 1); pictureHandle.pose(steps[index] ?? 0); playing(false); });
      back.hidden = next.hidden = steps.length < 2;
      playPause.hidden = still || !(pictureHandle?.pause && pictureHandle?.play);
      pictureControls.replaceChildren(playPause, replay, back, next);
      // A picture plays from the moment it is mounted, unless motion is reduced.
      room.classList.toggle(PLAYING, !still && !playPause.hidden);
      if (room.classList.contains(PLAYING)) voice.stop();
      return true;
    },
    /** Shows the mounted picture at `seconds`. */
    pose(seconds) {
      pictureHandle?.pose(seconds);
    },
    unmount() {
      room.classList.remove(PLAYING);
      pictureHandle?.dispose?.();
      pictureHandle = null;
      pictureStage.replaceChildren();
      pictureControls.replaceChildren();
    },
  };

  // ---------------------------------------------------------------- Follow-ups
  let followFrom = null;
  function toggleFollowUps() {
    const open = followToggle.getAttribute('aria-expanded') !== 'true';
    followToggle.setAttribute('aria-expanded', String(open));
    follow.hidden = !open;
    if (open) renderFollowList(currentFollowUps());
    else answer.replaceChildren();
  }

  // The stop the student is at: the open one (also while a screen's orientation shows), else the one just done.
  const here = () => {
    if (!stepId) return guide.stops[0];
    const at = position(guide, stepId, state().products, state().view, events);
    return at.current ?? at.last ?? guide.stops[0];
  };
  const currentFollowUps = () => here().followUps ?? [];

  function renderFollowList(ids) {
    followList.replaceChildren(...ids.map(followId => {
      const item = element('li');
      item.append(button(guide.followUps[followId].question, event => showAnswer(followId, event.currentTarget)));
      return item;
    }));
  }

  function answerText(followId) {
    const item = guide.followUps[followId];
    if (!item.card) return [item.answer];
    handbook.introduce([item.card]);
    const card = cards.find(entry => entry.id === item.card);
    return card ? [card.definition, card.example] : [item.answer ?? ''];
  }

  function showAnswer(followId, from) {
    const item = guide.followUps[followId];
    followFrom = from;
    change(current => countUse(current, 'followUp', followId));
    const texts = answerText(followId).filter(Boolean);
    const parts = [heading(4, item.question), ...texts.flatMap(text => [element('p', text), ...(voice.voiced(text) ? [replayOf(text)] : [])])];
    if (setting() === 'full') voice.say(texts, { asked: true });
    if (item.card) parts.push(element('p', '', 'kite-guide-links'));
    if (item.card) parts.at(-1).append(handbook.termButton(item.card, 'Handbook card'));
    if (item.next) parts.push(button(guide.followUps[item.next].question, event => showAnswer(item.next, event.currentTarget)));
    parts.push(button('Back to where we were', () => backFromAnswer()));
    answer.replaceChildren(...parts);
    answer.focus();
  }

  function backFromAnswer() {
    voice.stop();
    answer.replaceChildren();
    if (followFrom?.isConnected) followFrom.focus();
    else followToggle.focus();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = askInput.value.trim();
    if (!question) return;
    const stop = here();
    const result = answerTyped(guide, question, reachableFollowUps(guide, stop.id), topicOf?.(question) ?? null);
    if (result.followUp) return showAnswer(result.followUp, askInput);
    followFrom = askInput;
    const where = result.topic
      ? 'The handbook and the ship’s library cover it under “' + result.topic.title + '”, and so does the SE Book.'
      : 'Try the handbook, or the SE Book section a background links to.';
    answer.replaceChildren(element('p', 'I have no answer of my own to that one here. ' + where), button('Back to where we were', () => backFromAnswer()));
    answer.focus();
  }, { signal: lifetime.signal });

  // ---------------------------------------------------------------- Showing the guide
  function update() {
    const mode = setting();
    panel.hidden = mode === 'off' || !stepId;
    if (panel.hidden) {
      voice.stop();
      pointed?.classList.remove(POINTED);
      pointed = null;
      return;
    }
    const { products, view } = state();
    // What this step is for, in its own words: each is a whole sentence.
    forStep.textContent = guide.steps[stepId].for;
    whereText.replaceChildren(...problemNow(guide, products, view).map(text => element('p', text)));
    const unlocked = unlockedConcepts(guide, products, view, events);
    whereConcepts.replaceChildren(...(unlocked.length ? [element('p', 'Backgrounds so far:'),
      ...unlocked.map(conceptId => button(guide.concepts[conceptId].name, event => openConcept(conceptId, event.currentTarget)))] : []));

    const part = pendingOrientation();
    orient.hidden = !part;
    stopArea.hidden = Boolean(part);
    if (part) {
      if (part.id !== shownPart?.id) {
        shownPart = part;
        renderPart(part);
        watchPart(part);
        point(part.overview ? null : part.target, part.studio?.target, { scroll: true });
        announce(part.overview ? guide.overview.lead : part.text);
      }
      backgroundOffer.hidden = true;
      return;
    }
    shownPart = null;
    partTarget?.abort();

    const at = position(guide, stepId, products, view, events);
    const stop = at.current;
    const changed = stop?.id !== shownStop?.id || (!stop && !shownStop && !at.finished);
    shownStop = stop;
    const seeSkipped = stop && record().seen.includes('see:' + stop.id);
    seeLayer.hidden = !stop || mode !== 'full' || seeSkipped;
    spoken(seeText, stop?.see ?? '');
    spoken(showedText, at.last?.showed ? 'It showed: ' + at.last.showed : '', at.last?.showed);
    showedText.hidden = !at.last?.showed;
    const index = content.steps.findIndex(step => step.id === stepId);
    const following = content.steps[index + 1];
    // The way on is Continue, or in a place its leave button.
    const leave = placeOf(content, stepId)?.leave.label;
    const goOn = leave ? 'Choose “' + leave + '”.' : 'Choose Continue to go on to ' + following?.label + '.';
    spoken(todoText, stop ? stop.todo : following ? goOn : content.finished.text);
    spoken(yoursText, stop?.yours ?? '');
    yoursText.hidden = !stop?.yours;
    const retrying = stop?.retry?.when(products, view);
    const retryAppears = retrying && retryText.hidden;
    spoken(retryText, retrying ? stop.retry.text : '');
    retryText.hidden = !retrying;
    showMe.hidden = !stop?.showMe || (record().counts.showMe?.[stop.id] ?? 0) > 0;
    whyButton.hidden = !stop;
    spoken(whyText, stop?.why ?? '');
    if (changed) {
      whyText.hidden = true;
      whyButton.setAttribute('aria-expanded', 'false');
      shownMe.textContent = '';
      if (!follow.hidden) renderFollowList(currentFollowUps());
    }
    // The concept of the stop just done: offered once, at full; only named again when the student knew it.
    const concept = at.last?.concept;
    offeredConcept = concept && offersBackground(record(), mode, at.last) ? concept : null;
    backgroundOffer.hidden = !offeredConcept;
    if (offeredConcept) backgroundOffer.textContent = 'Background: ' + guide.concepts[offeredConcept].name;
    const again = concept && record().skipped.includes(concept);
    conceptAgain.textContent = again ? 'That was ' + guide.concepts[concept].name + ', which you know.' : '';
    conceptAgain.hidden = !again;

    point(stop?.target ?? 'continue', stop?.studio?.target, { scroll: changed });
    if (changed) announce(todoText.textContent);
    syncReplays();
    // A new stop says what it showed, what you are seeing and what to do; only what to do with instructions only.
    if (changed) {
      const full = mode === 'full';
      voice.say([
        ...(full && !showedText.hidden ? [at.last.showed] : []),
        ...(full && !seeLayer.hidden ? [stop.see] : []),
        todoText.textContent,
        ...(full && !yoursText.hidden ? [stop.yours] : []),
        ...(retrying ? [stop.retry.text] : []),
      ]);
    } else if (retryAppears) {
      voice.say(stop.retry.text);
    }
  }

  // "Where are we?", the panel's own or the place's: its sentences, when the student opens it.
  room.addEventListener('toggle', event => {
    const details = event.target;
    if (!details.matches?.('details.kite-guide-where, details.place-where') || !details.open || setting() !== 'full') return;
    voice.say([...details.querySelectorAll('p')].map(node => node.textContent), { asked: true });
  }, { capture: true, signal: lifetime.signal });

  function stepShown(next) {
    const previous = stepId;
    stepId = next;
    shownStop = null;
    // What the step left gave us; what the next one is for is the line under it, so it is said once.
    const words = previous && previous !== next ? stepChange(guide, previous, next).slice(0, 1) : [];
    transition.textContent = words.join(' ');
    transition.hidden = !words.length;
    closeConcept({ focusBack: false });
    update();
  }

  /** A Studio event (studio-console.mjs): a selection in the diagram, a view opened. */
  function studioEvent(event) {
    events.add(event.kind + (event.view ? ':' + event.view : ''));
    if (shownPart?.advanceOn === event.kind) seeCurrentPart();
    else update();
  }

  // Keeps the step's scroll area clear of the panel where the panel sits over it (narrow screens), so nothing it
  // points at, and no focused control, is hidden under it.
  const resize = new ResizeObserver(() => body.style.setProperty('--kite-guide-height', panel.offsetHeight + 'px'));
  resize.observe(panel);

  return {
    update, stepShown, studioEvent, pictures, element: panel,
    dispose() {
      voice.dispose();
      lifetime.abort();
      partTarget?.abort();
      resize.disconnect();
      pictures.unmount();
      pointed?.classList.remove(POINTED);
      body.style.removeProperty('--kite-guide-height');
      panel.remove();
    },
  };
}

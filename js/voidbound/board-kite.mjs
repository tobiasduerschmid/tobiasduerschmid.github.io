/**
 * Kite's column on the board (design section 25): everything his panel beside the places does (guide-view.mjs), for a
 * board's stops (board-model.mjs). One stop at a time: his words, what to do, and the act that moves on (Next, a run,
 * pointing at parts), with "I know this", "Why?", the background he offers once a stop is done (with its picture),
 * "Ask a follow-up" with the student's own question, "Where are we?" and his voice with its speed. The column never
 * covers the Studio: it is a column of its own, and he points inside the Studio through the board (`point`).
 *
 * The three settings are the guide's (guide.mjs, set from the game menu, from "How much I say" under his words, and
 * back to full by "Explain again" in his header while he explains less): at full he explains, says and points; with
 * "Just tell me what to do next" a stop that only explains is passed by itself and he says only what to do; off, the
 * column keeps the next act and nothing else.
 *
 * mountBoardKite(column, { signal, content, state(), complete(keys), record(), change(mutate), handbook, renderAct(container,
 *   stop, beat, finish), point(target | null), topicOf }) → { update(), speak(texts, { after }), setMood(state), dispose() }
 * `complete(keys)` marks stops done in the board state; `renderAct` draws the act of a stop that is not a plain Next and
 * calls `finish()` once it is done; `onStop(stop)` hears each stop as it opens, after its act is drawn.
 *
 * "Back" re-reads the stops already seen in this phase and "Next" returns (`step(-1 | 1)`, board-navigation.mjs). A stop
 * seen before is shown, not said again: "Hear again" says it. `quiet` says so for the first stop drawn too (a phase the
 * student has been in). `note()` is a status note of the exercise's own over his words, or null.
 */
import { element, button } from './console.mjs';
import { answerTyped, countUse, offersBackground, openBackground, settingOf, skip } from './guide.mjs';
import { followUpsAt, located, sayOf, spokenOf, stopKey } from './board-model.mjs';
import { canStepBack, shownPosition } from './board-navigation.mjs';
import { registeredPicture } from './guide-view.mjs';
import { createKiteVoice } from './kite-voice.mjs';
import { kiteSpeedControl, kiteSpeedOf, withKiteSpeed } from './kite-speed.mjs';
import { createReplyVoice } from './board-kite-reply.mjs';
import { crewSpeaking } from './board-crew-voice.mjs';
import { voiceSpeaking } from './sound.mjs';
import { cards } from './handbook-cards.mjs';
import { mountKiteEmblem } from './kite-emblem.mjs';
import { bringIntoView } from './board-in-view.mjs';

const PLAYING = 'kite-picture-playing';
/** Kite's words for a typed question no follow-up answers: two plain sentences, each recorded once. */
export const NO_ANSWER = 'I can’t answer that one from here.';
export const NO_ANSWER_WHERE = 'Try the handbook, on the bar at the top.';
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountBoardKite(column, { content, state, complete, record, change, handbook, renderAct, point, topicOf, cover, onStop = () => {},
  step = () => {}, note = () => null, quiet = false, signal }) {
  const board = content.board;
  const { concepts, followUps, problem } = board.kite;
  const room = column.closest('dialog') ?? document.body;
  const setting = () => settingOf(record(), content);
  const facts = () => ({ ...state().runs, picked: state().expectation === 'skipped' ? null : state().picked });

  // ---------------------------------------------------------------- The column's parts
  const header = element('div', '', 'board-kite-header');
  const title = element('h2', 'Kite · Your guide', 'board-kite-title');
  title.id = 'board-kite-title';
  title.tabIndex = -1;
  column.setAttribute('aria-labelledby', title.id);
  const voiceOn = () => record().voice !== false;
  const voice = createKiteVoice({ signal, on: voiceOn, quiet: () => room.classList.contains(PLAYING) || voiceSpeaking() || crewSpeaking() });
  const voiceSwitch = button('Kite’s voice', () => {
    const on = !voiceOn();
    if (!on) voice.stop();
    change(current => ({ ...current, voice: on }));
    voiceSwitch.setAttribute('aria-pressed', String(on));
  }, 'board-kite-voice');
  voiceSwitch.setAttribute('aria-pressed', String(voiceOn()));
  // How fast he speaks, kept with his voice switch; a change reaches the line he is saying.
  voice.setSpeed(kiteSpeedOf(record()));
  const speedControl = kiteSpeedControl(document, {
    id: 'board-kite-speed', value: kiteSpeedOf(record()), className: 'board-kite-speed',
    onChange: speed => {
      voice.setSpeed(speed);
      change(current => withKiteSpeed(current, speed));
    },
  });
  // While he explains less, one press in his header brings his explanations back.
  const setGuide = value => change(current => ({ ...current, setting: { ...current.setting, [content.id]: value } }));
  const explainAgain = button('Explain again', () => setGuide('full'), 'board-kite-explain');
  explainAgain.hidden = true;
  header.append(title, explainAgain, voiceSwitch, speedControl);
  // The guide's setting, on the board as in the game menu.
  const guideBox = element('label', '', 'board-kite-guide-setting');
  const guideSelect = element('select');
  guideSelect.id = 'board-kite-guide-setting';
  for (const [value, words] of [['full', 'Explain and guide'], ['instructions', 'Just tell me what to do next'], ['off', 'Off']]) {
    const option = element('option', words);
    option.value = value;
    guideSelect.append(option);
  }
  guideSelect.addEventListener('change', () => setGuide(guideSelect.value));
  guideBox.append(element('span', 'How much I say', 'board-kite-guide-label'), guideSelect);

  const stopArea = element('div', '', 'board-kite-stop');
  const sayText = element('p', '', 'board-kite-say');
  sayText.tabIndex = -1;
  // What he last said, a stop's words or an act's reply: "Hear again" plays it again.
  let lastSaid = [];
  const hear = button('Hear again', () => voice.replay(lastSaid), 'board-kite-replay');
  const sayNow = texts => {
    lastSaid = texts;
    hear.hidden = !texts.length;
    voice.say(texts);
    markSaying();
  };
  // Still on his lines, or with a reply handed over and not yet said (between two clips too): whatever waits for him to
  // finish can see it at once, not at the next look of the watch below.
  const markSaying = () => column.toggleAttribute('data-saying', Boolean(voice.saying?.() || replies?.waiting()));
  // The replies the acts hand over (board-kite-reply.mjs), through the same voice.
  const replies = createReplyVoice({ signal, setting, voice: {
    stop: voice.stop, voiced: voice.voiced, say: sayNow, speaking: () => voice.speaking() || voice.saying(),
    interrupted: voice.interrupted, presses: voice.presses, begin: voice.begin,
  } });
  const todoText = element('p', '', 'board-kite-todo');
  const actArea = element('div', '', 'board-kite-act');
  const next = button('Next', () => goOn(), 'action board-kite-next');
  const knowThis = button('I know this', () => skipExplanation(), 'board-kite-know');
  const whyButton = button('Why?', () => toggleWhy(), 'board-kite-why-toggle');
  whyButton.setAttribute('aria-expanded', 'false');
  const whyText = element('p', '', 'board-kite-why');
  whyText.id = 'board-kite-why';
  whyText.hidden = true;
  whyButton.setAttribute('aria-controls', whyText.id);
  const actions = element('div', '', 'board-kite-actions');
  actions.append(next, knowThis);
  // "Hear again" heads his panel in every phase, over his stop's words and over an act's replies alike.
  // "Back" stands beside it, so neither ever moves with the act under them.
  const back = button('Back', () => step(-1), 'board-kite-back');
  const reading = element('div', '', 'board-kite-reading');
  reading.append(back, hear);
  stopArea.append(reading, sayText, todoText, actArea, actions);
  const noteText = element('p', '', 'board-kite-note');
  noteText.setAttribute('role', 'status');

  const offer = element('div', '', 'board-kite-offer');
  offer.append(element('p', 'You know a lot of this already. Shall I keep to what to do next from here on? “Explain again” in my header brings the explanations back.'),
    button('Just tell me what to do next', () => {
      setGuide('instructions');
      offer.hidden = true;
    }), button('Keep explaining', () => { offer.hidden = true; }));
  offer.hidden = true;

  // The background of a stop just done, offered once and opened on request.
  const backgroundOffer = button('', () => openConcept(offered, backgroundOffer), 'board-kite-offer-background');
  backgroundOffer.hidden = true;
  const background = element('section', '', 'board-kite-background');
  background.setAttribute('aria-labelledby', 'board-kite-background-title');
  const backgroundTitle = element('h3', '', 'board-kite-background-title');
  backgroundTitle.id = 'board-kite-background-title';
  backgroundTitle.tabIndex = -1;
  // A background's picture opens on the stage, at stage size (board-view.mjs `cover`), never in this column.
  const picture = element('figure', '', 'kite-guide-picture board-stage-picture');
  const pictureStage = element('div', '', 'kite-guide-picture-stage');
  const pictureControls = element('div', '', 'kite-guide-picture-controls');
  picture.append(pictureStage, pictureControls);
  const backgroundBody = element('div');
  background.append(backgroundTitle, backgroundBody,
    button('I know this', () => { recordSkip('background', openConceptId); closeConcept(); }),
    button('Close background', () => closeConcept()));
  background.hidden = true;

  const followToggle = button('Ask a follow-up', () => toggleFollowUps(), 'board-kite-follow-toggle');
  followToggle.setAttribute('aria-expanded', 'false');
  const follow = element('div', '', 'board-kite-follow');
  follow.id = 'board-kite-follow';
  followToggle.setAttribute('aria-controls', follow.id);
  const followList = element('ul', '', 'board-kite-follow-list');
  const answer = element('div', '', 'board-kite-answer');
  answer.tabIndex = -1;
  const form = element('form', '', 'board-kite-ask');
  const askLabel = element('label', 'Your own question');
  const askInput = element('input');
  askInput.type = 'text';
  askInput.id = 'board-kite-ask';
  askInput.placeholder = 'A question about what is on screen now';
  askLabel.htmlFor = askInput.id;
  const askButton = element('button', 'Ask Kite');
  askButton.type = 'submit';
  form.append(askLabel, askInput, askButton);
  follow.append(followList, answer, form);
  follow.hidden = true;

  const whereButton = button('Where are we?', () => {
    const open = whereButton.getAttribute('aria-expanded') !== 'true';
    whereButton.setAttribute('aria-expanded', String(open));
    whereText.hidden = !open;
    // Said as "Why?" is, where its lines are recorded (play-through 4, item 11).
    if (open && setting() === 'full') voice.say([...whereText.children].map(line => line.textContent), { asked: true });
    show(whereText);
  }, 'board-kite-where-toggle');
  whereButton.setAttribute('aria-expanded', 'false');
  const whereText = element('div', '', 'board-kite-where');
  whereText.id = 'board-kite-where';
  whereText.hidden = true;
  whereButton.setAttribute('aria-controls', whereText.id);
  const where = whereButton;
  // The secondary actions, in one wrapping row under the stop; what they open goes under the row.
  const more = element('div', '', 'board-kite-more');

  const holding = element('p', '', 'board-kite-holding');
  holding.tabIndex = -1;
  holding.hidden = true;
  const announcer = element('p', '', 'sr-only');
  announcer.setAttribute('role', 'status');

  more.append(whyButton, backgroundOffer, followToggle, whereButton, guideBox);
  // His face: the emblem in his header, at the start of his name; his words in the panel under it.
  const emblemBox = element('div', '', 'board-kite-emblem');
  const emblem = mountKiteEmblem(emblemBox);
  header.prepend(emblemBox);
  // His voice mark follows his voice, over whatever face he has.
  const speakingWatch = setInterval(() => {
    const speaking = voice.speaking();
    if (speaking !== emblem.speaking()) emblem.setSpeaking(speaking);
    markSaying();
  }, 400);
  column.append(header, noteText, holding, stopArea, offer, more, whyText, whereText, background, follow, announcer);

  let shownKey = null;
  // The stops said since the board was mounted; one of them, or a stop re-read, is not said again by itself.
  const met = new Set();
  let offered = null;
  let openConceptId = null;
  let returnFrom = null;
  let pictureHandle = null;
  let actDispose = null;

  /** What the student opened, or his reply, comes into view in his column, with the control it leads to. */
  const show = (news, asked = null) => bringIntoView(column, { news, asked });

  // ---------------------------------------------------------------- Moving on
  function here() {
    const position = shownPosition(board, state());
    return { position, ...located(board, position) };
  }

  /** The stops of `beat` from `stop` on that only explain (a Next and no task), up to the next act. */
  function explanationsFrom(beat, stop) {
    const keys = [];
    for (const item of beat.stops.slice(beat.stops.indexOf(stop))) {
      if ((item.act?.kind ?? 'next') !== 'next' || item.todo) break;
      // A stop that starts a part of a walk ends the skip: "I know this" goes to the next part, not past the walk.
      if (keys.length && item.part) break;
      keys.push(stopKey(beat, item));
    }
    return keys;
  }

  function goOn() {
    const { position, beat, stop } = here();
    if (position.revisited) step(1);
    else if (stop) complete([stopKey(beat, stop)]);
  }

  function recordSkip(kind, id) {
    let offerNow = false;
    change(current => {
      const result = skip(current, { kind, id });
      offerNow = result.offer;
      return result.record;
    });
    if (offerNow) offer.hidden = false;
  }

  function skipExplanation() {
    const { beat, stop } = here();
    if (!stop) return;
    recordSkip('see', 'see:' + stopKey(beat, stop));
    complete(explanationsFrom(beat, stop));
  }

  function toggleWhy() {
    const open = whyButton.getAttribute('aria-expanded') !== 'true';
    whyButton.setAttribute('aria-expanded', String(open));
    whyText.hidden = !open;
    const { beat } = here();
    if (open && setting() === 'full') voice.say(beat.why, { asked: true });
    if (open) change(current => countUse(current, 'why', beat.id));
    show(whyText);
  }

  // ---------------------------------------------------------------- Backgrounds
  function openConcept(conceptId, from) {
    const concept = concepts[conceptId];
    if (!concept) return;
    openConceptId = conceptId;
    returnFrom = from;
    change(current => openBackground(current, conceptId));
    backgroundTitle.textContent = 'Background: ' + concept.name;
    const text = element('p', concept.text);
    const links = element('p', '', 'kite-guide-links');
    const book = element('a', concept.book.label);
    book.href = new URL('../..' + concept.book.href, import.meta.url).href;
    book.target = '_blank';
    book.rel = 'noopener';
    links.append(book);
    if (concept.card && handbook?.termButton) links.append(' · ', handbook.termButton(concept.card, 'Handbook card'));
    backgroundBody.replaceChildren(text, links, checkQuestion(conceptId, concept.check));
    showPicture(concept.picture, concept.name);
    background.hidden = false;
    if (setting() === 'full' && !room.classList.contains(PLAYING)) voice.say([concept.text, concept.check.prompt], { asked: true });
    backgroundTitle.focus({ preventScroll: true });
    update();
    show(background);
  }

  function closeConcept() {
    const wasOpen = !background.hidden;
    voice.stop();
    background.hidden = true;
    openConceptId = null;
    unmountPicture();
    cover?.hide({ focus: false });
    update();
    if (!wasOpen) return;
    if (returnFrom?.isConnected && !returnFrom.hidden) returnFrom.focus();
    else title.focus();
  }

  function checkQuestion(conceptId, check) {
    const set = element('fieldset', '', 'kite-guide-check');
    set.append(element('legend', check.prompt));
    const feedback = element('p', '', 'kite-guide-check-feedback');
    feedback.setAttribute('role', 'status');
    check.choices.forEach((option, index) => {
      const label = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = 'board-kite-check-' + conceptId;
      input.value = String(index);
      input.addEventListener('change', () => {
        feedback.textContent = option.feedback;
        // The answer pressed, his reply and the way out; the text above them has been read.
        show(set, background.lastElementChild);
        if (setting() === 'full') voice.say(option.feedback, { asked: true });
      });
      label.append(input, element('span', option.label));
      set.append(label);
    });
    set.append(feedback);
    return set;
  }

  function showPicture(spec, name) {
    unmountPicture();
    const registered = spec && registeredPicture(spec.id);
    if (!registered) return;
    cover?.show({ title: 'Background: ' + name, render: body => { body.append(picture); return () => unmountPicture(); } });
    const description = spec.description ?? registered.details.description;
    if (description) picture.setAttribute('aria-label', description);
    const still = reduced();
    const playPause = button('Pause picture', () => {
      if (playPause.textContent === 'Pause picture') pictureHandle.pause();
      else pictureHandle.play();
      playing(playPause.textContent !== 'Pause picture');
    });
    const playing = now => {
      playPause.textContent = now ? 'Pause picture' : 'Play picture';
      room.classList.toggle(PLAYING, now);
      if (now) voice.stop();
    };
    pictureHandle = registered.factory(pictureStage, { reduced: still, onDone: () => playing(false) });
    const replay = button('Replay picture', () => {
      if (pictureHandle.replay) pictureHandle.replay(); else pictureHandle.pose(0);
      playing(!still);
    });
    playPause.hidden = still || !(pictureHandle?.pause && pictureHandle?.play);
    pictureControls.replaceChildren(playPause, replay);
    room.classList.toggle(PLAYING, !still && !playPause.hidden);
  }

  function unmountPicture() {
    room.classList.remove(PLAYING);
    pictureHandle?.dispose?.();
    pictureHandle = null;
    pictureStage.replaceChildren();
    pictureControls.replaceChildren();
  }

  // ---------------------------------------------------------------- Follow-ups
  // Where the column was scrolled when the list of follow-ups opened: "Back to where we were" brings it back there, with
  // the goal, Kite's line and Next in view again (play-through 4, item 5).
  let followScroll = null;
  // A follow-up with `when` is offered only once the board's state holds it (a question that needs a later event).
  const followUpOffered = id => followUps[id].when?.(state()) ?? true;
  const followUpsHere = () => {
    const { beat, stop } = here();
    return beat ? followUpsAt(beat, stop).filter(followUpOffered) : [];
  };
  // A typed question may be answered by any follow-up met so far.
  const reachable = () => {
    const { position } = here();
    const end = position.beat ? board.beats.findIndex(beat => beat.id === position.beat) : board.beats.length - 1;
    return [...new Set(board.beats.slice(0, end + 1).flatMap(beat => followUpsAt(beat, beat.stops.at(-1))))].filter(followUpOffered);
  };

  function toggleFollowUps() {
    const open = followToggle.getAttribute('aria-expanded') !== 'true';
    followToggle.setAttribute('aria-expanded', String(open));
    follow.hidden = !open;
    followScroll = open ? column.scrollTop : null;
    if (open) renderFollowList();
    else answer.replaceChildren();
    show(follow);
  }

  function renderFollowList() {
    followList.replaceChildren(...followUpsHere().map(id => {
      const item = element('li');
      item.append(button(followUps[id].question, () => showAnswer(id)));
      return item;
    }));
  }

  function showAnswer(id) {
    const item = followUps[id];
    change(current => countUse(current, 'followUp', id));
    const card = item.card && cards.find(entry => entry.id === item.card);
    if (card) handbook?.introduce?.([item.card]);
    // An answer may be one line or several.
    const texts = card ? [card.definition, card.example] : [item.answer].flat();
    if (setting() === 'full') voice.say(texts, { asked: true });
    answer.replaceChildren(element('h3', item.question), ...texts.map(text => element('p', text)),
      button('Back to where we were', () => backFromAnswer()));
    // A follow-up may carry a concept picture, shown on the stage once the board's state allows it (`picture.when`):
    // a picture that shows what the student is about to find out waits until they have.
    if (item.picture && (item.picture.when?.(state()) ?? true)) showPicture(item.picture, item.picture.name ?? item.question);
    answer.focus({ preventScroll: true });
    show(answer);
  }

  function backFromAnswer() {
    voice.stop();
    answer.replaceChildren();
    if (pictureHandle && !openConceptId) {
      unmountPicture();
      cover?.hide({ focus: false });
    }
    // Back to where the student was: the list closed, the column scrolled as it was before it opened, and focus on
    // "Ask a follow-up", which is in view there.
    followToggle.setAttribute('aria-expanded', 'false');
    follow.hidden = true;
    if (followScroll !== null) column.scrollTo({ top: followScroll });
    followScroll = null;
    followToggle.focus({ preventScroll: true });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = askInput.value.trim();
    if (!question) return;
    const result = answerTyped({ followUps }, question, reachable(), topicOf?.(question) ?? null);
    if (result.followUp) return showAnswer(result.followUp);
    // A plain sentence, said as any answer is; the list of follow-ups gives way to it, and the column goes back to
    // where it stood before the list opened, so his header and goal stay in view (exercise 2's play-through 5, item 10).
    const texts = [NO_ANSWER, result.topic ? 'The handbook and the ship’s library cover it under “' + result.topic.title + '”.' : NO_ANSWER_WHERE];
    if (setting() === 'full') voice.say(texts, { asked: true });
    followList.replaceChildren();
    answer.replaceChildren(...texts.map(text => element('p', text)), button('Back to where we were', () => backFromAnswer()));
    if (followScroll !== null) column.scrollTo({ top: followScroll });
    answer.focus({ preventScroll: true });
    show(answer);
  });

  // ---------------------------------------------------------------- Drawing the open stop
  function renderAt(beat, stop, mode, revisited) {
    const said = sayOf(stop, facts());
    sayText.textContent = said;
    // Whoever goes back asks to read it, whatever the guide's setting.
    const reads = mode === 'full' || revisited;
    sayText.hidden = !reads;
    lastSaid = reads ? spokenOf(stop, facts(), voice.voiced) : [];
    hear.hidden = !lastSaid.length;
    todoText.textContent = stop.todo ?? '';
    todoText.hidden = !stop.todo;
    const kind = stop.act?.kind ?? 'next';
    actDispose?.();
    actDispose = null;
    actArea.replaceChildren();
    stopArea.classList.remove('is-acting');
    next.hidden = kind !== 'next' && !revisited;
    knowThis.hidden = revisited || kind !== 'next' || mode !== 'full' || Boolean(stop.todo);
    // A walk's stop (Next and "I know this"): its keys keep their place from one stop to the next (css/voidbound-board.css).
    stopArea.toggleAttribute('data-walking', !knowThis.hidden);
    if (kind !== 'next') {
      const key = stopKey(beat, stop);
      // An act done before, done again: what it does shows, and "Next" moves on.
      actDispose = renderAct(actArea, stop, beat, revisited ? () => {} : () => complete([key]), { revisited }) ?? null;
    }
    whyText.textContent = beat.why ?? '';
    whyButton.hidden = mode === 'off' || !beat.why;
    whyText.hidden = true;
    whyButton.setAttribute('aria-expanded', 'false');
    if (!follow.hidden) renderFollowList();
    answer.replaceChildren();
  }

  function update() {
    const mode = setting();
    const { position, beat, stop } = here();
    column.dataset.setting = mode;
    title.textContent = mode === 'off' ? 'Next step' : 'Kite · Your guide';
    explainAgain.hidden = mode === 'full';
    guideSelect.value = mode;
    voiceSwitch.hidden = mode === 'off';
    speedControl.hidden = mode === 'off';
    noteText.textContent = note() ?? '';
    noteText.hidden = !noteText.textContent;
    back.hidden = !stop || !canStepBack(board, state());
    // With fewer explanations, a stop that only explains passes by itself, unless the student went back to it.
    if (stop && !position.revisited && mode !== 'full' && (stop.act?.kind ?? 'next') === 'next' && !stop.todo) {
      queueMicrotask(() => complete([stopKey(beat, stop)]));
      return;
    }
    whereText.replaceChildren(...problem.map(slot => [...slot.variants].reverse().find(item => !item.when || item.when(state()))?.text)
      .filter(Boolean).map(text => element('p', text)));
    where.hidden = mode === 'off';
    followToggle.hidden = mode === 'off' || !stop;
    if (followToggle.hidden) follow.hidden = true;
    // The background of the last stop done that has one, offered once, at full.
    const doneWithConcept = board.beats.flatMap(item => item.stops.filter(entry => entry.concept && state().done.includes(stopKey(item, entry)))
      .map(entry => entry.concept)).at(-1) ?? null;
    offered = mode === 'full' && doneWithConcept && offersBackground(record(), mode, { concept: doneWithConcept }) ? doneWithConcept : null;
    backgroundOffer.hidden = !offered || !background.hidden;
    if (offered) backgroundOffer.textContent = 'Background: ' + concepts[offered].name;

    const key = stop ? stopKey(beat, stop) + (position.revisited ? ' again' : '') : 'holding:' + position.phase;
    stopArea.hidden = !stop;
    holding.hidden = Boolean(stop);
    if (key === shownKey) return;
    // A reply an act of the old stop was still waiting to say is dropped.
    replies.drop();
    // Focus in the column (or lost to the page while a run played) follows the student to the new stop, unless it is
    // on a control the new stop still shows.
    const active = document.activeElement;
    const focusWasIn = column.contains(active) || active === document.body || !active;
    shownKey = key;
    if (!stop) {
      holding.textContent = position.holding;
      point(null);
      // After the last phase the closing scene opens at once and has the sound: words begun here would be cut off.
      if (!quiet && position.phase !== board.phases.at(-1).id) voice.say(position.holding);
      announcer.textContent = position.holding;
      if (focusWasIn) holding.focus();
      return;
    }
    renderAt(beat, stop, mode, position.revisited);
    point(mode === 'off' ? null : stop.point ?? null);
    onStop(stop);
    const said = sayOf(stop, facts());
    // His words whole if recorded, else sentence by sentence if each is (board-model.mjs spokenOf).
    const spoken = spokenOf(stop, facts(), voice.voiced);
    const seenBefore = position.revisited || met.has(stopKey(beat, stop)) || (quiet && !met.size);
    met.add(stopKey(beat, stop));
    // An act that speaks for its stop (Design) has said its own words by now, once.
    if (stopArea.classList.contains('is-acting')) { /* said by the act */ }
    // A stop seen before is not said again; what he is saying goes on unless the student pressed (a redraw cuts nothing).
    else if (seenBefore) { if (voice.interrupted()) voice.stop(); }
    else if (mode === 'full') voice.say([...spoken, stop.todo].filter(Boolean));
    else if (mode === 'instructions') voice.say(stop.todo ? [stop.todo] : spoken);
    markSaying();
    announcer.textContent = mode === 'full' || position.revisited ? [said, stop.todo].filter(Boolean).join(' ') : (stop.todo ?? said);
    // Focus on a control this stop removed or hid goes to the stop's words, never into the Studio.
    const kept = active && active !== document.body && active.isConnected && !active.closest('[hidden]') && !active.disabled;
    if (focusWasIn && !kept) (sayText.hidden ? title : sayText).focus({ preventScroll: true });
    show(sayText.hidden ? stopArea : sayText, actArea.querySelector('.action') ?? next);
  }

  return {
    update,
    /** An act's reply, his lines as they appear on screen, said once `after` settles: board-kite-reply.mjs. */
    speak: (texts, options) => { const said = replies.speak(texts, options); markSaying(); return said; },
    /** Settles once he has said what he was given. */
    silent: () => voice.silent(),
    /** His face: 'working' while a run is measured, then 'pleased' or 'concerned' until a few seconds after he stops speaking. */
    setMood(state) {
      emblem.setState(state);
    },
    dispose() {
      clearInterval(speakingWatch);
      emblem.dispose();
      voice.dispose();
      actDispose?.();
      unmountPicture();
      column.replaceChildren();
    },
  };
}

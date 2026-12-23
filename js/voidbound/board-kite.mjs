/**
 * Kite's column on the board (design section 25): everything his panel beside the places does (guide-view.mjs), for a
 * board's stops (board-model.mjs). One stop at a time: his words, what to do, and the act that moves on (Next, a run,
 * pointing at parts), with "I know this", "Why?", the background he offers once a stop is done (with its picture),
 * "Ask a follow-up" with the student's own question, "Where are we?" and his voice. The column never covers the Studio:
 * it is a column of its own, and he points inside the Studio through the board (`point`).
 *
 * The three settings are the guide's (guide.mjs, set from the game menu): at full he explains, says and points; with
 * "Just tell me what to do next" a stop that only explains is passed by itself and he says only what to do; off, the
 * column keeps the next act and nothing else.
 *
 * mountBoardKite(column, { content, state(), complete(keys), record(), change(mutate), handbook, renderAct(container,
 *   stop, beat, finish), point(target | null), topicOf }) → { update(), speak(texts, { after }), setMood(state), dispose() }
 * `complete(keys)` marks stops done in the board state; `renderAct` draws the act of a stop that is not a plain Next and
 * calls `finish()` once it is done; `onStop(stop)` hears each stop as it opens, after its act is drawn.
 */
import { element, button } from './console.mjs';
import { answerTyped, countUse, offersBackground, openBackground, settingOf, skip } from './guide.mjs';
import { boardPosition, followUpsAt, located, phaseStates, sayOf, spokenOf, stopKey } from './board-model.mjs';
import { registeredPicture } from './guide-view.mjs';
import { createKiteVoice } from './kite-voice.mjs';
import { createReplyVoice } from './board-kite-reply.mjs';
import { voiceSpeaking } from './sound.mjs';
import { cards } from './handbook-cards.mjs';
import { mountKiteEmblem } from './kite-emblem.mjs';

const PLAYING = 'kite-picture-playing';
const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountBoardKite(column, { content, state, complete, record, change, handbook, renderAct, point, topicOf, cover, onStop = () => {} }) {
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
  const voice = createKiteVoice({ on: voiceOn, quiet: () => room.classList.contains(PLAYING) || voiceSpeaking() });
  const voiceSwitch = button('Kite’s voice', () => {
    const on = !voiceOn();
    if (!on) voice.stop();
    change(current => ({ ...current, voice: on }));
    voiceSwitch.setAttribute('aria-pressed', String(on));
  }, 'board-kite-voice');
  voiceSwitch.setAttribute('aria-pressed', String(voiceOn()));
  header.append(title, voiceSwitch);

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
  };
  // The replies the acts hand over (board-kite-reply.mjs), through the same voice.
  const replies = createReplyVoice({ voice: { stop: () => voice.stop(), voiced: voice.voiced, say: sayNow }, setting });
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
  stopArea.append(sayText, hear, todoText, actArea, actions);

  const offer = element('div', '', 'board-kite-offer');
  offer.append(element('p', 'You know a lot of this already. Shall I keep to what to do next from here on?'),
    button('Just tell me what to do next', () => {
      change(current => ({ ...current, setting: { ...current.setting, [content.id]: 'instructions' } }));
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

  more.append(whyButton, backgroundOffer, followToggle, whereButton);
  // His face: the emblem in his header, at the start of his name; his words in the panel under it.
  const emblemBox = element('div', '', 'board-kite-emblem');
  const emblem = mountKiteEmblem(emblemBox);
  header.prepend(emblemBox);
  // His voice mark follows his voice, over whatever face he has.
  const speakingWatch = setInterval(() => {
    const speaking = voice.speaking();
    if (speaking !== emblem.speaking()) emblem.setSpeaking(speaking);
  }, 400);
  column.append(header, holding, stopArea, offer, more, whyText, whereText, background, follow, announcer);

  let shownKey = null;
  let offered = null;
  let openConceptId = null;
  let returnFrom = null;
  let pictureHandle = null;
  let actDispose = null;

  // ---------------------------------------------------------------- Moving on
  function here() {
    const position = boardPosition(board, state());
    return { position, ...located(board, position) };
  }

  /** The stops of `beat` from `stop` on that only explain (a Next and no task), up to the next act. */
  function explanationsFrom(beat, stop) {
    const keys = [];
    for (const item of beat.stops.slice(beat.stops.indexOf(stop))) {
      if ((item.act?.kind ?? 'next') !== 'next' || item.todo) break;
      keys.push(stopKey(beat, item));
    }
    return keys;
  }

  function goOn() {
    const { beat, stop } = here();
    if (stop) complete([stopKey(beat, stop)]);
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
    backgroundTitle.focus();
    update();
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
  let followFrom = null;
  const followUpsHere = () => {
    const { beat, stop } = here();
    return beat ? followUpsAt(beat, stop) : [];
  };
  // A typed question may be answered by any follow-up met so far.
  const reachable = () => {
    const { position } = here();
    const end = position.beat ? board.beats.findIndex(beat => beat.id === position.beat) : board.beats.length - 1;
    return [...new Set(board.beats.slice(0, end + 1).flatMap(beat => followUpsAt(beat, beat.stops.at(-1))))];
  };

  function toggleFollowUps() {
    const open = followToggle.getAttribute('aria-expanded') !== 'true';
    followToggle.setAttribute('aria-expanded', String(open));
    follow.hidden = !open;
    if (open) renderFollowList();
    else answer.replaceChildren();
  }

  function renderFollowList() {
    followList.replaceChildren(...followUpsHere().map(id => {
      const item = element('li');
      item.append(button(followUps[id].question, event => showAnswer(id, event.currentTarget)));
      return item;
    }));
  }

  function showAnswer(id, from) {
    const item = followUps[id];
    followFrom = from;
    change(current => countUse(current, 'followUp', id));
    const card = item.card && cards.find(entry => entry.id === item.card);
    if (card) handbook?.introduce?.([item.card]);
    const texts = card ? [card.definition, card.example] : [item.answer];
    if (setting() === 'full') voice.say(texts, { asked: true });
    answer.replaceChildren(element('h3', item.question), ...texts.map(text => element('p', text)),
      button('Back to where we were', () => backFromAnswer()));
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
    const result = answerTyped({ followUps }, question, reachable(), topicOf?.(question) ?? null);
    if (result.followUp) return showAnswer(result.followUp, askInput);
    followFrom = askInput;
    const elsewhere = result.topic
      ? 'The handbook and the ship’s library cover it under “' + result.topic.title + '”, and so does the SE Book.'
      : 'Try the handbook, or the SE Book section a background links to.';
    answer.replaceChildren(element('p', 'I have no answer of my own to that one here. ' + elsewhere), button('Back to where we were', () => backFromAnswer()));
    answer.focus();
  });

  // ---------------------------------------------------------------- Drawing the open stop
  function renderAt(beat, stop, mode) {
    const said = sayOf(stop, facts());
    sayText.textContent = said;
    sayText.hidden = mode !== 'full';
    lastSaid = mode === 'full' ? spokenOf(stop, facts(), voice.voiced) : [];
    hear.hidden = !lastSaid.length;
    todoText.textContent = stop.todo ?? '';
    todoText.hidden = !stop.todo;
    const kind = stop.act?.kind ?? 'next';
    actDispose?.();
    actDispose = null;
    actArea.replaceChildren();
    next.hidden = kind !== 'next';
    knowThis.hidden = kind !== 'next' || mode !== 'full' || Boolean(stop.todo);
    if (kind !== 'next') {
      const key = stopKey(beat, stop);
      actDispose = renderAct(actArea, stop, beat, () => complete([key])) ?? null;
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
    voiceSwitch.hidden = mode === 'off';
    // With fewer explanations, a stop that only explains passes by itself.
    if (stop && mode !== 'full' && (stop.act?.kind ?? 'next') === 'next' && !stop.todo) {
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

    const key = stop ? stopKey(beat, stop) : 'holding:' + position.phase;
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
      voice.say(position.holding);
      announcer.textContent = position.holding;
      if (focusWasIn) holding.focus();
      return;
    }
    renderAt(beat, stop, mode);
    point(mode === 'off' ? null : stop.point ?? null);
    onStop(stop);
    const said = sayOf(stop, facts());
    // His words whole if recorded, else sentence by sentence if each is (board-model.mjs spokenOf).
    const spoken = spokenOf(stop, facts(), voice.voiced);
    if (mode === 'full') voice.say([...spoken, stop.todo].filter(Boolean));
    else if (mode === 'instructions') voice.say(stop.todo ? [stop.todo] : spoken);
    announcer.textContent = mode === 'full' ? [said, stop.todo].filter(Boolean).join(' ') : (stop.todo ?? said);
    // Focus on a control this stop removed or hid goes to the stop's words, never into the Studio.
    const kept = active && active !== document.body && active.isConnected && !active.closest('[hidden]') && !active.disabled;
    if (focusWasIn && !kept) (mode === 'full' ? sayText : title).focus({ preventScroll: false });
  }

  return {
    update,
    /** An act's reply, his lines as they appear on screen, said once `after` settles: board-kite-reply.mjs. */
    speak: (texts, options) => replies.speak(texts, options),
    /** His face: 'working' while a run is measured, then 'pleased' or 'concerned' until a few seconds after he stops speaking. */
    setMood(state) {
      emblem.setState(state);
    },
    /** The phase strip's states, for the view. */
    phases: () => phaseStates(board, state()),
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

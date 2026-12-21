import { recordingRevision, channelPrompts, questions, questionClip, studentVoices } from './interviewer.mjs';
import { mountInterview } from '../stakeholder-interview/player.mjs';
import { openOverlay } from '../stakeholder-interview/overlays.mjs';
import { animateInterview } from './interview-motion.mjs';

// A turn added for an exercise is shown as text until it is recorded, so it
// has no clip for the crew member or for the student's question.
function crewRecordings(index, scenario) {
  const clips = {};
  const unrecorded = new Set(scenario.stakeholders.flatMap(person => person.turns)
    .filter(turn => turn.unrecorded).map(turn => turn.id));
  for (const [id] of questions(scenario)) {
    if (unrecorded.has(id)) continue;
    for (const [name, voice] of Object.entries(studentVoices)) {
      clips['student/' + voice + '/' + id] = questionClip(name, id) + '.mp3' + recordingRevision;
    }
  }
  for (const person of scenario.stakeholders) {
    clips[person.id + '/intro'] = 'intro-' + index + '-' + person.id + '.mp3' + recordingRevision;
    for (const turn of person.turns) {
      if (!turn.unrecorded) clips[person.id + '/' + turn.id] = turn.id + '.mp3' + recordingRevision;
    }
  }
  return clips;
}

// The next unasked question whose answer fills a missing goal, the current speaker's first.
function questionThatFills(session, missing) {
  const wanted = new Set(missing.flatMap(goal => goal.requires.flat()).filter(id => !session.pins.has(id) && !session.heard.has(id)));
  const people = [...session.scenario.stakeholders].sort((a, b) => (b.id === session.speaker) - (a.id === session.speaker));
  for (const person of people) {
    const turn = session.choices(person.id).find(item => wanted.has(item.id));
    if (turn) return { person, turn };
  }
  return null;
}

function nextStep(session, turn, missing, { doneText, askText } = {}) {
  if (!missing.length) return doneText ?? 'Both constraints pinned. Test a design in Architecture Studio.';
  if (turn?.evidence && !session.pins.has(turn.id)) return 'Select Pin quote to keep this constraint.';
  const lead = session.leads().find(entry => missing.some(goal => goal.id === entry.person.id));
  if (lead?.person.id === session.speaker) return 'Ask the highlighted question, then pin the reply.';
  if (lead) return 'Follow the lead with ' + lead.person.name + ' and ask the highlighted question.';
  if (turn && !turn.evidence) {
    const next = questionThatFills(session, missing);
    if (next) return 'That reply gives you context. To find a quote, ask ' + next.person.name + ': “' + next.turn.label + '”';
    return 'That reply gives you context. Ask another question to find a constraint.';
  }
  if (missing.length === 1) return 'Ask ' + missing[0].label + ' for a constraint to pin.';
  return askText ?? 'Ask a question. Pin one constraint from each crew member.';
}

// Keep the book player's live nodes and listeners. In the game, the dialogue
// follows the speaker label and stays with its transport when a cue wraps.
function arrangeOverlays(root) {
  const speech = root.querySelector('.interview-stage__speech');
  const speaker = document.createElement('div');
  speaker.className = 'crew-speaker';
  speaker.append(root.querySelector('[data-stage-byline]'));
  speech.prepend(speaker, root.querySelector('#interview-stage-captions'));

  const filters = root.querySelector('.interview-filter');
  const tools = document.createElement('details');
  const label = document.createElement('summary');
  tools.className = 'crew-filters';
  label.textContent = 'Filter questions';
  filters.replaceWith(tools);
  tools.append(label, filters);
  const compact = matchMedia('(max-width: 41em)');
  const audioMenu = root.querySelector('.interview-audio-menu');
  compact.addEventListener('change', () => { audioMenu.open = !compact.matches; });
  return filters;
}

// Start with a single concrete question. Keep the team's actual question
// buttons mounted so asking, replay and lead discovery use the same session.
function guideFirstInterview(root, session) {
  if (session.questionsExpanded) return;
  const heading = root.querySelector('#interview-ask');
  const title = heading.textContent;
  const skip = root.ownerDocument.querySelector('.interview-skip');
  const choices = root.querySelector('[data-choices]');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'crew-more-questions';
  more.textContent = 'All questions';
  root.querySelector('.interview-console').append(more);

  function expand(handedOver = false) {
    if (session.questionsExpanded) return;
    // The parent keeps this session when a player leaves and comes back.
    session.questionsExpanded = true;
    if (handedOver) {
      // Say why the panel changes instead of switching to the full roster without a word.
      const note = document.createElement('p');
      note.className = 'crew-handover';
      note.textContent = 'You have the quotes the guide led you to. Every question is now open.';
      root.querySelector('.interview-console').prepend(note);
    }
    delete root.dataset.guidedTurn;
    skip.href = '#interview-ask';
    heading.textContent = title;
    choices.tabIndex = 0;
    more.remove();
  }
  more.addEventListener('click', () => {
    expand();
    choices.querySelector('button')?.focus();
  });

  choices.tabIndex = -1;
  return () => {
    if (session.questionsExpanded) return;
    // If a player removes a clue or revisits Mara after hearing Minho,
    // they need the full roster to find the missing quote again.
    const captain = session.speaker === 'captain';
    const revisiting = !captain && session.heard.has('air-need');
    // With nothing left to suggest and no lead to follow, the student needs the whole roster.
    const stuck = !session.suggestion(session.speaker) && !session.leads().length;
    if (session.pins.has('air-need') || revisiting || stuck || (!session.pins.size && session.pinnedOnce)) {
      expand(true);
      return;
    }
    heading.textContent = captain ? 'Ask Minho' : 'Ask Mara';
    root.dataset.guidedTurn = captain ? 'follow' : session.pinnedOnce ? 'lead' : 'ask';
    skip.href = root.dataset.guidedTurn === 'lead' ? '#interview-leads-title' : '#interview-ask';
  };
}

function openInterview({ index, session, sound, music, connectInterviewAudio, motion, view, ready, close, openStudio, proceedLabel, doneText, askText, exitLabel, quotesNeeded }) {
  const root = document.querySelector('[data-interview]');
  music(root.querySelector('[data-music]'));
  connectInterviewAudio(root.querySelector('[data-audio-settings]'), root.querySelector('[data-stage-audio]'));
  const guidance = root.querySelector('[data-crew-guidance]');
  const proceed = root.querySelector('[data-open-studio]');
  proceed.textContent = proceedLabel ?? 'Open Architecture Studio';
  // An interview opened from an exercise returns to it, and the link says so.
  if (exitLabel) root.querySelector('.interview-exit').lastChild.textContent = ' ' + exitLabel;
  const pin = root.querySelector('[data-pin-current]');
  const revealQuestions = index === 0 ? guideFirstInterview(root, session) : null;
  // Focusing Pin after a question must leave the reply readable above it.
  pin.removeAttribute('data-interview-help');
  const { scenario } = session;
  root.dataset.greeting = channelPrompts.intro;
  const stage = root.querySelector('[data-interview-stage]');
  stage.dataset.readReplyFirst = '';
  const aloud = root.querySelector('[data-sound]');
  // The student's own choice in an earlier visit to this conversation outlasts the game's default.
  aloud.checked = session.readAloud ?? sound;
  aloud.addEventListener('change', () => { session.readAloud = aloud.checked; });
  root.querySelector('[data-student-voice]').addEventListener('change', () => {
    if (!aloud.checked) aloud.click();
  });
  const scene = index >= 2 ? 'pioneer' : 'bridge';
  const backdrop = root.querySelector('template[data-setting-for]').content.querySelector('[data-stage-src]');
  const image = (devicePixelRatio > 1 ? 'retina/' : '') + scene + '.webp';
  backdrop.dataset.stageSrc = new URL(image, new URL(backdrop.dataset.stageSrc, document.baseURI)).href;

  let instruction;
  let allFound = false;
  function guide({ person, turn }) {
    if (session.pins.size) session.pinnedOnce = true;
    revealQuestions?.();
    if (index === 0) pin.hidden = pin.disabled;
    stage.dataset.reply = turn?.id ?? 'intro-' + index + '-' + person.id;
    const missing = scenario.goals.filter(goal => !session.covered(goal));
    // Count the quotes the goals ask for: one per crew member in a mission, one per card part in an exercise.
    const slots = scenario.goals.flatMap(goal => goal.requires);
    const pinned = slots.filter(slot => [slot].flat().some(id => session.pins.has(id))).length;
    instruction = pinned + ' of ' + slots.length + ' · ' + nextStep(session, turn, missing, { doneText, askText });
    guidance.textContent = instruction;
    // An exercise can open its next step before every quote is found; the guide still leads to the rest.
    allFound = missing.length === 0;
    proceed.disabled = quotesNeeded ? pinned < quotesNeeded : !allFound;
    proceed.hidden = proceed.disabled;
  }

  mountInterview(root, { scenario, clips: crewRecordings(index, scenario) }, {
    session, canPin: turn => Boolean(turn.evidence), onReply: guide,
    focusAfterAsk: () => pin.disabled ? null : pin,
  });
  const filters = arrangeOverlays(root);
  animateInterview(root, scene, motion, view);
  filters.addEventListener('input', () => {
    const phrase = root.querySelector('[data-phrase]').value.trim();
    const kind = root.querySelector('[data-kind]').value;
    const matches = session.choices(session.speaker, { phrase, kind });
    guidance.textContent = matches.length ? instruction
      : 'No questions match. Clear the search and choose All moves, or try another crew member.';
  });
  pin.addEventListener('click', () => {
    if (!pin.hasAttribute('data-pinned')) return;
    const lead = root.querySelector('[data-leads] button');
    if (proceed.disabled || (!allFound && lead)) lead?.focus();
    else proceed.focus();
  });

  // Blurring commits a pending edit to Quick notes before the parent reads the session.
  function leave(action) {
    document.activeElement?.blur();
    root.querySelector('[data-stage-audio]').pause();
    action();
  }
  proceed.addEventListener('click', () => leave(openStudio));
  root.querySelector('.interview-exit').addEventListener('click', event => {
    event.preventDefault();
    leave(close);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (document.querySelector('dialog[open], ' + openOverlay)) return;
    event.preventDefault();
    leave(close);
  });
  ready?.();
  root.querySelector('h1').focus({ preventScroll: true });
}

const voyage = window.frameElement?.voidboundInterview;
if (voyage) openInterview(voyage);

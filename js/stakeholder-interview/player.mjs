import {Interview} from './conversation.mjs';
import {castActors} from './cast.mjs';
import {createInterviewStage} from './stage.mjs';
import {bindMusic} from './music.mjs';
import {createOpening} from './opening.mjs';
import {bindScenery} from './scenery.mjs';
import {createSpeechPreloader} from './speech-preload.mjs';
import {interviewProgress} from './progress.mjs';
import {bindStudentVoice} from './student-voice.mjs';
import {bindInterviewFullscreen} from './fullscreen.mjs';
import {exchangeRecordings} from './speech-media.mjs';
import {createSeekAudio} from './seek-audio.mjs';
import {findLastIndex} from './reverse-search.mjs';
import {bindInterviewTheme} from './theme.mjs';
import {bindMobileLayout} from './mobile-layout.mjs';
import {bindOverlayFallback, closeOverlay, openOverlay} from './overlays.mjs';
import {bindControlHelp} from './control-help.mjs';

import {showCastButtons, markSpeaker, showChoices, showLeads, showHistory} from './conversation-controls.mjs';
import {bindNotebook} from './notebook.mjs';
import {bindDebrief} from './debrief.mjs';

/**
 * An embedding exercise can supply a live session and own its lifetime instead of browser autosave. It gets back
 * `speak(person, line, {play, said})`, which shows a line of its own on the stage as the person's reply (`line` is
 * `{id, reply}`), after the student's `said` words if given, else with no line of the student's.
 */
export function mountInterview(root, {scenario, cast = {}, lighting = {}, clips = {}, sentences = {}, words = {}, rhythm = {}}, {
  session: liveSession, canPin = () => true, onReply, focusAfterAsk,
} = {}) {
  const part = key => root.querySelector('[data-' + key + ']');
  // An absent stylesheet matches no faces. A blocked font rejects the request.
  document.fonts?.load('900 1em "Font Awesome 6 Free"').then(faces => {
    if (faces.length) root.classList.add('has-icon-font');
  }, () => {});
  bindOverlayFallback(root);
  bindControlHelp(root);
  if (!liveSession) bindInterviewFullscreen(root);
  bindInterviewTheme(part('interview-theme'));
  if (root.hasAttribute('data-source')) bindMobileLayout(part);
  else if (matchMedia('(max-width: 41em)').matches) {
    for (const panel of root.querySelectorAll('[data-compact-panel]')) panel.open = false;
  }
  const storage = liveSession ? null : interviewProgress(scenario.id);
  const saved = storage?.read();
  const session = liveSession ?? new Interview(scenario, saved);
  const studentVoice = part('student-voice');
  // Who plays each stakeholder: a character sheet or the scenario's own description, in that person's scene.
  const actors = castActors(scenario, cast, lighting);
  const media = {baseUrl:root.dataset.speechBase, dialogueSpeed:scenario.dialogueSpeed, clips, sentences, words, rhythm};
  const stage = createInterviewStage(part('interview-stage'), media, advanceReview, () => {
    if (!workspace.hidden) showScenery(part('interview-stage'));
  }, actors);
  const findSeekTarget = createSeekAudio();
  const selectMusic = bindMusic(root, scenario.music);
  const showScenery = bindScenery(part('scenery-toggle'), stage.setAmbientMotion);
  const people = new Map(scenario.stakeholders.map(person => [person.id, person]));
  // Recordings are fetched ahead only once the learner has started sound in this visit.
  const preloader = createSpeechPreloader(url => fetch(url, {priority:'low'}).then(response => response.arrayBuffer()));
  let soundStarted = false;
  function planRecordings() {
    if (!soundStarted || !part('sound').checked || navigator.connection?.saveData) {
      preloader.stop();
      return;
    }
    const recordings = (person, id) => exchangeRecordings(media, person.id, id,
      studentVoice && {voice:studentVoice.value, id}).map(cue => cue.src);
    preloader.start();
    preloader.plan(session.upcoming(session.speaker).flatMap(({person, turn}) => recordings(person, turn?.id ?? 'intro')));
  }
  root.addEventListener('playing', event => {
    if (soundStarted || !event.target.matches('[data-stage-audio], [data-opening-audio]')) return;
    soundStarted = true;
    planRecordings();
  }, true);
  let entered = false;
  let current = null;
  let displayed;
  let liveQueue;
  let review;
  let pendingSeek;
  const back = part('seek-back');
  const forward = part('seek-forward');
  const choiceList = part('choices');
  const renderNotebook = bindNotebook(part, session, {
    save,
    updatePin: paintPin,
    playExchange: entry => revisitExchange(entry, {play:true}),
    removePin,
  });
  bindDebrief(part, session, {save});

  const autosave = part('interview-autosave');
  let pendingSave = false;
  function showStorageStatus(warning, announcement = '') {
    if (autosave) autosave.checked = storage?.enabled() === true && !warning;
    const dockStatus = part('notes-warning');
    if (dockStatus.textContent !== warning) {
      dockStatus.hidden = !warning;
      dockStatus.textContent = warning;
    }
    part('notebook-status').textContent = [announcement, warning].filter(Boolean).join(' ');
    const debriefStatus = part('debrief-status');
    if (debriefStatus) debriefStatus.textContent = warning;
  }
  function save(announcement = '') {
    const warning = storage?.write({...session.snapshot(), enteredInterview: entered}) ?? '';
    pendingSave = Boolean(warning);
    showStorageStatus(warning, warning ? '' : announcement);
  }
  autosave?.addEventListener('change', () => {
    const warning = storage.setEnabled(autosave.checked);
    if (warning) showStorageStatus(warning);
    else if (autosave.checked) save('Notebook saved.');
    else showStorageStatus(storage.status());
  });
  storage?.observe(() => {
    if (pendingSave && storage.enabled()) save();
    else showStorageStatus(storage.status());
  });
  showStorageStatus(storage?.status() ?? '');

  function paintPin() {
    const pin = part('pin-current');
    const pinned = session.pins.has(current?.id);
    pin.disabled = !current || stage.loading || !canPin(current);
    pin.toggleAttribute('data-pinned', pinned);
    part('pin-label').textContent = pinned ? 'Unpin' : 'Pin';
    pin.setAttribute('aria-label', pinned ? 'Unpin quote from notebook' : 'Pin quote to notebook');
    if (displayed) onReply?.(displayed);
  }
  function removePin(id) {
    session.unpin(id);
    renderNotebook();
    save('Quote removed.');
  }
  function studentPrompt(exchange) {
    if (!studentVoice || exchange.unprompted) return null;
    return {id:exchange.prompt?.id ?? exchange.turn?.id ?? 'intro',
      label:exchange.prompt?.label ?? exchange.turn?.label ?? root.dataset.greeting,
      voice:studentVoice.value};
  }
  function updateReplyControls() {
    paintPin();
    updateSeekButtons();
  }
  function showReply(exchange, play) {
    const {person, turn} = exchange;
    displayed = exchange;
    current = turn;
    const loading = stage.show(person, turn?.id ?? 'intro', turn?.reply ?? person.intro, {
      play, student:studentPrompt(exchange), gesture:turn ? turn.gesture : person.introGesture,
      counts:turn?.counts, emotion:turn ? turn.emotion : person.introEmotion,
      delivery:turn ? turn.delivery : person.introDelivery, phrasing:turn ? turn.phrasing : person.introPhrasing,
      expressions:turn ? turn.expressions : person.introExpressions});
    updateReplyControls();
    return loading?.then(() => {
      if (displayed === exchange) updateReplyControls();
    });
  }
  function selectReply(person, turn, play, prompt) {
    pendingSeek = undefined;
    liveQueue = undefined;
    review = undefined;
    stage.setSeekNotice('');
    return showReply({person, turn, ...prompt}, play);
  }

  function reviewQueue() {
    const exchanges = session.history.map(id => session.entries.get(id));
    if (displayed.turn && session.history.at(-1) === displayed.turn.id) exchanges[exchanges.length - 1] = displayed;
    else exchanges.push(displayed);
    return {exchanges, index:exchanges.length - 1};
  }

  function recordings(exchange) {
    return exchangeRecordings(media, exchange.person.id, exchange.turn?.id ?? 'intro', studentPrompt(exchange));
  }

  function playbackQueue() {
    return review ?? (liveQueue ??= reviewQueue());
  }

  function timelineFor(queue) {
    return queue.timeline ??= queue.exchanges.flatMap((exchange, index) =>
      recordings(exchange).flatMap(({src}, cue) => src ? [{src, index, cue}] : []));
  }

  function updateSeekButtons() {
    if (!displayed || stage.loading) {
      back.setAttribute('aria-disabled', 'true');
      forward.setAttribute('aria-disabled', 'true');
      return;
    }
    const queue = playbackQueue();
    const {cue,time,duration,phase} = stage.position();
    const timeline = timelineFor(queue);
    const currentCue = timeline.findIndex(entry => entry.index === queue.index && entry.cue === cue);
    const earlier = timeline.some(entry => entry.index < queue.index || (entry.index === queue.index && entry.cue < cue));
    const later = timeline.some(entry => entry.index > queue.index || (entry.index === queue.index && entry.cue > cue));
    back.setAttribute('aria-disabled', String(!earlier && !(currentCue >= 0 && time > .05)));
    const canAdvance = currentCue >= 0 && phase !== 'ended' && !(time > 0 && time >= duration - .05);
    forward.setAttribute('aria-disabled', String(!later && !canAdvance));
  }

  function showReview(index, play) {
    review.index = index;
    const loading = showReply(review.exchanges[index], play);
    showScenery(part('interview-stage'));
    stage.setSeekNotice(index < review.exchanges.length - 1 ? 'Earlier exchange.' : '', {announceOnly:true});
    return loading;
  }

  function advanceReview() {
    if (!review || pendingSeek) return;
    const next = review.exchanges.findIndex((exchange, index) => index > review.index && recordings(exchange).some(cue => cue.src));
    if (next >= 0) showReview(next, true);
  }

  async function seekConversation(seconds) {
    if (!displayed) return;
    const previous = pendingSeek;
    const queue = previous?.queue ?? playbackQueue();
    const position = previous?.position ?? stage.position();
    const offset = (previous?.offset ?? 0) + seconds;
    const request = {queue, position, offset};
    const timeline = timelineFor(queue);
    const start = timeline.findIndex(entry => entry.index === queue.index && entry.cue >= position.cue);
    if (!timeline.length) return;
    pendingSeek = request;
    try {
      const anchor = start >= 0 ? start : findLastIndex(timeline, entry => entry.index < queue.index);
      const fromEnd = start < 0 && anchor >= 0;
      const {entry, url, time, atEnd} = await findSeekTarget(timeline, Math.max(0, anchor), position.time + offset, fromEnd);
      if (pendingSeek !== request) return;
      review = queue;
      if (review.index !== entry.index) await showReview(entry.index, false);
      else stage.setSeekNotice(entry.index < review.exchanges.length - 1 ? 'Earlier exchange.' : '', {announceOnly:true});
      if (pendingSeek !== request) return;
      pendingSeek = undefined;
      const paused = atEnd || position.phase === 'paused' || (!part('sound').checked && !['loading','playing'].includes(position.phase));
      void stage.seek(entry.cue, {time, paused, source:url});
      updateSeekButtons();
    } catch {
      if (pendingSeek !== request) return;
      pendingSeek = undefined;
      stage.setSeekNotice('Could not skip through the recording. Try again.');
    }
  }
  function ask(turn, choiceIndex) {
    const person = people.get(session.speaker);
    const previousLeads = new Set(session.leads().map(entry => entry.turn.id));
    session.ask(person.id, turn.id);
    const newLeads = session.leads().filter(entry => !previousLeads.has(entry.turn.id));
    part('discovery').hidden = !newLeads.length;
    const names = new Set(newLeads.map(entry => entry.person.name));
    part('lead-notice').textContent = newLeads.length ? 'New lead with ' + [...names].join(' and ') + '.' : '';
    renderLeads();
    part('phrase').value = '';
    part('kind').value = '';
    const loading = selectReply(person, turn, part('sound').checked);
    renderChoices();
    renderHistory();
    save();
    planRecordings();
    focusAfterReply(turn, choiceIndex, loading);
  }
  function focusAfterReply(turn, choiceIndex, loading) {
    // The next action can be disabled until the scene loads. Keep the visible
    // question focused in the meantime and respect a learner who has tabbed away.
    const question = loading && focusAfterAsk && choiceList.querySelector('[data-turn="' + turn.id + '"]');
    if (question) {
      question.focus({preventScroll:true});
      loading.then(() => {
        if (current === turn && document.activeElement === question) focusAfterAsk(turn)?.focus();
      });
      return;
    }
    const next = focusAfterAsk?.(turn);
    if (next) {
      next.focus();
      return;
    }
    const replacement = choiceList.children[Math.min(choiceIndex, choiceList.children.length - 1)] ?? part('repeat');
    replacement.focus({preventScroll:true});
  }
  function renderChoices() {
    showChoices(session, {list: choiceList, count: part('choice-count'), ask}, {
      phrase: part('phrase').value.trim(),
      kind: part('kind').value,
    });
  }
  function resetChoices() { choiceList.scrollTop = 0; renderChoices(); }
  function followLead({person, turn}) {
    meetPerson(person);
    const prompt = choiceList.querySelector('[data-turn="' + turn.id + '"]');
    prompt.focus();
    prompt.scrollIntoView({block:'nearest'});
  }
  function renderLeads() {
    showLeads(session, {people: part('people'), panel: part('lead-panel'), list: part('leads')}, followLead);
  }
  function changePerson(person, turn = session.lastReply(person.id), play = false) {
    part('discovery').hidden = true;
    session.speaker = person.id;
    selectMusic(person.id);
    markSpeaker(part('people'), person.id);
    part('phrase').value = '';
    part('kind').value = '';
    selectReply(person, turn, play);
    showScenery(part('interview-stage'));
    resetChoices();
    planRecordings();
  }
  function greetPerson(person) {
    // Until a question has been asked, arriving at someone starts with the greeting again.
    const last = session.lastReply(person.id);
    session.meet(person.id);
    changePerson(person, last, !last && part('sound').checked);
  }
  function meetPerson(person) {
    greetPerson(person);
    save();
  }
  function revisitExchange({person, turn}, {play = false} = {}) {
    closeOverlay(part('notes').closest('.interview-overlay'));
    changePerson(person, turn, play);
    save();
    stage.focusExchange(play);
  }
  function renderHistory() {
    if (part('transcript').open) showHistory(session, part('history'), revisitExchange);
  }
  function showCast() {
    showCastButtons(part('people'), scenario.stakeholders, {
      siteRoot: root.dataset.siteRoot, actors,
      select(person) {
        if (review || person.id !== session.speaker || !session.met.has(person.id)) meetPerson(person);
      },
    });
  }
  // Each answer moves focus to a fresh question. A held Enter must not ask it too.
  choiceList.addEventListener('keydown', event => {
    if (event.repeat && event.key === 'Enter' && event.target.matches('[data-turn]')) event.preventDefault();
  });
  part('phrase').addEventListener('input', resetChoices);
  part('kind').addEventListener('change', resetChoices);
  const repeat = part('repeat');
  repeat.addEventListener('click', () => {
    if (!displayed) return;
    pendingSeek = undefined;
    const exchange = {...displayed, prompt:{id:'repeat', label:repeat.textContent.trim()}};
    if (review) review.exchanges[review.index] = exchange;
    if (review) review.timeline = undefined;
    else liveQueue = undefined;
    showReply(exchange, part('sound').checked);
  });
  if (studentVoice) bindStudentVoice(studentVoice, voice => {
    pendingSeek = undefined;
    liveQueue = undefined;
    if (review) review.timeline = undefined;
    stage.setStudentVoice(voice);
    updateSeekButtons();
    planRecordings();
  });
  part('sound').addEventListener('change', () => {
    planRecordings();
    if (part('sound').checked) return;
    pendingSeek = undefined;
    stage.stop();
    updateSeekButtons();
  });
  back.addEventListener('click', () => { if (back.getAttribute('aria-disabled') === 'false') void seekConversation(-15); });
  forward.addEventListener('click', () => { if (forward.getAttribute('aria-disabled') === 'false') void seekConversation(15); });
  for (const event of ['timeupdate', 'loadedmetadata', 'seeked', 'ended']) {
    part('stage-audio').addEventListener(event, updateSeekButtons);
  }
  for (const control of ['stage-play', 'stage-replay']) {
    part(control).addEventListener('click', () => { pendingSeek = undefined; }, {capture:true});
  }
  window.addEventListener('pagehide', () => { pendingSeek = undefined; }, {capture:true});
  part('pin-current').addEventListener('click', () => {
    if (!current || stage.loading || !canPin(current)) return;
    if (session.pins.has(current.id)) {
      removePin(current.id);
      return;
    }
    session.pin(current.id);
    renderNotebook();
    save('Quote pinned from ' + displayed.person.name + '.');
  });
  part('transcript').addEventListener('toggle', renderHistory);
  const workspace = part('interview-workspace');
  const skip = root.ownerDocument.querySelector('.interview-skip');
  const watch = part('watch-opening');
  const opening = scenario.opening?.beats?.length
    ? createOpening(part('interview-opening'), scenario.opening.beats, media, finishOpening, showScenery) : null;
  function finishOpening(fadeIn) {
    enter(true);
    if (fadeIn) {
      for (const panel of workspace.children) {
        panel.animate([{opacity:.4}, {opacity:1}], {duration:220, easing:'ease-out'});
      }
    }
  }
  function enter(fromOpening) {
    opening?.close();
    workspace.hidden = false;
    if (resetDialog) part('reset-interview').hidden = false;
    if (skip) {
      skip.hidden = false;
      skip.href = '#interview-ask';
      skip.textContent = 'Skip to conversation choices';
    }
    if (watch) watch.hidden = false;
    if (!entered) {
      showCast();
      const person = people.get(session.speaker);
      entered = true;
      if (fromOpening) meetPerson(person);
      // A learner who returns before asking anything hears the greeting again.
      else greetPerson(person);
      renderLeads();
    } else {
      selectMusic(session.speaker);
      showScenery(part('interview-stage'));
    }
    if (fromOpening && !root.querySelector(openOverlay)) {
      // Leave the speaker in view even when the briefing was scrolled to its last line.
      const selected = part('people').querySelector('[aria-pressed="true"]');
      root.scrollIntoView({block:'start', behavior:'instant'});
      selected.focus({preventScroll:true});
      selected.scrollIntoView({block:'nearest', behavior:'instant'});
    }
  }
  function showOpening(narrate) {
    pendingSeek = undefined;
    stage.stop();
    workspace.hidden = true;
    part('reset-interview').hidden = true;
    if (watch) watch.hidden = true;
    if (skip) {
      skip.href = '#interview-opening-title';
      skip.textContent = 'Skip to briefing';
    }
    selectMusic('opening');
    opening.open(narrate);
  }
  const resetDialog = part('reset-dialog');
  part('reset-interview')?.addEventListener('click', () => resetDialog.showModal());
  part('cancel-reset')?.addEventListener('click', () => resetDialog.close());
  part('confirm-reset')?.addEventListener('click', () => {
    resetDialog.close();
    session.reset();
    greetPerson(people.get(session.speaker));
    part('lead-notice').textContent = '';
    renderLeads();
    renderHistory();
    renderNotebook();
    const warning = storage.reset({...session.snapshot(), enteredInterview: true});
    pendingSave = Boolean(warning);
    showStorageStatus(warning, 'Interview reset.');
  });
  watch?.addEventListener('click', () => {
    closeOverlay(watch.closest('.interview-overlay'));
    showOpening(true);
    part('opening-title').focus();
  });
  part('load-status').hidden = true;
  renderNotebook();
  // Older v1 snapshots could only be created inside the interview itself.
  const returning = saved?.version === 1 && saved.enteredInterview !== false;
  if (opening && (!returning || !session.met.size)) showOpening(false);
  else enter(false);
  stage.preload(people.values(), session.speaker);
  return {
    speak(person, line, {play = part('sound').checked, said} = {}) {
      return selectReply(person, line, play, said ? {prompt:{id:line.id, label:said}} : {unprompted:true});
    },
  };
}

for (const root of document.querySelectorAll('[data-interview][data-source]')) {
  try {
    const response = await fetch(root.dataset.source);
    if (!response.ok) throw new Error('Unable to load scenario (' + response.status + ')');
    mountInterview(root, await response.json());
  } catch (error) {
    root.querySelector('[data-load-status]').textContent = 'The interview could not open. ' + error.message;
  }
}

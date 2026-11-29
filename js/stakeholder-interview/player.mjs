import {Interview} from './conversation.mjs';
import {createInterviewStage} from './stage.mjs';
import {bindMusic} from './music.mjs';
import {createOpening} from './opening.mjs';
import {bindScenery} from './scenery.mjs';
import {interviewProgress} from './progress.mjs';
import {bindStudentVoice} from './student-voice.mjs';
import {bindInterviewFullscreen} from './fullscreen.mjs';

import {element, button} from './controls.mjs';
import {bindNotebook} from './notebook.mjs';
import {bindDebrief} from './debrief.mjs';

export function mountInterview(root, {scenario, clips = {}}) {
  const part = key => root.querySelector('[data-' + key + ']');
  bindInterviewFullscreen(root);
  if (matchMedia('(max-width: 41em)').matches) {
    for (const panel of root.querySelectorAll('[data-compact-panel]')) panel.open = false;
  }
  const storage = interviewProgress(scenario.id);
  const saved = storage.read();
  const session = new Interview(scenario, saved);
  const media = {baseUrl:root.dataset.speechBase, clips};
  const stage = createInterviewStage(part('interview-stage'), media);
  const selectMusic = bindMusic(root, scenario.music);
  const showScenery = bindScenery(part('scenery-toggle'), stage.setAmbientMotion);
  const people = new Map(scenario.stakeholders.map(person => [person.id, person]));
  let entered = false;
  let current = null;
  const choiceList = part('choices');
  const renderNotebook = bindNotebook(part, session, {save, updatePin: paintPin});
  bindDebrief(part, session, {save});

  const autosave = part('interview-autosave');
  let pendingSave = false;
  function showStorageStatus(warning, announcement = '') {
    autosave.checked = storage.enabled() === true && !warning;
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
    const warning = storage.write({...session.snapshot(), enteredInterview: entered});
    pendingSave = Boolean(warning);
    showStorageStatus(warning, warning ? '' : announcement);
  }
  autosave.addEventListener('change', () => {
    const warning = storage.setEnabled(autosave.checked);
    if (warning) showStorageStatus(warning);
    else if (autosave.checked) save('Notebook saved.');
    else showStorageStatus(storage.status());
  });
  storage.observe(() => {
    if (pendingSave && storage.enabled()) save();
    else showStorageStatus(storage.status());
  });
  showStorageStatus(storage.status());

  function paintPin() {
    const pin = part('pin-current');
    const pinned = session.pins.has(current?.id);
    pin.disabled = !current;
    pin.setAttribute('aria-disabled', String(!current || pinned));
    part('pin-label').textContent = pinned ? 'Pinned' : 'Pin';
    pin.setAttribute('aria-label', pinned ? 'Pinned quote in notebook' : 'Pin quote to notebook');
  }
  function selectReply(person, turn, play) {
    current = turn;
    const student = {label: turn?.label ?? root.dataset.greeting, voice: part('student-voice').value};
    stage.show(person, turn?.id ?? 'intro', turn?.reply ?? person.intro, {play, student, gesture: turn?.gesture, emotion: turn ? turn.emotion : person.introEmotion});
    paintPin();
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
    selectReply(person, turn, part('sound').checked);
    renderChoices();
    renderHistory();
    save();
    // The old button is gone. Keep focus in the same part of the question list.
    const replacement = choiceList.children[Math.min(choiceIndex, choiceList.children.length - 1)] ?? part('repeat');
    replacement.focus({preventScroll:true});
  }
  function renderChoices() {
    const phrase = part('phrase').value.trim();
    const kind = part('kind').value;
    const choices = session.choices(session.speaker, {phrase, kind});
    const openLeadIds = new Set(session.leads().map(({turn}) => turn.id));
    const previousScroll = choiceList.scrollTop;
    choiceList.replaceChildren(...choices.map((turn, index) => {
      const choice = button(turn.label, () => ask(turn, index));
      choice.dataset.turn = turn.id;
      if (session.heard.has(turn.id)) choice.append(element('small', 'Asked'));
      else if (openLeadIds.has(turn.id)) choice.setAttribute('aria-describedby', 'interview-open-lead');
      return choice;
    }));
    choiceList.scrollTop = previousScroll;
    const count = part('choice-count');
    if (choices.length) count.textContent = choices.length === 1 ? '1 choice' : choices.length + ' choices';
    else count.textContent = phrase ? 'No matching lines. Try another phrase.' : 'No choices for this move yet.';
  }
  function resetChoices() { choiceList.scrollTop = 0; renderChoices(); }
  function followLead({person, turn}) {
    meetPerson(person);
    const prompt = choiceList.querySelector('[data-turn="' + turn.id + '"]');
    prompt.focus();
    prompt.scrollIntoView({block:'nearest'});
  }
  function renderLeads() {
    const leads = session.leads();
    const peopleWithLeads = new Set(leads.map(({person}) => person.id));
    for (const tile of part('people').children) {
      if (peopleWithLeads.has(tile.dataset.person)) tile.setAttribute('aria-describedby', 'interview-open-lead');
      else tile.removeAttribute('aria-describedby');
    }
    part('lead-panel').hidden = !leads.length;
    part('leads').replaceChildren(...leads.map(entry => {
      const {person, turn} = entry;
      const sourceNames = new Set(turn.requires.flat().filter(id => session.heard.has(id)).map(id => session.entries.get(id).person.name));
      const clue = turn.lead || ('Follow up on what you heard from ' + [...sourceNames].join(' and ') + '.');
      const item = element('li','');
      item.append(element('span', clue), button('Follow lead with ' + person.name, () => followLead(entry)));
      return item;
    }));
  }
  function changePerson(person, turn = session.lastReply(person.id), play = false) {
    part('discovery').hidden = true;
    session.speaker = person.id;
    selectMusic(person.id);
    for (const item of part('people').children) item.setAttribute('aria-pressed', String(item.dataset.person === person.id));
    part('phrase').value = '';
    part('kind').value = '';
    selectReply(person, turn, play);
    showScenery(part('interview-stage'));
    resetChoices();
  }
  function greetPerson(person) {
    const firstMeeting = session.meet(person.id);
    changePerson(person, session.lastReply(person.id), firstMeeting && part('sound').checked);
  }
  function meetPerson(person) {
    greetPerson(person);
    save();
  }
  function renderHistory() {
    if (!part('transcript').open) return;
    const items = session.history.map(id => {
      const {person, turn} = session.entries.get(id);
      const item = element('li','');
      const recall = button('Revisit reply', () => {
        part('transcript').closest('[popover]')?.hidePopover();
        changePerson(person, turn);
        save();
        part('stage-transcript').focus();
      });
      item.append(element('strong', turn.label), element('p', person.name + ' · ' + turn.reply), recall);
      return item;
    });
    part('history').replaceChildren(...(items.length ? items : [element('li','Your first exchange will appear here.')]));
  }
  function showCast() {
    for (const person of people.values()) {
      const item = button('', () => {
        if (person.id !== session.speaker || !session.met.has(person.id)) meetPerson(person);
      });
      if (person.portrait) {
        const image = document.createElement('img');
        image.className = 'interview-person__portrait';
        image.alt = '';
        image.width = image.height = 128;
        image.decoding = 'async';
        image.src = root.dataset.siteRoot.replace(/\/$/, '') + person.portrait;
        item.append(image);
      }
      item.append(element('strong', person.name), element('span', person.role));
      item.dataset.person = person.id;
      part('people').append(item);
    }
  }
  part('phrase').addEventListener('input', resetChoices);
  part('kind').addEventListener('change', resetChoices);
  const repeat = part('repeat');
  repeat.addEventListener('click', () => {
    stage.repeatReply(part('student-voice').value, repeat.textContent.trim(), part('sound').checked);
  });
  bindStudentVoice(part('student-voice'), voice => stage.setStudentVoice(voice));
  part('sound').addEventListener('change', () => { if (!part('sound').checked) stage.stop(); });
  part('pin-current').addEventListener('click', () => {
    if (!current || session.pins.has(current.id)) return;
    session.pin(current.id);
    renderNotebook();
    save('Quote pinned from ' + people.get(session.speaker).name + '.');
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
    part('reset-interview').hidden = false;
    if (skip) {
      skip.href = '#interview-ask';
      skip.textContent = 'Skip to conversation choices';
    }
    if (watch) watch.hidden = false;
    if (!entered) {
      showCast();
      const person = people.get(session.speaker);
      entered = true;
      if (fromOpening) meetPerson(person);
      else changePerson(person);
      renderLeads();
    } else {
      selectMusic(session.speaker);
      showScenery(part('interview-stage'));
    }
    if (fromOpening && !root.querySelector('[popover]:popover-open')) {
      part('people').querySelector('[aria-pressed="true"]').focus();
    }
  }
  function showOpening(narrate) {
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
  part('reset-interview').addEventListener('click', () => resetDialog.showModal());
  part('cancel-reset').addEventListener('click', () => resetDialog.close());
  part('confirm-reset').addEventListener('click', () => {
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
    watch.closest('[popover]').hidePopover();
    showOpening(true);
    part('opening-title').focus();
  });
  part('load-status').hidden = true;
  renderNotebook();
  // Older v1 snapshots could only be created inside the interview itself.
  const returning = saved?.version === 1 && saved.enteredInterview !== false;
  if (opening && (!returning || !session.met.size)) showOpening(false);
  else enter(false);
}

for (const root of document.querySelectorAll('[data-interview]')) {
  try {
    const response = await fetch(root.dataset.source);
    if (!response.ok) throw new Error('Unable to load scenario (' + response.status + ')');
    mountInterview(root, await response.json());
  } catch (error) {
    root.querySelector('[data-load-status]').textContent = 'The interview could not open. ' + error.message;
  }
}

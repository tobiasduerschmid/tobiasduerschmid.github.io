import { setupLattice } from './lattice.mjs';
import { button, element } from './console.mjs';
import { missions } from './voyage.mjs';
import { setUnderscore } from './score.mjs';
import { stopVoice } from './sound.mjs';
import { lessons } from './library-lessons.mjs';
import { concepts } from './library-concepts.mjs';
import { ask, flightQuestions } from './library-dialogue.mjs';
import { coach } from './library-coaching.mjs';
import { librarySpeech } from './library-speech.mjs';
import { movedLessons } from './exercise-registry.mjs';

// While an exercise is in progress the library opens its handbook instead (`redirect`), so the library itself is
// reached between voyages and after the last exercise.
const greeting = 'All 24 of us are aboard. Want to walk through the choices that got us here?';

// Lessons that moved onto handbook cards stay answerable by question, but leave the index.
function topicIndex(dialog, select) {
  const sections = dialog.querySelector('#library-sections');
  const picker = dialog.querySelector('#library-topics');
  let group;
  let groupLabel;
  const listed = lessons.map((lesson, index) => ({ lesson, index })).filter(({ lesson }) => !movedLessons.includes(lesson.id));
  const entries = listed.map(({ lesson, index }) => {
    const label = index < missions.length ? 'Mission skills' : 'Architecture';
    if (label !== groupLabel) {
      groupLabel = label;
      sections.append(element('h3', label));
      group = element('optgroup');
      group.label = label;
      picker.append(group);
    }
    const tab = button(lesson.title, () => select(lesson));
    const mark = element('span');
    mark.setAttribute('aria-hidden', 'true');
    tab.append(mark);
    sections.append(tab);
    const option = new Option(lesson.title, lesson.id);
    group.append(option);
    return { lesson, tab, mark, option };
  });
  picker.addEventListener('change', () => select(lessons.find(lesson => lesson.id === picker.value), false));

  return (active, recommended, completed) => {
    for (const { lesson, tab, mark, option } of entries) {
      const done = completed.has(lesson);
      const label = lesson.title + (recommended === lesson ? ' · Current mission' : '') + (done ? ' · Check passed' : '');
      tab.setAttribute('aria-current', String(lesson === active));
      tab.setAttribute('aria-label', label);
      mark.textContent = done ? '✓' : recommended === lesson ? '◆' : '';
      option.textContent = label;
    }
    picker.value = active.id;
    const count = dialog.querySelector('#library-progress');
    const summary = completed.size + ' of ' + lessons.length + ' checks passed';
    if (count.textContent !== summary) count.textContent = summary;
  };
}

const comparisons = {
  air: ['How do redundancy and failover differ?'],
  queue: ['Blocking call or queue?', 'How does a queue differ from publish-subscribe?'],
  overload: ['Is load shedding the same as graceful degradation?'],
  tactics: ['Ping-echo or heartbeat?', 'How does a tactic differ from a style?'],
  styles: ['How does a tactic differ from a style?', 'How does a queue differ from publish-subscribe?'],
};

function termsFor(lesson, respond, submit) {
  const details = element('details');
  const terms = element('div', '', 'library-prompts');
  for (const entry of concepts.filter(concept => concept.lesson === lesson.id)) {
    terms.append(button(entry.term, () => respond('Explain ' + entry.term.toLowerCase() + '.', {
      lesson, concept: entry, kind: 'answer', text: entry.answer,
    })));
  }
  for (const question of comparisons[lesson.id] ?? []) terms.append(button(question, () => submit(question)));
  details.append(element('summary', 'Related terms'), terms);
  return details;
}

// The library sits above the active station. No mission form, iframe or draft is remounted.
// `redirect()` may send the student elsewhere instead (the handbook during an exercise) and returns whether it did.
export function mountLibrary({ recordDrill, refreshPaper, redirect = () => false }) {
  const dialog = document.querySelector('#ship-library');
  const input = dialog.querySelector('#library-question');
  const form = dialog.querySelector('#library-form');
  const exchange = dialog.querySelector('#library-exchange');
  const history = dialog.querySelector('#library-history');
  const transcript = history.querySelector('ol');
  const completed = new Set();
  const speech = librarySpeech({
    input, status: dialog.querySelector('#library-status'),
    mic: dialog.querySelector('#library-mic'), read: dialog.querySelector('#library-read'),
    onState(state) {
      dialog.dataset.voice = state;
      setUnderscore(state !== 'idle');
    },
  });

  let turn;
  const updateTopics = topicIndex(dialog, (lesson, moveFocus) =>
    respond(lesson.question, { lesson, kind: 'answer', text: lesson.answer }, moveFocus));

  function focusReply() {
    const response = exchange.querySelector('[tabindex]');
    response.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    if (response.getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom) {
      response.scrollIntoView({ block: 'start' });
    }
  }

  async function drill(index) {
    // Learners can use the tutor without downloading the simulation engine.
    const origin = exchange.firstChild;
    const status = dialog.querySelector('#library-status');
    status.textContent = 'Preparing drill…';
    const tools = await import('./drills.mjs').catch(() => null);
    if (status.textContent === 'Preparing drill…') status.textContent = '';
    if (!dialog.open || exchange.firstChild !== origin) return;
    if (!tools) {
      status.textContent = 'The drill could not load. Check your connection and try again.';
      return;
    }
    const { createDrill } = tools;
    updateTopics(lessons[index], undefined, completed);
    const { title, content } = createDrill(index, {
      back: () => showTurn(),
      solved: summary => recordDrill(index, summary),
      explain: text => speech.reply(text),
    });
    const heading = element('h3', title);
    heading.tabIndex = -1;
    form.hidden = true;
    exchange.replaceChildren(heading, content);
    focusReply();
  }

  function prompts({ lesson, kind }) {
    const row = element('div', '', 'library-prompts');
    if (Object.hasOwn(flightQuestions, kind)) {
      for (const [topic, question] of Object.entries(flightQuestions)) {
        if (topic !== kind) row.append(button(question, () => submit(question)));
      }
      row.append(button('Back to lesson', () => respond(lesson.question, { lesson, kind: 'answer', text: lesson.answer })));
      return row;
    }
    if (['welcome', 'unknown', 'help', 'coach', 'correct'].includes(kind)) {
      row.append(button(lesson.question, () => respond(lesson.question, { lesson, kind: 'answer', text: lesson.answer })));
    }
    if (kind !== 'example') row.append(button('Show me an example', () => submit('Show me an example')));
    if (kind !== 'welcome' && kind !== 'cost') row.append(button('What’s the tradeoff?', () => submit('What’s the tradeoff?')));
    row.append(button('Quiz me', () => submit('Quiz me')));
    const index = lessons.indexOf(lesson);
    if (index < missions.length) {
      row.append(button('Try a drill', () => drill(index)));
    }
    if (kind === 'welcome' || kind === 'help') {
      row.append(button(flightQuestions.jump, () => submit(flightQuestions.jump)));
    }
    return row;
  }

  function showTurn(focus = true) {
    const { question, text, kind, lesson } = turn;
    const checking = kind === 'check' || kind === 'retry';
    form.hidden = false;
    history.open = false;
    updateTopics(lesson, undefined, completed);
    const response = element('div', '', 'library-response');
    response.tabIndex = -1;
    response.dataset.kind = kind;
    const flight = Object.hasOwn(flightQuestions, kind);
    const heading = flight ? 'Flight recorder' : turn.concept?.term ?? lesson.title;
    response.append(element('h3', heading));
    if (question) response.append(element('p', 'You · ' + question, 'library-question'));
    const feedback = kind === 'correct' ? 'Correct. ' : kind === 'retry' ? 'Try again. ' : '';
    const answer = feedback + text;
    response.append(element('p', answer));
    exchange.replaceChildren(response);
    if (checking) {
      const choices = element('div', '', 'library-choices');
      if (kind === 'retry') response.append(element('p', lesson.check.prompt));
      for (const choice of lesson.check.choices) choices.append(button(choice.label, () => submit(choice.label)));
      choices.append(button('Back to lesson', () => respond(lesson.question, { lesson, kind: 'answer', text: lesson.answer })));
      exchange.append(choices);
    } else {
      exchange.append(prompts(turn));
      if (!flight) exchange.append(termsFor(lesson, respond, submit));
    }
    if (focus) focusReply();
    const options = checking ? ' ' + lesson.check.choices.map((choice, i) => 'Option ' + (i + 1) + '. ' + choice.label).join('. ') : '';
    speech.reply(answer + (kind === 'retry' ? ' ' + lesson.check.prompt : '') + options);
  }

  function remember() {
    if (turn?.question) {
      const item = element('li');
      item.append(element('strong', turn.question), element('p', turn.text));
      transcript.prepend(item);
      history.hidden = false;
    }
  }

  function respond(question, result, moveFocus = true) {
    remember();
    turn = { ...result, question };
    if (turn.kind === 'correct' && !completed.has(turn.lesson)) {
      completed.add(turn.lesson);
      refreshPaper();
    }
    showTurn(moveFocus);
  }

  function submit(question) {
    const result = ask(question, turn);
    if (result.kind === 'drill') {
      const index = lessons.indexOf(result.lesson);
      return drill(Math.min(index, missions.length - 1));
    }
    if (result.kind === 'apply') result.text = coach();
    if (result.kind === 'coach') {
      result.lesson = lessons.at(-1);
      result.text = coach();
    }
    respond(question, result);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = input.value.trim();
    input.value = '';
    if (!question) return input.focus();
    submit(question);
  });

  setupLattice(dialog.querySelector('#inspect-lattice'), () => { stopVoice(); speech.stop(); });
  function open() {
    stopVoice();
    if (!turn) {
      remember();
      turn = { lesson: lessons.at(-1), kind: 'welcome', text: greeting };
    }
    if (turn.kind === 'coach') turn.text = coach();
    showTurn(false);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  document.addEventListener('click', event => {
    if (event.target.closest('[data-library]') && !redirect()) open();
  });
  dialog.addEventListener('close', speech.stop);
  window.addEventListener('beforeprint', speech.stop);
  return {
    completed,
    open,
    /** Checks answered right at a crew check-in count as the library's checks passed for their lessons. */
    markPassed(lessonIds) {
      for (const id of lessonIds) {
        const lesson = lessons.find(item => item.id === id);
        if (lesson) completed.add(lesson);
      }
    },
    reset() {
      turn = undefined;
      completed.clear();
      input.value = '';
      transcript.replaceChildren();
      history.hidden = true;
      exchange.replaceChildren();
    },
  };
}

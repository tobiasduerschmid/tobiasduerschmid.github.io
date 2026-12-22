/**
 * Kite's talks in a place (place-model.mjs), and the answer controls of every scripted talk. A talk with a crew member
 * is the crew interview, face to face (place-crew-talk.mjs, interview-place.mjs), which shows these same controls
 * under the face.
 *
 * mountScriptedTalk(container, { lines, ctx, recorded }) → { update(), focus(), dispose() }
 *   A script, one line at a time: each line waits until the line before it is answered. A line's
 *   `answer` writes the products through `ctx.change`, as the step views do, and says when it is done. Every `save`
 *   is called as `save(products, value, voyage, { view, scenario })`, so an answer may also write the voyage (the
 *   quality sheet) and read what the student has heard:
 *     { kind: 'say', label, said?(products), opensNotebook?: pageId, save(products) }
 *                                                                               a button; once pressed, `said` is the
 *                                                                               student's line, and it may open a page
 *     { kind: 'choose' | 'pick-runs', prompt, choices | choices(products, view), value?(products), save(products, answer) }
 *                                                                               radio choices with their feedback
 *     { kind: 'write', label, placeholder, chips?(products) → [text], submitLabel, problems?(text, products) → [text],
 *       value?(products), save(products, text) }                               a field; a chip inserts at the caret
 *     { kind: 'pick-conditions', prompt, choices | choices(products, view), submitLabel, problems?(ids, products),
 *       value?(products), save(products, ids) }                                checkboxes
 *   and every answer has `done(products, view)`. A line without an answer is said, and the next one follows.
 *
 * answerControl(answer, ctx, name) → element: one line's answer control, as above.
 *
 * Feedback is a polite status message; focus moves only to the line the student's own press revealed.
 */
let talkCount = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, onClick, className) {
  const control = element('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

/** A voice button for a recorded line; the sound module loads only when there is something to play. */
function voiceFor(clip, automatic) {
  if (!clip) return null;
  const control = element('button', 'Play voice', 'voice');
  control.type = 'button';
  import('./sound.mjs').then(({ cueVoice }) => cueVoice(control, clip, automatic));
  return control;
}

function said(who, text, voice) {
  const line = element('p', '', 'place-talk-said');
  line.append(element('span', who, 'place-talk-who'), ' ', element('span', text, 'place-talk-text'));
  const item = element('li');
  item.append(line);
  if (voice) item.append(voice);
  return item;
}

// ---------------------------------------------------------------- Scripted talks

const choicesOf = (answer, state) => (typeof answer.choices === 'function' ? answer.choices(state.products, state.view) : answer.choices);

function problemsList(problems) {
  const list = element('ul');
  list.append(...problems.map(text => element('li', text)));
  return list;
}

/** One script line's answer control, as the scripted talk shows it; the face-to-face talk (interview-frame.mjs) shows it under the face. */
export function answerControl(answer, ctx, name) {
  const state = () => ctx.getState();
  const save = value => ctx.change((products, voyage) => answer.save(products, value, voyage, { view: state().view, scenario: ctx.scenario }));
  const wrap = element('div', '', 'place-talk-answer');
  if (answer.kind === 'say') {
    // What the student said, under the button, once said (also after a reload).
    const told = () => {
      if (!answer.said || wrap.querySelector('.place-talk-said')) return;
      const line = element('p', '', 'place-talk-said');
      line.append(element('span', 'You', 'place-talk-who'), ' ', element('span', answer.said(state().products), 'place-talk-text'));
      wrap.append(line);
    };
    wrap.append(button(answer.label, () => {
      save();
      told();
      if (answer.opensNotebook) ctx.notebook?.open(answer.opensNotebook);
    }));
    if (answer.done(state().products, state().view)) told();
    return wrap;
  }
  if (answer.kind === 'choose' || answer.kind === 'pick-runs') {
    const set = element('fieldset', '', 'place-talk-choices');
    set.dataset.question = name;
    set.append(element('legend', answer.prompt ?? 'Your answer'));
    const feedback = element('p', '', 'place-talk-feedback');
    feedback.setAttribute('role', 'status');
    let current = answer.value?.(state().products) ?? null;
    const choices = choicesOf(answer, state());
    const explain = () => {
      const chosen = choices.find(choice => choice.id === current?.choice);
      feedback.textContent = chosen?.feedback ?? '';
      if (chosen) feedback.dataset.correct = String(chosen.correct === true);
    };
    for (const choice of choices) {
      const label = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = name;
      input.value = choice.id;
      input.checked = current?.choice === choice.id;
      input.addEventListener('change', () => {
        current = { choice: choice.id, correct: choice.correct === true, tries: (current?.tries ?? 0) + 1 };
        explain();
        save(current);
      });
      label.append(input, element('span', choice.label));
      set.append(label);
    }
    set.append(feedback);
    explain();
    wrap.append(set);
    return wrap;
  }
  const form = element('form', '', 'place-talk-form');
  form.noValidate = true;
  const problems = element('div', '', 'place-talk-problems');
  problems.id = name + '-problems';
  problems.setAttribute('role', 'alert');
  let read;
  if (answer.kind === 'write') {
    const caption = element('label', answer.label);
    caption.htmlFor = name + '-text';
    const area = element('textarea');
    area.id = name + '-text';
    area.rows = 3;
    area.maxLength = 2000;
    area.placeholder = answer.placeholder ?? '';
    area.value = answer.value?.(state().products) ?? '';
    area.setAttribute('aria-describedby', problems.id);
    const chips = element('div', '', 'place-talk-chips');
    for (const chip of answer.chips?.(state().products) ?? []) {
      chips.append(button(chip, () => {
        const at = area.selectionStart ?? area.value.length;
        area.setRangeText(chip, at, area.selectionEnd ?? at, 'end');
        area.focus();
      }, 'place-talk-chip'));
    }
    form.append(caption, area, ...(chips.childElementCount ? [chips] : []));
    read = () => area.value;
  } else {
    const set = element('fieldset', '', 'place-talk-choices');
    set.append(element('legend', answer.prompt ?? 'Your answer'));
    const chosen = new Set(answer.value?.(state().products) ?? []);
    const boxes = choicesOf(answer, state()).map(choice => {
      const label = element('label');
      const box = element('input');
      box.type = 'checkbox';
      box.name = name;
      box.value = choice.id;
      box.checked = chosen.has(choice.id);
      label.append(box, element('span', choice.label));
      set.append(label);
      return box;
    });
    form.append(set);
    read = () => boxes.filter(box => box.checked).map(box => box.value);
  }
  const submit = element('button', answer.submitLabel ?? 'Answer', 'action');
  submit.type = 'submit';
  form.append(problems, submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = read();
    const found = answer.problems?.(value, state().products) ?? [];
    problems.replaceChildren(...(found.length ? [problemsList(found)] : []));
    if (!found.length) save(value);
  });
  wrap.append(form);
  return wrap;
}

export function mountScriptedTalk(container, { lines, ctx, recorded = () => null }) {
  const id = 'place-script-' + ++talkCount;
  const root = element('div', '', 'place-talk');
  const log = element('ol', '', 'place-talk-log');
  root.append(log);
  container.append(root);
  const people = new Map((ctx.scenario?.stakeholders ?? []).map(person => [person.id, person.name]));
  const who = speaker => people.get(speaker) ?? (speaker === 'kite' ? 'Kite' : speaker);
  let shownCount = 0;

  const lineDone = line => !line.answer || line.answer.done(ctx.getState().products, ctx.getState().view);

  function render({ fromPress }) {
    let added = null;
    while (shownCount < lines.length && (shownCount === 0 || lineDone(lines[shownCount - 1]))) {
      const line = lines[shownCount];
      const item = said(who(line.speaker), line.text, voiceFor(line.recorded ? recorded(line.id) : null, true));
      if (line.answer) item.append(answerControl(line.answer, ctx, id + '-' + line.id));
      log.append(item);
      added ??= item;
      shownCount += 1;
    }
    if (added && fromPress) {
      const text = added.querySelector('.place-talk-said');
      text.tabIndex = -1;
      text.focus();
    }
  }

  render({ fromPress: false });
  return {
    update: () => render({ fromPress: true }),
    focus: () => log.lastElementChild?.querySelector('input, textarea, button, .place-talk-said')?.focus(),
    dispose: () => root.remove(),
  };
}

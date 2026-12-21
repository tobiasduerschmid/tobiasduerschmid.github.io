/**
 * Design: the student changes where the oxygen controllers run, in Architecture Studio or with simple controls,
 * and chooses how ready the spare is. Every applied design is recognised as a named option, measured against
 * each rail cut and saved. A design that changes a part the exercise holds fixed is not measured: the room names
 * the part and offers the last recognised design back. The coach lists the tasks, offers help after a failing
 * measurement, and asks why a passing design survives.
 *
 * ctx (exercise-room.mjs, services from the flow): change(mutate), handbook.{arrive, termButton}.
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { options, recognise, startingDesign } from './exercises/dead-air-design.mjs';
import { measureAll, meetsCard } from './measure.mjs';
import { airReadout, mountAirInstrument } from './air-instrument.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';

const NARROW_SCREEN = '(max-width: 760px)';
const CUTS = [{ stimulusId: 'rail-a', label: 'Cut rail A' }, { stimulusId: 'rail-b', label: 'Cut rail B' }];
const REDUNDANCY = ['passive-redundancy', 'active-redundancy'];

let formCount = 0;

function pressed(control, on) {
  control.setAttribute('aria-pressed', String(on));
}

export function renderDesign(container, ctx) {
  const { exercise, coach, instrumentArea, studioArea } = ctx;
  const content = exercise.design;
  const products = () => ctx.getState().products.design;
  const id = 'design-' + ++formCount;
  // The design the frame last applied, and the last one the exercise recognised.
  let current = products().model ?? startingDesign();
  let lastRecognised = current;
  let fixedPart = null;
  let measurements = null;
  let cut = 'rail-a';
  let studentChanged = false;
  let helpLevel = 0;

  // Recognise, then measure, then save: the instrument and the coach read what this leaves behind.
  function assess(model, { save = true } = {}) {
    current = model;
    const { readiness } = products();
    const recognition = recognise(model, { readiness });
    fixedPart = recognition.fixedPart ?? null;
    measurements = recognition.optionId ? measureAll(model, { readiness }) : null;
    if (recognition.optionId) lastRecognised = model;
    const next = { optionId: recognition.optionId, meetsCard: Boolean(measurements && meetsCard(measurements)) };
    const changed = next.optionId !== products().optionId || next.meetsCard !== products().meetsCard
      || (recognition.optionId && JSON.stringify(model) !== JSON.stringify(products().model));
    if (!changed) return update();
    const write = () => ctx.change(all => {
      Object.assign(all.design, next);
      // Only a recognised design is kept, so a reload never reopens a design the exercise cannot measure.
      if (recognition.optionId) all.design.model = structuredClone(model);
    });
    if (save) write();
    else queueMicrotask(write);
  }

  function useDesign(model) {
    studentChanged = true;
    studio.apply(model);
    assess(model);
  }

  // ---------------------------------------------------------------- Studio frame and simple controls
  const frameArea = studioArea.querySelector('.exercise-frame');
  const studio = mountExerciseStudio(frameArea, {
    design: current,
    onApplied(model) {
      studentChanged = true;
      assess(model);
    },
    onReport(model) {
      const recognition = recognise(model, { readiness: products().readiness });
      return recognition.optionId ? meetsCard(measureAll(model, { readiness: products().readiness })) : null;
    },
  });
  studio.openView('deployment-diagram');

  const simple = element('div', '', 'design-simple');
  simple.setAttribute('role', 'group');
  simple.setAttribute('aria-labelledby', id + '-simple');
  const simpleTitle = element('h4', 'Simple controls');
  simpleTitle.id = id + '-simple';
  const optionButtons = content.simpleControls.map(({ optionId, label }) => {
    const option = options.find(item => item.id === optionId);
    const control = button(label, () => {
      if (REDUNDANCY.includes(optionId)) {
        ctx.change(all => Object.assign(all.design, { readiness: option.readiness, readinessChosen: true }));
      }
      useDesign(option.build(lastRecognised));
    });
    control.dataset.optionId = optionId;
    return control;
  });
  simple.append(simpleTitle, ...optionButtons);
  studioArea.prepend(simple);

  const simpleToggle = button('Use simple controls', () => setSimple(simpleToggle.getAttribute('aria-pressed') !== 'true'));
  function setSimple(on) {
    pressed(simpleToggle, on);
    simple.hidden = !on;
    frameArea.hidden = on;
    update();
  }

  // ---------------------------------------------------------------- Step body
  const intro = element('p', 'Change where the oxygen controllers run, so that a command still reaches the fans within 10 ticks whichever rail fails. Work in Architecture Studio, or use simple controls. The coach beside the Studio lists what to do.', 'design-intro');
  const statement = element('p', exercise.card.statement, 'card-statement');
  container.append(intro, statement, simpleToggle);

  // ---------------------------------------------------------------- Coach
  const coachParts = element('div', '', 'coach-parts');
  const taskList = element('ol', '', 'coach-tasks');
  const taskItems = content.tasks.map(task => {
    const item = element('li');
    const state = element('span', '', 'coach-task-state');
    item.append(state, ' ', element('span', task.text));
    // The Studio shows its own design-path guide, which the host cannot close yet.
    if (task === content.tasks[0]) {
      item.append(element('p', 'The Studio’s own guide at the lower left, which counts “Step … of 8”, is not part of this exercise. You can ignore it.', 'coach-aside'));
    }
    if (task.question) {
      const question = choiceQuestion({
        name: id + '-' + task.id, prompt: task.question.prompt, choices: task.question.choices,
        answer: products().spareHostAnswer, onAnswer: answer => ctx.change(all => { all.design.spareHostAnswer = answer; }),
      });
      item.append(question.element);
    }
    taskList.append(item);
    return { task, state };
  });

  const readiness = element('fieldset', '', 'exercise-question');
  readiness.append(element('legend', content.readiness.prompt));
  const readinessInputs = content.readiness.choices.map(choice => {
    const label = element('label');
    const input = element('input');
    input.type = 'radio';
    input.name = id + '-readiness';
    input.value = choice.id;
    input.addEventListener('change', () => {
      ctx.change(all => Object.assign(all.design, { readiness: choice.id, readinessChosen: true }));
      assess(current);
    });
    label.append(input, element('span', choice.label));
    readiness.append(label);
    return input;
  });
  const terms = element('p', 'Read the cards for ');
  terms.append(ctx.handbook.termButton('passive-redundancy', 'passive redundancy'), ' and ',
    ctx.handbook.termButton('active-redundancy', 'active redundancy'), '.');
  readiness.append(terms);

  const ladder = element('div', '', 'coach-ladder');
  const hint = element('p', content.stuck.hint);
  const cardLine = element('p', 'The card that names this: ');
  cardLine.append(ctx.handbook.termButton(content.stuck.card), '.');
  const showMe = button(content.stuck.showMeLabel, () => {
    const open = content.tasks.find(task => !task.done(ctx.getState().products, ctx.getState().view));
    const action = open && content.stuck.showMe[open.id];
    if (action?.applyOption) useDesign(options.find(item => item.id === action.applyOption).build(lastRecognised));
    else if (action?.focus === 'readiness') readinessInputs[0].focus();
  });
  const moreHelp = button('More help', () => { helpLevel += 1; update(); });
  ladder.append(hint, cardLine, showMe, moreHelp);

  const why = choiceQuestion({
    name: id + '-why', prompt: content.why.prompt, choices: content.why.choices,
    answer: products().why, onAnswer: answer => ctx.change(all => { all.design.why = answer; }),
  });

  // The frame opens at full size, with rail B below the first screen of the Deployment diagram.
  const railBNote = element('p', 'Rail B is below rail A: scroll the diagram down.', 'coach-note');
  coachParts.append(railBNote, taskList, readiness, ladder, why.element);
  coach.append(coachParts);

  // ---------------------------------------------------------------- Instrument
  const instrumentParts = element('div', '', 'design-instrument');
  const cuts = element('div', '', 'instrument-cuts');
  cuts.setAttribute('role', 'group');
  cuts.setAttribute('aria-label', 'Rail to cut');
  const cutButtons = CUTS.map(({ stimulusId, label }) => {
    const control = button(label, () => { cut = stimulusId; update(); });
    control.dataset.stimulusId = stimulusId;
    return control;
  });
  cuts.append(...cutButtons);
  const display = element('div');
  const instrument = mountAirInstrument(display);
  const fixedNote = element('div', '', 'design-fixed-part');
  const fixedText = element('p');
  fixedText.setAttribute('role', 'status');
  const fixedMessage = element('p');
  const restore = button('Restore my last recognised design', () => {
    if (!studio.apply(lastRecognised)) {
      fixedMessage.textContent = 'Apply or discard your edits in Studio first, then restore.';
      return;
    }
    fixedMessage.textContent = '';
    assess(lastRecognised);
  });
  fixedNote.append(fixedText, fixedMessage, restore);
  instrumentParts.append(cuts, display, fixedNote);
  instrumentArea.append(instrumentParts);

  // ---------------------------------------------------------------- Showing the products
  function update() {
    const state = ctx.getState();
    const saved = state.products.design;
    for (const { task, state: label } of taskItems) label.textContent = task.done(state.products, state.view) ? 'Done' : 'Open';
    for (const input of readinessInputs) input.checked = saved.readinessChosen && input.value === saved.readiness;
    for (const control of optionButtons) pressed(control, !fixedPart && control.dataset.optionId === saved.optionId);
    for (const control of cutButtons) pressed(control, control.dataset.stimulusId === cut);

    fixedNote.hidden = !fixedPart;
    fixedText.textContent = fixedPart ?? '';
    display.hidden = cuts.hidden = Boolean(fixedPart);
    if (measurements) instrument.show(airReadout(measurements[cut], current));

    const failing = studentChanged && !fixedPart && !saved.meetsCard;
    if (failing && helpLevel === 0) helpLevel = 1;
    ladder.hidden = !failing;
    cardLine.hidden = helpLevel < 2;
    showMe.hidden = helpLevel < 3;
    moreHelp.hidden = helpLevel >= 3;
    why.element.hidden = !saved.meetsCard;
    // Until the student acts in the frame; simple controls need no scrolling.
    railBNote.hidden = studentChanged || frameArea.hidden || saved.optionId !== 'as-found';
  }

  studioArea.hidden = false;
  setSimple(window.matchMedia(NARROW_SCREEN).matches);
  ctx.handbook.arrive(exercise.handbook.arrivals.design);
  assess(current, { save: false });

  return {
    update,
    dispose() {
      studio.dispose();
      simple.remove();
      frameArea.hidden = false;
      coachParts.remove();
      instrumentParts.remove();
    },
  };
}

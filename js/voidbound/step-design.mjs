/**
 * Design: the student first commits a plan while the Studio frame is locked and the instrument hidden. Then they
 * change the design in Architecture Studio or with simple controls, and set the coach's controls. A plan can be
 * revised; every committed plan is kept. Every applied design is recognised as a named option, measured against
 * each of the card's stimuli and saved. A design that changes a part the exercise holds fixed is not measured: the
 * room names the part and offers the last recognised design back. The coach lists the tasks, offers help after a
 * failing measurement (unless the exercise has no coach, `design.stuck === null`), asks why a passing design
 * passes, and shows the exercise's payoff moment once it has happened.
 *
 * The exercise reaches this view through ctx.entry (the contract in exercise-registry.mjs):
 * - plan: `content.design.plan` of kind 'blanks' is built here; any other kind is `entry.views.plan(container, ctx)`,
 *   which commits through `ctx.commitPlan(plan)`, may show what the committed plan gives in `ctx.planResult` (shown
 *   under "Your plan" once a plan is committed) and fills its form again in `revise(latest)` when the student
 *   chooses to revise (the shared Revise button, for every plan kind);
 * - coach controls: `content.design.controls`, valued by `entry.design.controlValues(design)` and applied by
 *   `entry.design.applyControl(design, id, value)`;
 * - simple controls: `content.design.simpleControls`, valued by `entry.design.simpleValues(design)` and applied
 *   by `entry.design.applySimple(design, id, value)`;
 * - stimuli: `content.stimuli` without `further`, measured by `entry.measuring` and shown by `entry.instrument`.
 *
 * ctx (exercise-room.mjs, services from the flow): entry, change(mutate), handbook.{arrive, termButton}, and from
 * the workspace moment(name) for the console's reveals ('plan-committed' when a plan is committed, 'studio-run'
 * after each run in the Studio), attachStudio(api) and studioMission() for the Studio's mission mode.
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';
import { BUILT_IN_PLAN_KINDS } from './exercise-kinds.mjs';

const NARROW_SCREEN = '(max-width: 760px)';

let formCount = 0;

function pressed(control, on) {
  control.setAttribute('aria-pressed', String(on));
}

/** A radio group: the legend and one labelled radio per choice. */
function radioGroup(legend, name, choices, onChange) {
  const group = element('fieldset', '', 'exercise-question');
  group.append(element('legend', legend));
  const inputs = choices.map(choice => {
    const label = element('label');
    const input = element('input');
    input.type = 'radio';
    input.name = name;
    input.value = choice.id;
    if (onChange) input.addEventListener('change', () => onChange(choice.id));
    label.append(input, element('span', choice.label));
    group.append(label);
    return input;
  });
  return { group, inputs, value: () => inputs.find(input => input.checked)?.value ?? null };
}

/**
 * The built-in plan: one radio group per blank, committed as `{ [blankId]: choiceId }`. Returns the form and an
 * update for the products.
 */
function blanksPlan(planContent, id, { plans, commit, onRevise }) {
  const form = element('form', '', 'design-plan');
  form.noValidate = true;
  form.setAttribute('aria-labelledby', id + '-plan');
  const groups = planContent.blanks.map(blank => ({ blank, ...radioGroup(blank.legend, id + '-plan-' + blank.id, blank.choices) }));
  const submit = element('button', planContent.commitLabel, 'action');
  submit.type = 'submit';
  const status = element('p', '', 'exercise-feedback');
  status.setAttribute('role', 'status');
  form.append(element('p', planContent.intro), ...groups.map(item => item.group), submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const plan = Object.fromEntries(groups.map(item => [item.blank.id, item.value()]));
    if (Object.values(plan).some(value => !value)) {
      status.textContent = planContent.missing;
      return;
    }
    status.textContent = planContent.committed;
    commit(plan);
  });
  return {
    form, status,
    revise() {
      const latest = plans().at(-1);
      for (const { blank, inputs } of groups) for (const input of inputs) input.checked = input.value === latest[blank.id];
      status.textContent = '';
      onRevise();
      groups[0].inputs.find(input => input.checked)?.focus();
    },
  };
}

export function renderDesign(container, ctx) {
  const { exercise, entry, coach, instrumentArea, studioArea } = ctx;
  const content = exercise.design;
  const products = () => ctx.getState().products.design;
  const id = 'design-' + ++formCount;
  const stimuli = exercise.stimuli.filter(stimulus => !stimulus.further);
  // The design the frame last applied, and the last one the exercise recognised.
  let current = products().model ?? entry.design.startingDesign();
  let lastRecognised = current;
  let fixedPart = null;
  let measurements = null;
  let stimulusId = stimuli[0].id;
  let studentChanged = false;
  let helpLevel = 0;

  const plans = () => products().plans ?? [];
  const committed = () => plans().length > 0;
  let revising = false;

  // A stimulus the instrument shows for a recognised design, once the plan is committed, is a run the student made.
  const ranAlready = (all, run) => (all.design.runs ?? []).some(item => item.optionId === run.optionId && item.stimulusId === run.stimulusId);
  function noteRun(all) {
    const run = { optionId: all.design.optionId, stimulusId };
    if (!run.optionId || !all.design.plans?.length || ranAlready(all, run)) return;
    all.design.runs = [...(all.design.runs ?? []), run];
  }

  const measuresCard = model => entry.measuring.meetsCard(entry.measuring.measureAll(model));

  // Recognise, then measure, then save: the instrument and the coach read what this leaves behind.
  function assess(model, { save = true } = {}) {
    current = model;
    const recognition = entry.design.recognise(model);
    fixedPart = recognition.fixedPart ?? null;
    measurements = recognition.optionId ? entry.measuring.measureAll(model) : null;
    if (recognition.optionId) lastRecognised = model;
    const next = { optionId: recognition.optionId, meetsCard: Boolean(measurements && entry.measuring.meetsCard(measurements)) };
    // The design itself holds each coach control's value.
    if (recognition.optionId) next.controls = entry.design.controlValues(model);
    const changed = next.optionId !== products().optionId || next.meetsCard !== products().meetsCard
      || (next.controls && JSON.stringify(next.controls) !== JSON.stringify(products().controls))
      || (recognition.optionId && JSON.stringify(model) !== JSON.stringify(products().model));
    if (!changed) return update();
    const write = () => ctx.change(all => {
      Object.assign(all.design, next);
      // Only a recognised design is kept, so a reload never reopens a design the exercise cannot measure.
      if (recognition.optionId) all.design.model = structuredClone(model);
      noteRun(all);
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
    mission: ctx.studioMission?.(),
    onConnect: api => ctx.attachStudio?.(api),
    onApplied(model) {
      studentChanged = true;
      assess(model);
    },
    onReport(model) {
      queueMicrotask(() => ctx.moment?.('studio-run'));
      return committed() && entry.design.recognise(model).optionId ? measuresCard(model) : null;
    },
  });
  if (exercise.studio?.startView) studio.openView(exercise.studio.startView);

  const simple = element('div', '', 'design-simple');
  simple.setAttribute('role', 'group');
  simple.setAttribute('aria-labelledby', id + '-simple');
  const simpleTitle = element('h4', 'Simple controls');
  simpleTitle.id = id + '-simple';
  // One radio group per simple control: a choice applies the same design the Studio would, in one step.
  const simpleInputs = content.simpleControls.map(control => {
    const { group, inputs } = radioGroup(control.legend, id + '-' + control.id + '-simple', control.choices,
      value => useDesign(entry.design.applySimple(lastRecognised, control.id, value)));
    simple.append(group);
    return { control: control.id, inputs };
  });
  simple.prepend(simpleTitle);
  studioArea.prepend(simple);

  const simpleToggle = button('Use simple controls', () => setSimple(simpleToggle.getAttribute('aria-pressed') !== 'true'));
  // An exercise without simple controls keeps the Studio frame, and its coach controls change the design.
  const hasSimple = content.simpleControls.length > 0;
  function setSimple(on) {
    on &&= hasSimple;
    pressed(simpleToggle, on);
    frameArea.hidden = on;
    update();
  }

  // ---------------------------------------------------------------- Step body
  const intro = element('p', exercise.words.designIntro, 'design-intro');
  const statement = element('p', exercise.card.statement, 'card-statement');
  container.append(intro, statement, simpleToggle);

  // ---------------------------------------------------------------- The plan, before anything reacts
  const planContent = content.plan;
  const planTitle = element('h4', planContent.title);
  planTitle.id = id + '-plan';
  function commitPlan(plan) {
    const latest = plans().at(-1);
    revising = false;
    if (latest && JSON.stringify(latest) === JSON.stringify(plan)) return update();
    ctx.change(all => {
      all.design.plans = [...(all.design.plans ?? []), plan];
      noteRun(all);
    });
    ctx.moment?.('plan-committed');
  }
  const builtInPlan = BUILT_IN_PLAN_KINDS.includes(planContent.kind);
  const planView = builtInPlan
    ? blanksPlan(planContent, id, { plans, commit: commitPlan, onRevise: () => { revising = true; update(); } })
    : null;
  const planArea = element('div', '', 'design-plan-area');
  const planShown = element('div', '', 'design-plan-shown');
  const planLine = element('p');
  const firstPlanLine = element('p', '', 'coach-aside');
  // What a plan of the exercise's own kind gives once committed, under the plan it came from.
  const planResult = element('div', '', 'design-plan-result');
  const customPlan = builtInPlan ? null : entry.views.plan(planArea, { ...ctx, commitPlan, planResult });
  if (planView) planArea.append(planView.form);
  const revise = button(planContent.reviseLabel, () => {
    if (planView) return planView.revise();
    revising = true;
    update();
    customPlan.revise?.(plans().at(-1));
  });
  planShown.append(planLine, firstPlanLine, planResult, revise);

  // ---------------------------------------------------------------- Coach
  const coachParts = element('div', '', 'coach-parts');
  const taskList = element('ol', '', 'coach-tasks');
  const taskItems = content.tasks.map(task => {
    const item = element('li');
    const state = element('span', '', 'coach-task-state');
    item.append(state, ' ', element('span', task.text));
    // The Studio shows its own design-path guide, which the host cannot close yet.
    if (task.aside) item.append(element('p', task.aside, 'coach-aside'));
    if (task === content.tasks[0] && exercise.words.studioGuide) item.append(element('p', exercise.words.studioGuide, 'coach-aside'));
    taskList.append(item);
    return { task, state };
  });

  // Each coach control applies the real design to the frame; the design then holds the control's value.
  const controls = (content.controls ?? []).map(control => {
    const { group, inputs } = radioGroup(control.prompt, id + '-' + control.id, control.choices, value => {
      ctx.change(all => { all.design.controlsChosen = [...new Set([...all.design.controlsChosen, control.id])]; });
      useDesign(entry.design.applyControl(lastRecognised, control.id, value));
    });
    if (control.cards?.length) {
      const terms = element('p', 'Read the cards for ');
      control.cards.forEach((card, index) => {
        if (index) terms.append(index === control.cards.length - 1 ? ' and ' : ', ');
        terms.append(ctx.handbook.termButton(card.card, card.text));
      });
      terms.append('.');
      group.append(terms);
    }
    return { control, group, inputs };
  });

  // Help after a failing run, in three levels. An exercise without a coach has none.
  const { stuck } = content;
  const ladder = element('div', '', 'coach-ladder');
  const hint = element('p', stuck?.hint ?? '');
  const cardLine = element('p', 'The card that names this: ');
  if (stuck) cardLine.append(ctx.handbook.termButton(stuck.card), '.');
  const showMe = button(stuck?.showMeLabel ?? '', () => {
    const open = content.tasks.find(task => !task.done(ctx.getState().products, ctx.getState().view));
    const action = open && stuck.showMe[open.id];
    if (action?.applyOption) useDesign(entry.design.options.find(item => item.id === action.applyOption).build(entry.design.startingDesign()));
    else if (action?.focusControl) controls.find(item => item.control.id === action.focusControl)?.inputs[0].focus();
  });
  const moreHelp = button('More help', () => { helpLevel += 1; update(); });
  ladder.append(hint, cardLine, showMe, moreHelp);

  const why = choiceQuestion({
    name: id + '-why', prompt: content.why.prompt, choices: content.why.choices,
    answer: products().why, onAnswer: answer => ctx.change(all => { all.design.why = answer; }),
  });

  // The exercise's story moment after a passing run, in the speaker's words.
  const payoff = element('div', '', 'design-payoff');
  if (exercise.payoff) {
    const quote = element('blockquote');
    quote.append(element('p', '“' + exercise.payoff.text + '”'), element('cite', exercise.payoff.speaker));
    payoff.append(quote);
  }

  // Notes beside the tasks, shown until the student acts in the frame; simple controls need none of them.
  const notes = (content.notes ?? []).map(note => ({ note, line: element('p', note.text, 'coach-note') }));
  const afterPlan = element('div', '', 'coach-after-plan');
  afterPlan.append(...notes.map(item => item.line), taskList, ...controls.map(item => item.group), ...(stuck ? [ladder] : []),
    why.element, payoff);
  // The plan's status stays in view after the form hides, so the student hears that the plan was committed.
  coachParts.append(planTitle, planShown, planArea, ...(planView ? [planView.status] : []), afterPlan);
  coach.append(coachParts);

  // ---------------------------------------------------------------- Instrument
  const instrumentParts = element('div', '', 'design-instrument');
  const stimulusGroup = element('div', '', 'instrument-cuts');
  stimulusGroup.setAttribute('role', 'group');
  stimulusGroup.setAttribute('aria-label', exercise.words.stimulusGroupLabel ?? 'Stimulus to run');
  const stimulusButtons = stimuli.map(stimulus => {
    const control = button(stimulus.label, () => {
      stimulusId = stimulus.id;
      if (products().optionId && committed()) ctx.change(noteRun);
      else update();
    });
    control.dataset.stimulusId = stimulus.id;
    return control;
  });
  stimulusGroup.append(...stimulusButtons);
  const display = element('div');
  const instrument = entry.instrument.mount(display);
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
  instrumentParts.append(stimulusGroup, display, fixedNote);
  instrumentArea.append(instrumentParts);

  // ---------------------------------------------------------------- Showing the products
  function update() {
    const state = ctx.getState();
    const saved = state.products.design;
    // Before the plan is committed nothing reacts: the frame is locked, and no result or control is shown.
    const open = committed();
    studio.setLocked(!open);
    planArea.hidden = open && !revising;
    planShown.hidden = !open;
    revise.hidden = revising;
    customPlan?.update?.();
    if (open) {
      planLine.textContent = 'Your plan: ' + planContent.sentence(plans().at(-1));
      firstPlanLine.textContent = plans().length > 1 ? 'Your first plan, kept on record: ' + planContent.sentence(plans()[0]) : '';
      firstPlanLine.hidden = plans().length < 2;
    }
    afterPlan.hidden = !open;
    instrumentParts.hidden = !open;
    instrumentArea.hidden = !open;
    simpleToggle.hidden = !open || !hasSimple;
    if (!open) simple.hidden = true;
    else simple.hidden = simpleToggle.getAttribute('aria-pressed') !== 'true';
    for (const { task, state: label } of taskItems) label.textContent = task.done(state.products, state.view) ? 'Done' : 'Open';
    for (const { control, inputs } of controls) {
      for (const input of inputs) input.checked = saved.controlsChosen.includes(control.id) && input.value === saved.controls[control.id];
    }
    const values = entry.design.simpleValues(lastRecognised);
    for (const { control, inputs } of simpleInputs) for (const input of inputs) input.checked = input.value === values[control];
    for (const control of stimulusButtons) pressed(control, control.dataset.stimulusId === stimulusId);

    fixedNote.hidden = !fixedPart;
    fixedText.textContent = fixedPart ?? '';
    display.hidden = stimulusGroup.hidden = Boolean(fixedPart);
    if (measurements) instrument.show(entry.instrument.readout(measurements[stimulusId], current));

    const failing = studentChanged && !fixedPart && !saved.meetsCard;
    if (failing && helpLevel === 0) helpLevel = 1;
    ladder.hidden = !failing;
    cardLine.hidden = helpLevel < 2;
    showMe.hidden = helpLevel < 3;
    moreHelp.hidden = helpLevel >= 3;
    // A plan that already said why the design passes is not asked again.
    why.element.hidden = !saved.meetsCard || Boolean(planContent.saysWhy?.(plans().at(-1)));
    payoff.hidden = !exercise.payoff?.shownWhen(state.products);
    // Until the student acts in the frame; simple controls need no scrolling.
    for (const { note, line } of notes) line.hidden = studentChanged || frameArea.hidden || !note.shown(state.products);
  }

  studioArea.hidden = false;
  setSimple(window.matchMedia(NARROW_SCREEN).matches);
  ctx.handbook.arrive(exercise.handbook.arrivals.design);
  assess(current, { save: false });

  return {
    update,
    dispose() {
      customPlan?.dispose?.();
      studio.dispose();
      simple.remove();
      frameArea.hidden = false;
      coachParts.remove();
      instrumentParts.remove();
      instrumentArea.hidden = false;
    },
  };
}

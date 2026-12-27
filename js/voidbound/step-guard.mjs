/**
 * Guard: Kite builds the student's decision with one change (`entry.design.kitePatch`). Students choose a
 * test and a prediction. Weak tests leave the critical run hidden until a student challenges the right promise.
 * The earlier guided version of Guard also asks the student to name a line in the decision record.
 *
 * Every text comes from `content.guard`, built from one `words` object, `entry.guardWords(design, controls)`. A check
 * runs `check.run(design, entry, controls) → boolean` when it has one, and otherwise measures its `stimulusId`, or
 * each of its `stimulusIds`, against the card.
 *
 * ctx (exercise-room.mjs, services from the flow): entry, change(mutate).
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { recordLines } from './decision-record.mjs';
import { pythonDiff } from './patch.mjs';
import { cueVoice } from './sound.mjs';
import { kiteClip, kiteVoiced } from './kite-clips.mjs';
import { runCheck } from './guard-check.mjs';

let formCount = 0;

// The patch as Python, beside the student's design, opened on request.
function comparison(label, before, after, unavailable) {
  const details = element('details', '', 'guard-compare');
  details.append(element('summary', label));
  details.addEventListener('toggle', async () => {
    if (!details.open || details.querySelector('pre')) return;
    const view = element('pre', '', 'review-source');
    view.tabIndex = 0;
    view.setAttribute('role', 'region');
    view.setAttribute('aria-label', label);
    details.append(element('p', 'A minus sign marks a removal. A plus sign marks an addition.'), view);
    try {
      const diff = await pythonDiff(before, after);
      for (const line of diff.trimEnd().split('\n')) {
        const kind = line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : '';
        view.append(element('span', line || ' ', kind));
      }
    } catch {
      view.textContent = unavailable;
    }
  });
  return details;
}

// A line without a recording yet is shown as text only, with no voice control that could not play.
function kiteMessage(text, recorded = true) {
  const channel = element('div', '', 'kite-channel');
  const line = element('div');
  line.append(element('strong', 'Kite · Coding agent'));
  if (recorded) {
    const audio = element('button', 'Play voice', 'voice');
    line.append(audio);
    cueVoice(audio, kiteClip(text));
  }
  line.append(element('p', text));
  channel.append(line);
  return channel;
}

export { runCheck };

export function renderGuard(container, ctx) {
  const { exercise, entry } = ctx;
  const { guard } = exercise;
  const state = () => ctx.getState().products;
  const design = state().design.model;
  const { controls } = state().design;
  const record = state().decide.record;
  const patch = entry.design.kitePatch(design, controls);
  const words = entry.guardWords(design, controls);
  const checks = guard.checks(words, state());
  const rightCheck = checks.find(check => check.right);
  const id = 'guard-' + ++formCount;

  const kite = kiteMessage(guard.patchText(words), kiteVoiced(guard.patchText(words)));
  const compare = comparison('Compare Kite’s patch to your design', design, patch.design, guard.diffUnavailable);

  const lines = recordLines(record, exercise);
  const brokenLine = guard.brokenLine && choiceQuestion({
    name: id + '-line', prompt: guard.brokenLine.prompt,
    choices: lines.map(line => ({
      id: line.id, label: `${line.label}: ${line.text}`,
      feedback: guard.brokenLine.feedback[line.id], correct: line.id === guard.brokenLine.correct,
    })),
    answer: state().guard.brokenLine,
    onAnswer: answer => ctx.change(all => { all.guard.brokenLine = answer; }),
  });

  const checkGroup = element('div', '', 'test-options');
  checkGroup.setAttribute('role', 'group');
  checkGroup.setAttribute('aria-labelledby', id + '-checks');
  // Kite's question stands directly above the checks that answer it.
  const question = typeof guard.checkQuestion === 'function' ? guard.checkQuestion(state()) : guard.checkQuestion;
  const checkTitle = kiteMessage(question, kiteVoiced(question));
  checkTitle.querySelector('p').id = id + '-checks';
  const checkButtons = checks.map(check => {
    const label = check.prediction ? check.label + '. ' + check.prediction : check.label;
    const control = button(label, () => choose(check));
    control.dataset.checkId = check.id;
    control.setAttribute('aria-pressed', 'false');
    return control;
  });
  checkGroup.append(...checkButtons);

  const outcome = element('div', '', 'test-evidence');
  outcome.setAttribute('role', 'status');
  const instrumentArea = element('section', '', 'guard-instrument');
  instrumentArea.setAttribute('aria-label', entry.instrument.label + ' for the check');
  const instrument = entry.instrument.mount(instrumentArea);
  const repair = button(guard.repairLabel, repairPatch, 'action');
  const correction = element('div', '', 'guard-correction');

  const promise = element('p', 'From your decision record — ' + record.decision);
  container.append(kite, compare);
  if (brokenLine) container.append(brokenLine.element);
  container.append(checkTitle, checkGroup, outcome, promise, instrumentArea, repair, correction);

  const replayOn = (model, stimulusId) =>
    instrument.replay(entry.instrument.readout(entry.measuring.measure(model, { stimulusId, ...controls }), model));
  const missed = guard.missedStimulus(words);

  // What the outcome area says after a check, drawn again on reload from the saved runs.
  function describe({ checkId, passed }) {
    if (checkId === rightCheck.id && passed) return;
    if (passed) {
      outcome.replaceChildren(element('p', guard.weakPassed(words, checks.find(check => check.id === checkId))), element('p', guard.chooseAnother));
      outcome.dataset.passed = 'true';
      if (!brokenLine) return;
    } else {
      outcome.replaceChildren(element('p', guard.rightFailed(words)));
      outcome.dataset.passed = 'false';
    }
    replayOn(patch.design, missed);
  }

  function choose(check) {
    const passed = runCheck(entry, check, patch.design, controls);
    ctx.change(all => { all.guard.checks = [...all.guard.checks, { checkId: check.id, passed }]; });
    describe({ checkId: check.id, passed });
  }

  function repairPatch() {
    const passed = runCheck(entry, rightCheck, design, controls);
    ctx.change(all => {
      all.guard.checks = [...all.guard.checks, { checkId: rightCheck.id, passed }];
      all.guard.done = passed;
    });
    replayOn(design, missed);
    if (passed) {
      correction.tabIndex = -1;
      correction.focus();
    }
  }

  function update() {
    const saved = state().guard;
    const named = !brokenLine || saved.brokenLine?.correct === true;
    const runs = saved.checks;
    const repaired = runs.some(run => run.checkId === rightCheck.id && run.passed);
    const caught = runs.some(run => run.checkId === rightCheck.id && !run.passed);
    checkTitle.hidden = checkGroup.hidden = !named;
    for (const control of checkButtons) {
      control.disabled = repaired;
      control.setAttribute('aria-pressed', String(control.dataset.checkId === runs.at(-1)?.checkId));
    }
    outcome.hidden = !named || !runs.length;
    promise.hidden = Boolean(brokenLine) || !caught;
    instrumentArea.hidden = brokenLine ? !runs.length : !caught || (runs.at(-1)?.passed && !repaired);
    repair.hidden = !caught || repaired;
    correction.hidden = !repaired;
    if (repaired && !correction.childElementCount) {
      correction.append(kiteMessage(guard.correction(words), kiteVoiced(guard.correction(words))));
      outcome.replaceChildren(element('p', guard.repairPassed(words)));
      outcome.dataset.passed = 'true';
    }
  }

  const last = state().guard.checks.at(-1);
  if (last) describe(last);
  if (last?.checkId === rightCheck.id && last.passed) replayOn(design, missed);
  update();
  return { update, dispose() {} };
}

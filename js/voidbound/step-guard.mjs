/**
 * Guard: Kite builds the student's decision with one change, the spare started on the primary's rail. The student
 * names the line of their decision record the patch breaks, then chooses a check. A weak check passes and the
 * instrument replays the stimulus it missed; the right check fails, and Kite repairs the patch. Every check run
 * is kept as `{ checkId, passed }`, so more than one try stays visible.
 *
 * ctx (exercise-room.mjs, services from the flow): change(mutate).
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { kitePatch } from './exercises/dead-air-design.mjs';
import { measure, measureAll, meetsCard } from './measure.mjs';
import { airReadout, mountAirInstrument } from './air-instrument.mjs';
import { recordLines } from './decision-record.mjs';
import { pythonDiff } from './patch.mjs';
import { cueVoice } from './sound.mjs';
import { kiteClip } from './kite-clips.mjs';

const CARD_LIMIT_TICKS = 10;
const railId = rail => 'rail-' + rail.toLowerCase();

let formCount = 0;

// The patch as Python, beside the student's design, opened on request.
function comparison(label, before, after) {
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
      view.textContent = 'The Python preview is unavailable. Compare the spare’s Assigned host in Studio’s Deployment view.';
    }
  });
  return details;
}

function kiteMessage(text) {
  const channel = element('div', '', 'kite-channel');
  const line = element('div');
  const audio = element('button', 'Play voice', 'voice');
  line.append(element('strong', 'Kite · Coding agent'), audio, element('p', text));
  channel.append(line);
  cueVoice(audio, kiteClip(text));
  return channel;
}

/** Whether a check passes on `design`: every stimulus it runs brings a command within the card's limit. */
function runCheck(check, design, readiness) {
  if (check.stimulusIds) return meetsCard(measureAll(design, { readiness }));
  const { commandDelayTicks } = measure(design, { stimulusId: check.stimulusId, readiness });
  return commandDelayTicks !== null && commandDelayTicks <= CARD_LIMIT_TICKS;
}

export function renderGuard(container, ctx) {
  const { exercise } = ctx;
  const { guard } = exercise;
  const state = () => ctx.getState().products;
  const design = state().design.model;
  const { readiness } = state().design;
  const record = state().decide.record;
  const patch = kitePatch(design);
  const checks = guard.checks(patch);
  const id = 'guard-' + ++formCount;

  const kite = kiteMessage(guard.patchText({ ...patch, readiness }));
  const compare = comparison('Compare Kite’s patch to your design', design, patch.design);

  const lines = recordLines(record, exercise);
  const brokenLine = choiceQuestion({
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
  const checkTitle = kiteMessage(guard.checkQuestion);
  checkTitle.querySelector('p').id = id + '-checks';
  const checkButtons = checks.map(check => {
    const control = button(check.label, () => choose(check));
    control.dataset.checkId = check.id;
    control.setAttribute('aria-pressed', 'false');
    return control;
  });
  checkGroup.append(...checkButtons);

  const outcome = element('div', '', 'test-evidence');
  outcome.setAttribute('role', 'status');
  const instrumentArea = element('section', '', 'guard-instrument');
  instrumentArea.setAttribute('aria-label', 'Air instrument for the check');
  const instrument = mountAirInstrument(instrumentArea);
  const repair = button(guard.repairLabel, repairPatch, 'action');
  const correction = element('div', '', 'guard-correction');

  container.append(kite, compare, brokenLine.element, checkTitle, checkGroup, outcome, instrumentArea, repair, correction);

  const replayOn = (model, stimulusId) => instrument.replay(airReadout(measure(model, { stimulusId, readiness }), model));
  const missed = railId(patch.sharedRail);

  // What the outcome area says after a check, drawn again on reload from the saved runs.
  function describe({ checkId, passed }) {
    if (checkId === 'each-rail' && passed) return;
    if (passed) {
      outcome.replaceChildren(element('p', guard.weakPassed(patch)), element('p', guard.chooseAnother));
      outcome.dataset.passed = 'true';
    } else {
      outcome.replaceChildren(element('p', guard.rightFailed(patch)));
      outcome.dataset.passed = 'false';
    }
    replayOn(patch.design, missed);
  }

  function choose(check) {
    const passed = runCheck(check, patch.design, readiness);
    for (const control of checkButtons) control.setAttribute('aria-pressed', String(control.dataset.checkId === check.id));
    ctx.change(all => { all.guard.checks = [...all.guard.checks, { checkId: check.id, passed }]; });
    describe({ checkId: check.id, passed });
  }

  function correctionText() {
    const delays = Object.values(measureAll(design, { readiness })).map(item => item.commandDelayTicks);
    return guard.correction({ otherRail: patch.otherRail, gap: Math.max(...delays), readiness });
  }

  function repairPatch() {
    const passed = runCheck(checks.find(check => check.right), design, readiness);
    ctx.change(all => {
      all.guard.checks = [...all.guard.checks, { checkId: 'each-rail', passed }];
      all.guard.done = passed;
    });
    replayOn(design, missed);
  }

  function update() {
    const saved = state().guard;
    const named = saved.brokenLine?.correct === true;
    const runs = saved.checks;
    const repaired = runs.some(run => run.checkId === 'each-rail' && run.passed);
    const caught = runs.some(run => run.checkId === 'each-rail' && !run.passed);
    checkTitle.hidden = checkGroup.hidden = !named;
    for (const control of checkButtons) control.disabled = repaired;
    outcome.hidden = !named || !runs.length;
    instrumentArea.hidden = !runs.length;
    repair.hidden = !caught || repaired;
    correction.hidden = !repaired;
    if (repaired && !correction.childElementCount) {
      correction.append(kiteMessage(correctionText()));
      outcome.replaceChildren(element('p', 'Kite’s repair passed: each rail cut in turn brought a command within 10 ticks.'));
      outcome.dataset.passed = 'true';
    }
  }

  const last = state().guard.checks.at(-1);
  if (last) describe(last);
  if (last?.checkId === 'each-rail' && last.passed) replayOn(design, missed);
  update();
  return { update, dispose() {} };
}

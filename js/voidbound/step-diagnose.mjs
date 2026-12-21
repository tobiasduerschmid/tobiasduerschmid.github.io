/**
 * Diagnose: predict, run the design as found against the rail A failure on
 * the air instrument, then name the loop part it took out and the blocker.
 * The prediction's feedback waits for the run. When the step is done, the
 * card that names what the student just watched arrives and opens in place.
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';
import { startingDesign } from './exercises/dead-air-design.mjs';
import { measure } from './measure.mjs';
import { airReadout, mountAirInstrument } from './air-instrument.mjs';

const brokenRun = () => {
  const design = startingDesign();
  return airReadout(measure(design, { stimulusId: 'rail-a', readiness: 'passive' }), design);
};

export function renderDiagnose(container, ctx) {
  const { diagnose, handbook: arrivals } = ctx.exercise;
  const products = () => ctx.getState().products.diagnose;
  const done = () => ctx.exercise.steps.find(step => step.id === 'diagnose').done(ctx.getState().products, ctx.getState().view);
  const save = field => answer => ctx.change(all => { all.diagnose[field] = answer; });

  const prediction = choiceQuestion({
    name: 'diagnose-prediction', prompt: diagnose.prediction.prompt, choices: diagnose.prediction.choices,
    answer: products().prediction, onAnswer: save('prediction'), showFeedback: products().ranBroken,
  });
  const run = button(diagnose.runLabel, () => {
    if (shown) return replay();
    ctx.change(all => { all.diagnose.ranBroken = true; });
    showRun();
  }, 'action');
  const instrument = element('section', '', 'exercise-run');
  instrument.setAttribute('aria-label', 'Rail A failure, design as found');

  const loopIntro = element('p', 'Cabin air is a ');
  loopIntro.append(ctx.handbook.termButton('process-control', 'process-control loop'),
    ': a sensor measures the air, a controller decides, an actuator acts, and the cabin air changes.');
  const loopPart = choiceQuestion({
    name: 'diagnose-loop', prompt: diagnose.loopPart.prompt, choices: diagnose.loopPart.choices,
    answer: products().loopPart, onAnswer: save('loopPart'),
  });
  const blocker = choiceQuestion({
    name: 'diagnose-blocker', prompt: diagnose.blocker.prompt, choices: diagnose.blocker.choices,
    answer: products().blocker, onAnswer: save('blocker'),
  });
  const named = element('p', 'What you watched has a name: ', 'exercise-named');
  const [cardId] = arrivals.arrivals.afterDiagnose;
  const nameButton = ctx.handbook.termButton(cardId);
  named.append(nameButton, '.');

  let shown = false;
  let readout;
  let gauge;
  // After the first run the button only replays it, so it steps back from being the primary action.
  function replay() {
    gauge.replay(readout);
  }
  function showRun() {
    if (shown) return;
    shown = true;
    readout = brokenRun();
    gauge = mountAirInstrument(instrument);
    gauge.show(readout);
    run.textContent = 'Run it again';
    run.classList.remove('action');
    prediction.reveal();
    ctx.handbook.introduce(arrivals.arrivals.diagnoseLoop);
    for (const part of [instrument, loopIntro, loopPart.element, blocker.element]) part.hidden = false;
  }

  let arrived = done();
  function update() {
    run.hidden = products().prediction === null;
    if (products().ranBroken) showRun();
    named.hidden = !done();
    if (done() && !arrived) {
      arrived = true;
      ctx.handbook.arrive([cardId]);
      // The card opens beside its name; focus stays on the answer just chosen.
      ctx.handbook.showPopover(nameButton);
    }
  }

  for (const part of [instrument, loopIntro, loopPart.element, blocker.element]) part.hidden = true;
  container.append(prediction.element, run, instrument, loopIntro, loopPart.element, blocker.element, named);
  update();
  return { update, dispose() {} };
}

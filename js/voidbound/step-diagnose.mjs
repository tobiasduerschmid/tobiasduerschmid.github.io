/**
 * Diagnose: predict, run the design as found against the stimulus that broke it on the exercise's instrument, then
 * answer the exercise's questions in order, the last naming the blocker. The prediction's feedback waits for the
 * run. When the step is done, the card that names what the student just watched arrives and opens in place.
 *
 * Reads `content.diagnose` ({ prediction, run: { id, label, stimulusId, optionId, regionLabel }, questions }) and
 * reaches the design, the measuring and the instrument through `ctx.entry`. Answers are saved in
 * `products.diagnose.questions[questionId]`.
 */
import { element, button } from './console.mjs';
import { choiceQuestion } from './choice-question.mjs';

/** A question's lead-in: strings, and `{ card, text }` parts that open a handbook card. */
function inlineText(parts, handbook) {
  const line = element('p');
  line.append(...parts.map(part => typeof part === 'string' ? part : handbook.termButton(part.card, part.text)));
  return line;
}

export function renderDiagnose(container, ctx) {
  const { entry, exercise } = ctx;
  const { diagnose, handbook: arrivals } = exercise;
  const products = () => ctx.getState().products.diagnose;
  const done = () => exercise.steps.find(step => step.id === 'diagnose').done(ctx.getState().products, ctx.getState().view);

  const brokenRun = () => {
    const design = entry.design.startingDesign();
    return entry.instrument.readout(entry.measuring.measure(design, { stimulusId: diagnose.run.stimulusId }), design);
  };

  const prediction = choiceQuestion({
    name: 'diagnose-prediction', prompt: diagnose.prediction.prompt, choices: diagnose.prediction.choices,
    answer: products().prediction, onAnswer: answer => ctx.change(all => { all.diagnose.prediction = answer; }),
    showFeedback: products().ranBroken,
  });
  const run = button(diagnose.run.label, () => {
    if (shown) return replay();
    ctx.change(all => { all.diagnose.ranBroken = true; });
    showRun();
  }, 'action');
  const instrument = element('section', '', 'exercise-run');
  instrument.setAttribute('aria-label', diagnose.run.regionLabel);

  // Each question with its lead-in, shown once the run has been seen.
  const questions = diagnose.questions.map(question => {
    const asked = choiceQuestion({
      name: 'diagnose-' + question.id, prompt: question.prompt, choices: question.choices,
      answer: products().questions[question.id] ?? null,
      onAnswer: answer => ctx.change(all => { all.diagnose.questions = { ...all.diagnose.questions, [question.id]: answer }; }),
    });
    return [...(question.intro ? [inlineText(question.intro, ctx.handbook)] : []), asked.element];
  }).flat();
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
    gauge = entry.instrument.mount(instrument);
    gauge.show(readout);
    run.textContent = 'Run it again';
    run.classList.remove('action');
    prediction.reveal();
    ctx.handbook.introduce(arrivals.arrivals.diagnoseLoop ?? []);
    for (const part of [instrument, ...questions]) part.hidden = false;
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

  for (const part of [instrument, ...questions]) part.hidden = true;
  container.append(element('p', exercise.words.diagnoseIntro), prediction.element, run, instrument, ...questions, named);
  update();
  return { update, dispose() {} };
}

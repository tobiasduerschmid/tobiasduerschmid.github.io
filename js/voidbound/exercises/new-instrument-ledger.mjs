// A New Instrument Before Dawn's ledger (design section 23): in the order a student meets them, every line on screen,
// from Mara's check-ins through the interview, the five steps, the coach and the feedback, and what each moment adds
// to what the student knows. It carries Dead Air's ledger: every term and fact that ledger holds is held here from
// the start. scripts/tests/stargazer-ledger.test.js walks it once the exercise is registered;
// scripts/tests/stargazer-new-instrument.test.js walks it now.
//
// The path is the guided one: every interview turn asked, Sophia first, then Mara, then the captain; the student
// commits a plan for pipes and filters, builds it with the coach's control, then tries the shared repository too.
// Hint texts shown only after a failing run are walked at the end of Design, where they can first appear.
import { newInstrument, newInstrumentScenario } from './new-instrument.mjs';
import { options, startingDesign } from './new-instrument-design.mjs';
import { entry } from './new-instrument-entry.mjs';
import { crewScenario } from '../crew-dialogue.mjs';
import { textRefs } from '../student-ledger.mjs';
import { lessons } from '../library-lessons.mjs';
import { changeReadout, LAYERS, MARK_WORDS } from '../change-readout.mjs';
import { ASSUMPTIONS } from '../change-instrument.mjs';
import { measure } from '../measure-change.mjs';
import { interviewLabels } from '../exercise-flow.mjs';
import { qualityTable } from '../quality-table.mjs';
import { draftRecord, recordLines, runChoices } from '../decision-record.mjs';
import { emptyProducts } from '../voyage-save.mjs';

const content = newInstrument;

/** Words a line may use only once the moment `by` has introduced them. Dead Air's words are carried. */
export const vocabulary = [
  { id: 'heat-camera', pattern: /\bheat camera\b/i, by: 'bridge' },
  { id: 'analysis', pattern: /\banalysis\b/i, by: 'listen-intro' },
  { id: 'replay', pattern: /\breplay/i, by: 'a-replay-same' },
  { id: 'raw-format', pattern: /\braw format\b/i, by: 'a-heat-connect' },
  { id: 'module', pattern: /\bmodules?\b/i, by: 'measure-intro' },
  { id: 'public-contract', pattern: /\bcontracts?\b/i, by: 'measure-intro' },
  { id: 'module-rule', pattern: /\bmodule rules?\b/i, by: 'measure-intro' },
  { id: 'modifiability', pattern: /\bmodifiab/i, by: 'quality-q' },
  { id: 'pipeline', pattern: /\bpipeline\b/i, by: 'diagnose-intro' },
  { id: 'filter', pattern: /\bfilters?\b/i, by: 'diagnose-intro' },
  { id: 'pipe', pattern: /\bpipes?\b/i, by: 'diagnose-intro' },
  { id: 'pulse', pattern: /\bpulses?\b/i, by: 'diagnose-intro' },
  { id: 'matcher', pattern: /\bmatch(er|Heat|Log| log)\b/i, by: 'diagnose-intro' },
  { id: 'change-count', pattern: /\bchange count\b/i, by: 'reveal-change-count' },
  { id: 'layer', pattern: /\blayers?\b/i, by: 'diagnose-run' },
  { id: 'repository', pattern: /\brepositor(y|ies)\b/i, by: 'plan-intro' },
  { id: 'store', pattern: /\bstores?\b/i, by: 'plan-intro' },
  { id: 'adapter', pattern: /\badapters?\b/i, by: 'plan-intro' },
  { id: 'observation', pattern: /\bobservations?\b/i, by: 'plan-intro' },
  { id: 'architecture-review', pattern: /\bArchitecture review\b/, by: 'coach-tasks' },
  { id: 'module-rules-check', pattern: /\bmodule rules check\b/i, by: 'coach-tasks' },
  { id: 'compare-versions', pattern: /\bCompare versions\b/, by: 'coach-tasks' },
  { id: 'intermediary', pattern: /\bintermediar/i, by: 'design-cards' },
];

/** What questions need, each with the moment that brings it and its kind: told, seen or done. */
export const facts = [
  { id: 'buoy-cameras', kind: 'told', by: 'listen-intro', text: 'The probe’s optical camera feeds Sophia’s report; its heat camera has never been used.' },
  { id: 'heat-question', kind: 'told', by: 'a-heat-question', text: 'Sophia wants to know whether the plates warm up when they close, before dawn.' },
  { id: 'dawn-deadline', kind: 'told', by: 'a-heat-question', text: 'The answer is wanted before the star’s next count, at dawn.' },
  { id: 'pinned-a-quote', kind: 'done', by: 'a-heat-question', text: 'The student pinned a crew quote.' },
  { id: 'replay-same', kind: 'told', by: 'a-replay-same', text: 'Last night’s replay must give the same report, line for line.' },
  { id: 'raw-formats-differ', kind: 'told', by: 'a-heat-connect', text: 'The heat camera speaks its own raw format; something must turn it into readings.' },
  { id: 'camera-wearing-out', kind: 'told', by: 'a-optical-wear', text: 'The optical camera is wearing out and will be swapped.' },
  { id: 'fewer-parts-touched', kind: 'told', by: 'a-fewer-parts', text: 'The captain wants as few finished parts touched as possible.' },
  { id: 'module-words', kind: 'told', by: 'measure-intro', text: 'The analysis is code in modules; a public contract is what others rely on; a module rule says what a module may use.' },
  { id: 'pipeline-order', kind: 'told', by: 'diagnose-intro', text: 'Today’s analysis is a pipeline of filters in order, and each pipe has one reader.' },
  { id: 'matcher-needs-pulses', kind: 'told', by: 'diagnose-intro', text: 'The heat stream needs a heat input, a matcher that pairs pulses with heat, and a match log.' },
  { id: 'report-edited', kind: 'seen', by: 'diagnose-run', text: 'Adding the heat stream to the pipeline edits the report: its input moves to the matcher.' },
  { id: 'two-styles', kind: 'told', by: 'plan-intro', text: 'The heat stream can join as filters or through a shared repository with an adapter per camera.' },
  { id: 'plan', kind: 'done', by: 'plan-committed', text: 'The student committed a plan and predicted two counts.' },
  { id: 'design-passes', kind: 'seen', by: 'design-run', text: 'The student’s design met the card: no contract changed, no rule broken, the replay whole.' },
  { id: 'own-runs', kind: 'done', by: 'design-run', text: 'The student counted the change requests on their own design.' },
  { id: 'own-row', kind: 'seen', by: 'decide-table', text: 'The table shows the student’s row and the other passing row.' },
  { id: 'record-decision', kind: 'seen', by: 'record-fixed', text: 'The record’s decision keeps each camera behind its own input filter or adapter.' },
  { id: 'patch-raw', kind: 'seen', by: 'guard-patch', text: 'Kite let the matcher read the heat camera’s raw format directly.' },
  { id: 'line-named', kind: 'done', by: 'broken-q', text: 'The student named the decision as the broken line.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  { id: 'downstream-edit', by: 'diagnose-run', pattern: /\b1 existing module edited \(report\b/ },
  { id: 'mirrors', by: 'payoff', pattern: /\bmirrors?\b/i },
  { id: 'window-same', by: 'decide-table', pattern: /\bwindow\b[^.\n]*\b(same|both)\b|\b(same|both)\b[^.\n]*\bwindow\b/i },
  { id: 'layer-bypass', by: 'check-results', pattern: /\bmatchHeat on layer 3 uses heatInstrument\b|\blayer bypass\b/i },
];

const turn = (scenario, id) => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
const person = (scenario, id) => scenario.stakeholders.find(item => item.id === id);
const choiceTexts = question => [question.prompt, ...question.choices.map(item => item.label)];
const feedbackTexts = question => question.choices.map(item => item.feedback);
const lessonCheck = id => {
  const { check } = lessons.find(lesson => lesson.id === id);
  return [check.prompt, ...check.choices.map(item => item.label), ...check.choices.map(item => item.feedback)];
};
const reveal = id => content.console.reveals.find(item => item.id === id).kite;
const cardText = id => {
  const card = content.handbook.cards.find(item => item.id === id);
  return [card.term, card.alsoCalled ?? '', card.definition, card.example, card.costs, card.promotes ?? ''];
};
const turnMoments = (speaker, id) => [
  { id: 'q-' + id, where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, id).label] },
  { id: 'a-' + id, where: 'Crew interviews', speaker, text: src => [turn(src.scenario, id).reply] },
];

/** Every moment in order; `src` is built by `sources()` from the game's own modules. */
export const moments = [
  // ------------------------------------------------ Mara's check-ins, before Listen (shared plan S8, not built yet)
  { id: 'bridge', where: 'Bridge', speaker: 'captain', text: () => [content.bridge.dialogue, content.bridge.recap] },
  { id: 'check-in-air', where: 'Check-in, Mara', speaker: 'engineer', question: true, needs: ['shared-rail'],
    text: () => [content.checkIns.framing.air, ...lessonCheck('air')] },
  { id: 'check-in-tactics', where: 'Check-in, Mara', speaker: 'engineer', question: true, needs: ['readiness-options'],
    text: () => [content.checkIns.framing.tactics, ...lessonCheck('tactics')] },

  // ------------------------------------------------ Listen, before the interview
  { id: 'listen-intro', where: 'Listen', text: () => [content.words.listenIntro] },
  { id: 'card-given', where: 'Listen, scenario card', text: () => content.card.given.map(part => part.label + ': ' + part.text) },
  { id: 'card-asks', where: 'Listen, scenario card', text: () => content.card.parts.map(part => part.label + '. To fill this part, ' + part.ask + '.') },

  // ------------------------------------------------ The crew interviews
  { id: 'interview-ask', where: 'Crew interviews', text: src => [src.labels.askText] },
  { id: 'sophia-intro', where: 'Crew interviews', speaker: 'sophia', text: src => [person(src.scenario, 'sophia').intro] },
  ...turnMoments('sophia', 'heat-question'),
  ...turnMoments('sophia', 'replay-same'),
  { id: 'mara-intro', where: 'Crew interviews', speaker: 'engineer', text: src => [person(src.scenario, 'engineer').intro] },
  ...turnMoments('engineer', 'heat-connect'),
  ...turnMoments('engineer', 'optical-wear'),
  { id: 'captain-intro', where: 'Crew interviews', speaker: 'captain', text: src => [person(src.scenario, 'captain').intro] },
  ...turnMoments('captain', 'fewer-parts'),
  { id: 'interview-done', where: 'Crew interviews', text: src => [src.labels.doneText] },

  // ------------------------------------------------ Listen, building the card
  { id: 'card-parts', where: 'Listen, scenario card', text: () => content.card.parts.flatMap(part => [part.smell, ...(part.chosenBy ? [] : [part.text])]) },
  { id: 'stimulus-q', where: 'Listen', question: true, needs: ['heat-question'], text: () => choiceTexts(content.card.stimulus) },
  { id: 'stimulus-fb', where: 'Listen', text: () => feedbackTexts(content.card.stimulus) },
  { id: 'measure-intro', where: 'Listen, above the response measure', text: () => [content.card.measure.intro] },
  { id: 'measure-q', where: 'Listen', question: true, needs: ['replay-same', 'module-words'], text: () => choiceTexts(content.card.measure) },
  { id: 'measure-fb', where: 'Listen', text: () => feedbackTexts(content.card.measure) },
  { id: 'quality-q', where: 'Listen', question: true, needs: ['heat-question', 'fewer-parts-touched'],
    text: () => [...choiceTexts(content.card.quality), content.card.quality.smell] },
  { id: 'quality-fb', where: 'Listen', text: () => feedbackTexts(content.card.quality) },
  { id: 'card-complete', where: 'Listen, scenario card', text: () => content.card.parts.filter(part => part.chosenBy).map(part => part.text) },
  { id: 'listen-done', where: 'Listen', text: () => [content.steps[1].next(emptyProducts()).text] },

  // ------------------------------------------------ Diagnose
  { id: 'diagnose-intro', where: 'Diagnose', text: () => [content.words.diagnoseIntro] },
  { id: 'prediction-q', where: 'Diagnose', question: true, needs: ['pipeline-order', 'matcher-needs-pulses'], text: () => choiceTexts(content.diagnose.prediction) },
  { id: 'reveal-change-count', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('new-instrument-change-count')] },
  { id: 'run-heat', where: 'Diagnose', text: () => [content.diagnose.run.label] },
  { id: 'diagnose-run', where: 'Diagnose, change count', text: src => [content.diagnose.run.regionLabel, src.readout(startingDesign(), 'add-heat'), ...src.instrumentWords] },
  { id: 'prediction-fb', where: 'Diagnose', text: () => feedbackTexts(content.diagnose.prediction) },
  { id: 'blocker-q', where: 'Diagnose', question: true, needs: ['report-edited', 'pipeline-order'], text: () => choiceTexts(content.diagnose.questions[0]) },
  { id: 'blocker-fb', where: 'Diagnose', text: () => feedbackTexts(content.diagnose.questions[0]) },
  { id: 'diagnose-named', where: 'Diagnose, the card that arrives', text: () => ['What you watched has a name: Pipes and filters.', ...cardText('pipes-and-filters')] },

  // ------------------------------------------------ Design
  { id: 'design-intro', where: 'Design', text: () => [content.words.designIntro, content.card.statement] },
  { id: 'design-frame', where: 'Design, Studio frame (locked)', text: () => ['The Architecture view of today’s pipeline.'] },
  { id: 'plan-intro', where: 'Design, coach panel', text: () => [content.design.plan.title, content.design.plan.intro] },
  {
    id: 'plan-q', where: 'Design, coach panel', question: true, needs: ['two-styles', 'report-edited'],
    text: () => {
      const { plan } = content.design;
      return [plan.ask, ...plan.blanks.flatMap(blank => [blank.legend, ...blank.choices.map(item => item.label)]), plan.commitLabel, plan.missing];
    },
  },
  { id: 'plan-committed', where: 'Design, coach panel', text: () => [content.design.plan.committed, content.design.plan.reviseLabel,
    'Your plan: ' + content.design.plan.sentence({ style: 'pipeline', 'add-heat': '1', 'widen-window': '1' })] },
  // The cards that arrive with Design: the two styles the control names, layers, and the tactic both use.
  { id: 'design-cards', where: 'Handbook, the cards that arrive in Design', text: () => ['repository', 'layers', 'intermediary'].flatMap(cardText) },
  {
    id: 'coach-tasks', where: 'Design, coach panel',
    text: () => [...content.design.tasks.flatMap(task => [task.text, task.now]), content.words.studioGuide,
      ...content.design.controls.flatMap(control => [...choiceTexts(control), 'Read the cards for pipes and filters and shared repository.']),
      'Simple controls', ...content.design.simpleControls.flatMap(control => [control.legend, ...control.choices.map(item => item.label)]),
      content.words.stimulusGroupLabel, ...content.stimuli.map(stimulus => stimulus.label)],
  },
  { id: 'design-run', where: 'Design, change count', text: src => src.designReadouts },
  { id: 'payoff', where: 'Design, coach panel', speaker: 'sophia', text: () => [content.payoff.text] },
  { id: 'reveal-module-check', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('new-instrument-module-check')] },
  { id: 'reveal-compare-versions', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('new-instrument-compare-versions')] },
  { id: 'design-stuck', where: 'Design, coach panel after a failing run', text: src => [content.design.stuck.hint, ...cardText('layers'), src.fixedPartNote] },
  { id: 'why-q', where: 'Design, coach panel', question: true, needs: ['design-passes', 'raw-formats-differ'], text: () => choiceTexts(content.design.why) },
  { id: 'why-fb', where: 'Design, coach panel', text: () => feedbackTexts(content.design.why) },

  // ------------------------------------------------ Decide
  { id: 'decide-plan', where: 'Decide', text: () => ['Your plan in Design: ' + content.design.plan.sentence({ style: 'pipeline', 'add-heat': '1', 'widen-window': '1' })] },
  { id: 'decide-predictions', where: 'Decide, the predicted cells', text: src => src.predictionWords },
  { id: 'decide-table', where: 'Decide, quality impact table', text: src => [content.words.decideIntro, ...src.tableWords, ...content.table.notes] },
  { id: 'table-q', where: 'Decide, under the table', question: true, needs: ['own-row'], text: () => choiceTexts(content.table.question) },
  { id: 'table-fb', where: 'Decide, under the table', text: () => feedbackTexts(content.table.question) },
  {
    id: 'record-fixed', where: 'Decide, decision record',
    text: src => [content.steps[3].next().text, content.record.title, ...src.recordWords,
      ...content.options.filter(option => option.decision).map(option => option.decision)],
  },
  { id: 'record-cost', where: 'Decide, decision record', question: true, needs: ['own-row'],
    text: () => [content.record.cost.label, content.record.cost.placeholder, content.record.cost.askForNumber] },
  { id: 'evidence-q', where: 'Decide, decision record', question: true, needs: ['own-runs'], text: src => [content.record.evidence.prompt, ...src.runLabels] },
  { id: 'evidence-fb', where: 'Decide, decision record', text: src => [content.record.evidence.right, src.wrongRun] },
  { id: 'revisit-q', where: 'Decide, decision record', question: true, needs: ['own-row', 'camera-wearing-out'],
    text: () => [content.record.revisitLegend, ...content.revisit.map(item => item.label)] },
  { id: 'record-saved', where: 'Decide', text: () => [...cardText('modifiability'), content.objective] },

  // ------------------------------------------------ Guard
  { id: 'guard-patch', where: 'Guard, Kite', speaker: 'kite', text: src => [src.patchWords] },
  { id: 'guard-compare', where: 'Guard, beside Kite’s patch', text: () => ['Compare Kite’s patch to your design', content.guard.diffUnavailable] },
  { id: 'broken-q', where: 'Guard', question: true, needs: ['record-decision', 'patch-raw'], text: src => [content.guard.brokenLine.prompt, ...src.recordWords] },
  { id: 'broken-fb', where: 'Guard', text: () => Object.values(content.guard.brokenLine.feedback) },
  // Kite's question is Dead Air's, word for word, and already recorded.
  { id: 'guard-check-q', where: 'Guard, Kite', speaker: 'kite', recorded: true, text: () => [content.guard.checkQuestion] },
  { id: 'checks', where: 'Guard', question: true, needs: ['line-named', 'replay-same'], text: src => src.checkLabels },
  { id: 'check-results', where: 'Guard', text: src => src.checkResults },
  { id: 'guard-correction', where: 'Guard, Kite', speaker: 'kite', text: src => src.correctionWords },
  { id: 'finished', where: 'Exercise room', text: () => [content.finished.text] },
];

/** Recorded lines that break a section 23 rule, for re-recording. Every line of this exercise is new. */
export const recordedBreaks = [];

/** Content strings the student never reads as a line in this exercise, each with why. */
export const offScreen = [
  ...content.checks.flatMap(check => [check.prompt, ...check.choices.flatMap(item => [item.label, item.feedback])]).map(text => ({
    text, why: 'A check-in asked before exercise 3, walked in that exercise’s ledger.',
  })),
  ...[content.calledIn[0].sentence('pipeline-heat'), content.calledIn[0].sentence({}), content.calledIn[0].entry().scenario, content.calledIn[0].referenceSentence].map(text => ({
    text, why: 'Called in at the start of Last Light (shared plan S9), walked in that exercise’s ledger.',
  })),
  { text: content.calledIn[0].label, why: 'Called in at the start of Last Light (shared plan S9), walked in that exercise’s ledger.' },
  // The board that replaces these steps has its own ledger (new-instrument-board-ledger.mjs), which walks its words.
  ...textRefs(content).filter(({ path }) => path.startsWith('board.')).map(({ text }) => ({ text, why: 'The board’s, walked by new-instrument-board-ledger.mjs.' })),
];

/** The one thing each step carries (section 23, rule 7). */
export const worthFindingOut = {
  listen: 'Sophia’s question is about the cost of a change, so the card counts contracts, rules and the replay, and the quality is modifiability.',
  diagnose: 'In a pipeline a finished module pays for a new one: adding the heat stream edits the report, because the matcher has to sit in its pipe.',
  design: 'Counting the three changes on a design they chose and predicted shows where the heat stream’s cost lands, and the plates turn out to be mirrors.',
  decide: 'Side by side, widening the window costs one edit in both designs and only adding the heat stream tells them apart; the store’s price is one part every reader waits on.',
  guard: 'A shortcut that passes the replay still breaks the module rule that keeps the next camera change cheap; only the module rules check catches it.',
};

/** The words on screen for the guided path, built from the game's own modules, which the moments read. */
export function sources() {
  const optionId = 'pipeline-heat';
  const predictions = { 'add-heat': { choice: '1', correct: true }, 'widen-window': { choice: '1', correct: true } };
  const table = qualityTable(entry, optionId, { decide: { predictions } });
  const products = emptyProducts();
  products.diagnose.ranBroken = true;
  products.design.runs = ['pipeline-heat', 'repository-heat'].flatMap(id => content.stimuli.map(({ id: stimulusId }) => ({ optionId: id, stimulusId })));
  const runs = runChoices(content, products, optionId);
  const record = { ...draftRecord(content, table, optionId), cost: 'One edit to the report.', evidenceRun: runs.find(run => run.correct), revisitIf: ['replay-old'] };
  const built = id => options.find(option => option.id === id).build(startingDesign());
  const readout = (model, stimulusId) => changeReadout(measure(model, { stimulusId }));
  const designReadouts = ['pipeline-heat', 'repository-heat'].flatMap(id => content.stimuli.flatMap(({ id: stimulusId }) => {
    const shown = readout(built(id), stimulusId);
    return [shown.title, shown.sentence, ...shown.rows.map(row => row.module + ' ' + row.word + (row.why ? ': ' + row.why : '')), shown.live];
  }));
  const { guard } = content;
  const guarded = entry.design.guardedDesigns();
  const words = entry.guardWords(guarded[0].design, guarded[0].controls);
  const patch = entry.design.kitePatch(guarded[0].design).design;
  const revealed = qualityTable(entry, optionId, { decide: { predictions } });
  const yours = revealed.rows.find(row => row.isYours);
  return {
    scenario: newInstrumentScenario(crewScenario(content.missionIndex)),
    labels: interviewLabels(content),
    readout: (model, stimulusId) => readout(model, stimulusId).sentence,
    instrumentWords: ['Change count', 'The crew’s module list, layer by layer. A module may use modules on its own layer or the layer just below it; a use that reaches further down breaks a module rule.',
      ...LAYERS.map(layer => layer.label), ...Object.values(MARK_WORDS), 'Pause', 'Every module against each change',
      'What each change request shown so far does to every module of this design', 'What this assumes', ...ASSUMPTIONS],
    designReadouts,
    fixedPartNote: entry.design.recognise(patch).fixedPart,
    predictionWords: content.table.columns.filter(column => column.predict).flatMap(column => {
      const cell = yours.cells[table.columns.findIndex(item => item.id === column.id)];
      return ['Predict this cell before the table shows it. ' + column.quality + ': ' + column.scenario,
        'Right. Your design’s cell shows ' + cell.value + '.', 'Your design’s cell shows ' + cell.value + '. Compare it with your prediction in the table below.'];
    }),
    tableWords: [...table.columns.flatMap(column => [column.quality, column.scenario]),
      ...table.rows.flatMap(row => [row.label, ...row.cells.map(cell => cell.value)])],
    recordWords: recordLines(record, content).map(line => line.label + ': ' + line.text),
    runLabels: runs.map(run => run.label), wrongRun: runs.find(run => !run.correct).feedback,
    patchWords: guard.patchText(words),
    checkLabels: [guard.checkQuestion, ...guard.checks(words).map(check => check.label)],
    checkResults: [guard.weakPassed(words), readout(patch, guard.missedStimulus(words)).sentence, guard.chooseAnother,
      guard.rightFailed(words), guard.repairLabel, guard.repairPassed(words)],
    correctionWords: guarded.map(({ design, controls }) => guard.correction(entry.guardWords(design, controls))),
  };
}

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, worthFindingOut, sources };

// Keep Watching the Star's ledger (design section 23): in the order a student meets them, every line on screen,
// from Sophia's check-in through the interview, the five steps, the coach and the feedback, and what each moment
// adds to what the student knows (terms), has been told, has seen and has done. The shape and the walker are
// js/voidbound/student-ledger.mjs; Dead Air's ledger (dead-air-ledger.mjs) is the worked example.
//
// The path is the guided one: every interview turn asked, Malik first, then Sophia, then Mara; the measure written
// and compared once; the plan committed once; publish–subscribe built, then the dispatcher's own queues tried;
// Guard's weak checks run before the right one. Lines shown only after a failing run are walked at the end of
// Design, where they first can appear. The bridge line is the old mission's until the wiring replaces it, and is
// not walked here.
import { keepWatching, keepWatchingScenario } from './keep-watching.mjs';
import { options, startingDesign, waitingBroker, withStyleClaim, recognise } from './keep-watching-design.mjs';
import { entry } from './keep-watching-entry.mjs';
import { crewScenario } from '../crew-dialogue.mjs';
import { cards as sharedCards } from '../handbook-cards.mjs';
import { streamReadout, styleLine } from '../stream-readout.mjs';
import { ASSUMPTIONS, WORDS, nowText } from '../stream-instrument.mjs';
import { measure } from '../measure-stream.mjs';
import { interviewLabels } from '../exercise-flow.mjs';
import { qualityTable } from '../quality-table.mjs';
import { draftRecord, recordLines, runChoices } from '../decision-record.mjs';
import { emptyProducts } from '../voyage-save.mjs';

const content = keepWatching;

/** Words a line may use only once the moment `by` has introduced them. */
export const vocabulary = [
  { id: 'beam', pattern: /\bbeam\b/i, by: 'bridge' },
  { id: 'archive', pattern: /\barchive\b/i, by: 'listen-intro' },
  { id: 'collector', pattern: /\bcollector\b/i, by: 'card-given' },
  { id: 'recalibrate', pattern: /\brecalibrat/i, by: 'a-archive-stops' },
  { id: 'queue', pattern: /\bqueues?\b/i, by: 'a-memory' },
  { id: 'stall', pattern: /\bstall/i, by: 'stimulus-q' },
  { id: 'model-answer', pattern: /\bmodel answer\b/i, by: 'measure-q' },
  { id: 'timeliness', pattern: /\btimeliness\b/i, by: 'quality-q' },
  { id: 'completeness', pattern: /\bcompleteness\b/i, by: 'quality-q' },
  { id: 'fresh', pattern: /\bfresh/i, by: 'quality-fb' },
  { id: 'dispatcher', pattern: /\bdispatcher/i, by: 'diagnose-intro' },
  { id: 'call', pattern: /\bcalls?\b/i, by: 'diagnose-intro' },
  { id: 'window', pattern: /\bwindows?\b/i, by: 'diagnose-run' },
  { id: 'call-return', pattern: /\bcall.return\b/i, by: 'diagnose-named' },
  { id: 'publish-subscribe', pattern: /\bpublish.subscribe\b|\bpublish(es)? (every|each)? ?readings?\b/i, by: 'design-cards' },
  { id: 'subscriber', pattern: /\bsubscri/i, by: 'design-cards' },
  { id: 'concurrency', pattern: /\bconcurrency\b/i, by: 'design-cards' },
  { id: 'style-check', pattern: /\bstyle check\b/i, by: 'coach-tasks' },
  { id: 'connection-properties', pattern: /\bconnection’s properties\b/i, by: 'coach-tasks' },
  { id: 'asynchronous-messaging', pattern: /\basynchronous messaging\b/i, by: 'coach-tasks' },
  { id: 'consumer', pattern: /\bconsumers?\b/i, by: 'design-intro' },
  { id: 'third-consumer', pattern: /\bthird consumer\b|\bbridge display\b/i, by: 'decide-table' },
  { id: 'safe-to-repeat', pattern: /\bsafe to repeat\b|\bidempoten/i, by: 'record-saved' },
  { id: 'broker', pattern: /\bbroker\b/i, by: 'guard-patch' },
];

/** What questions need, each with the moment that brings it and its kind: told, seen or done. */
export const facts = [
  { id: 'twenty-a-second', kind: 'told', by: 'card-given', text: 'The collector takes 20 readings a second.' },
  { id: 'guidance-limit', kind: 'told', by: 'a-light-need', text: 'Guidance is blind if its reading is older than a fifth of a second, or nothing new arrives for that long.' },
  { id: 'display-froze', kind: 'told', by: 'a-froze', text: 'Yesterday Malik’s display froze for a couple of seconds, and he blamed the display.' },
  { id: 'every-reading', kind: 'told', by: 'a-every-reading', text: 'Sophia needs every reading in the archive within five seconds of capture.' },
  { id: 'archive-recalibrates', kind: 'told', by: 'a-archive-stops', text: 'The archive drive stops for about two seconds to recalibrate, then stores twice as fast until it has caught up.' },
  { id: 'memory-tight', kind: 'told', by: 'a-memory', text: 'Memory is tight; every queue needs a size.' },
  { id: 'cards-written', kind: 'done', by: 'quality-q', text: 'The student wrote and compared the timeliness measure and named the quality.' },
  { id: 'dispatcher-calls-archive-first', kind: 'told', by: 'diagnose-intro', text: 'A dispatcher calls the archive, then guidance, for each reading.' },
  { id: 'call-waits', kind: 'told', by: 'diagnose-intro', text: 'A call makes the dispatcher wait for the reply.' },
  { id: 'guidance-stale-in-stall', kind: 'seen', by: 'diagnose-run', text: 'During the stall guidance’s readings got about two seconds old.' },
  { id: 'archive-complete', kind: 'seen', by: 'diagnose-run', text: 'The archive lost no reading in the stall.' },
  { id: 'blocker-named', kind: 'done', by: 'blocker-q', text: 'The student named the dispatcher’s wait as what carries the stall to guidance.' },
  { id: 'plan', kind: 'done', by: 'plan-q', text: 'The student marked each connection of their planned design.' },
  { id: 'reorder-run', kind: 'seen', by: 'design-run', text: 'Swapping the calls left guidance stale, 25 ms better.' },
  { id: 'design-passes', kind: 'seen', by: 'design-run', text: 'The student’s design kept guidance fresh and the archive complete.' },
  { id: 'own-runs', kind: 'done', by: 'design-run', text: 'The student ran the stall, and a calm run, on their own design.' },
  { id: 'third-predicted', kind: 'done', by: 'decide-table', text: 'The student predicted how many existing parts must change for the bridge display.' },
  { id: 'own-row', kind: 'seen', by: 'decide-table', text: 'The table shows the student’s row and the other passing row.' },
  { id: 'record-decision', kind: 'seen', by: 'record-fixed', text: 'The record’s decision keeps anything on guidance’s way from waiting for the archive.' },
  { id: 'patch-broker-waits', kind: 'seen', by: 'guard-patch', text: 'Kite put in a broker that waits when a queue is full, the archive’s of 16.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  {
    id: 'waiting-connection-spreads-stall', by: 'diagnose-run',
    pattern: /\b(stall|archive)\b[^.]*\breach\w* guidance\b|\bguidance (waits|gets nothing|stops)\b|\bguidance\b[^.]*\bstale\b/i,
  },
  { id: 'reorder-saves-one', by: 'design-run', pattern: /\b(swap|reorder)\w*\b[^.]*\b(only|first reading|25 ms|one reading)\b/i },
  { id: 'design-solution', by: 'plan-q', pattern: /\bqueue of (its|their) own\b|\beach (consumer )?with its own queue\b|\bsubscribers?, each\b/i },
  { id: 'which-component', by: 'comparison', pattern: /dispatcher has to name the new display/i },
  { id: 'broker-stale', by: 'check-results', pattern: /\bbroker\b[^.]*\b(stale|old)\b|\bqueue filled\b/i },
];

const turn = (scenario, id) => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
const person = (scenario, id) => scenario.stakeholders.find(item => item.id === id);
const choiceTexts = question => [question.prompt, ...question.choices.map(choice => choice.label)];
const feedbackTexts = question => question.choices.map(choice => choice.feedback);
const reveal = id => content.console.reveals.find(item => item.id === id).kite;
const { card, design, guard, record } = content;
const step = id => content.steps.find(item => item.id === id);

function cardText(cards, id) {
  const found = cards.find(item => item.id === id);
  return [found.term, found.definition, found.example, found.costs, found.promotes ?? '', ...(found.assumes ?? [])];
}

// The products of a voyage at the start, and with the card complete, for the Now lines.
function products(change = () => {}) {
  const made = emptyProducts();
  change(made);
  return made;
}
const ready = products(made => {
  made.card = { ...made.card, stimulus: { correct: true }, measure: { correct: true }, quality: { correct: true }, written: { measure: 'x' } };
});

/**
 * Every moment in order. `src` (built by `sources()` below from the game's own modules) holds the words on screen
 * that depend on a run, the table or the record.
 */
export const moments = [
  // ------------------------------------------------ Before Listen: Sophia's check-in on exercise 2
  { id: 'bridge', where: 'Bridge', speaker: 'pilot', text: () => [content.bridge.dialogue, content.bridge.recap] },
  { id: 'check-in', where: 'Check-in, before Listen', speaker: 'sophia', text: () => Object.values(content.checkIns.framing) },
  { id: 'bridge-now', where: 'Bridge, the Now line', text: () => [step('listen').next(products(), { pins: new Set() }).text] },

  // ------------------------------------------------ Listen, before the interview
  { id: 'listen-intro', where: 'Listen', text: () => [content.words.listenIntro] },
  { id: 'card-given', where: 'Listen, scenario cards', text: () => [card.title, ...card.given.map(part => part.label + ': ' + part.text)] },
  {
    id: 'card-asks', where: 'Listen, scenario cards',
    text: src => [card.screen.termBefore + card.screen.termText + card.screen.termAfter, card.screen.firstTitle,
      ...card.parts.map(part => part.label + '. ' + card.screen.fill(part.ask)), card.screen.nameQuality, card.screen.needQuote(card.parts[0].ask),
      ...cardText(src.cards, 'scenario')],
  },

  // ------------------------------------------------ The crew interviews
  { id: 'interview-ask', where: 'Crew interviews', text: src => [src.labels.askText] },
  { id: 'malik-intro', where: 'Crew interviews', speaker: 'pilot', text: src => [person(src.scenario, 'pilot').intro] },
  { id: 'q-light-need', where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'kw-light-need').label] },
  { id: 'a-light-need', where: 'Crew interviews', speaker: 'pilot', text: src => [turn(src.scenario, 'kw-light-need').reply] },
  { id: 'q-froze', where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'kw-froze').label] },
  { id: 'a-froze', where: 'Crew interviews', speaker: 'pilot', text: src => [turn(src.scenario, 'kw-froze').reply] },
  { id: 'sophia-intro', where: 'Crew interviews', speaker: 'sophia', text: src => [person(src.scenario, 'sophia').intro] },
  { id: 'q-every-reading', where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'kw-every-reading').label] },
  { id: 'a-every-reading', where: 'Crew interviews', speaker: 'sophia', text: src => [turn(src.scenario, 'kw-every-reading').reply] },
  { id: 'mara-intro', where: 'Crew interviews', speaker: 'engineer', text: src => [person(src.scenario, 'engineer').intro] },
  { id: 'q-archive-stops', where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'kw-archive-stops').label] },
  { id: 'a-archive-stops', where: 'Crew interviews', speaker: 'engineer', text: src => [turn(src.scenario, 'kw-archive-stops').reply] },
  { id: 'q-memory', where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'kw-memory').label] },
  { id: 'a-memory', where: 'Crew interviews', speaker: 'engineer', text: src => [turn(src.scenario, 'kw-memory').reply] },
  { id: 'interview-done', where: 'Crew interviews', text: src => [src.labels.doneText, ...src.goalFeedback] },

  // ------------------------------------------------ Listen, building the cards
  {
    id: 'card-parts', where: 'Listen, scenario cards',
    text: () => [...card.parts.filter(part => part.text && !part.written).map(part => part.text), card.screen.chooseStimulus, card.screen.writeMeasure,
      ...card.parts.map(part => card.screen.noQuote(part.ask))],
  },
  {
    id: 'stimulus-q', where: 'Listen, scenario cards', question: true, needs: ['archive-recalibrates'],
    text: () => [...choiceTexts(card.stimulus), card.stimulus.whoKnows, card.screen.stimulusMissing],
  },
  { id: 'stimulus-fb', where: 'Listen, scenario cards', text: () => feedbackTexts(card.stimulus) },
  {
    id: 'measure-q', where: 'Listen, scenario cards', question: true, needs: ['guidance-limit'],
    text: () => [card.measure.prompt, card.measure.whoKnows, card.measure.label, card.measure.hint, card.measure.compareLabel,
      card.measure.missing, card.screen.measureMissing, step('listen').next(products(made => { made.card.stimulus = { correct: true }; }), { pins: new Set(['kw-light-need']) }).text],
  },
  {
    id: 'measure-compare', where: 'Listen, comparing with the model answer',
    text: () => [card.measure.modelLabel + ': ' + card.measure.modelAnswer, card.measure.checklistLegend, ...card.measure.checklist.map(item => item.text),
      card.measure.useLabel, ...card.measure.checklist.flatMap(item => [card.measure.leftOut(item), card.measure.markedButMissing(item)]), card.measure.kept],
  },
  { id: 'quality-q', where: 'Listen, scenario cards', question: true, needs: ['guidance-limit'], text: () => [...choiceTexts(card.quality), card.screen.qualityMissing] },
  { id: 'quality-fb', where: 'Listen, scenario cards', text: () => [...feedbackTexts(card.quality), card.screen.firstTitleNamed('Timeliness')] },
  {
    id: 'second-card', where: 'Listen, Sophia’s card',
    text: () => [card.second.title, card.second.measure, card.second.quality, card.second.note, card.screen.sameStimulus],
  },
  { id: 'listen-done', where: 'Listen', text: () => [step('diagnose').next(ready).text] },

  // ------------------------------------------------ Diagnose
  { id: 'diagnose-intro', where: 'Diagnose', text: () => [content.words.diagnoseIntro] },
  {
    id: 'prediction-q', where: 'Diagnose', question: true, needs: ['archive-recalibrates', 'dispatcher-calls-archive-first', 'call-waits'],
    text: () => choiceTexts(content.diagnose.prediction),
  },
  { id: 'run-broken', where: 'Diagnose', text: () => [content.diagnose.run.label, step('diagnose').next(products(made => { made.diagnose.prediction = { correct: true }; })).text] },
  { id: 'diagnose-run', where: 'Diagnose, stream instrument', text: src => [content.diagnose.run.regionLabel, src.asFound, ...src.instrumentWords] },
  { id: 'prediction-fb', where: 'Diagnose', text: () => feedbackTexts(content.diagnose.prediction) },
  {
    id: 'blocker-q', where: 'Diagnose', question: true, needs: ['guidance-stale-in-stall', 'archive-complete', 'call-waits'],
    text: () => [...choiceTexts(content.diagnose.questions[0]), step('diagnose').next(products(made => { made.diagnose.prediction = { correct: true }; made.diagnose.ranBroken = true; })).text],
  },
  { id: 'blocker-fb', where: 'Diagnose', text: () => feedbackTexts(content.diagnose.questions[0]) },
  { id: 'diagnose-named', where: 'Diagnose, the card that arrives', text: src => ['What you watched has a name: Call–return.', ...cardText(src.cards, 'call-return')] },

  // ------------------------------------------------ Design
  { id: 'design-intro', where: 'Design', text: () => [content.words.designIntro, card.statement] },
  {
    id: 'design-cards', where: 'Design, the cards that arrive in the handbook',
    text: src => ['publish-subscribe', 'introduce-concurrency', 'bound-queue-sizes'].flatMap(id => cardText(src.cards, id)),
  },
  {
    id: 'plan-q', where: 'Design, coach panel', question: true, needs: ['blocker-named', 'memory-tight'],
    text: () => [design.plan.title, design.plan.intro, ...design.plan.connections.map(item => item.label),
      design.plan.fields.waits.legend, ...design.plan.fields.waits.choices.map(item => item.label),
      design.plan.fields.holds.label, design.plan.fields.holds.hint,
      design.plan.fields.whenFull.legend, ...design.plan.fields.whenFull.choices.map(item => item.label),
      design.plan.commitLabel, design.plan.missing, design.plan.holdsProblem, step('design').next(ready).text],
  },
  {
    id: 'plan-committed', where: 'Design, coach panel',
    text: src => [design.plan.committed, design.plan.reviseLabel, design.plan.compareTitle, 'Your plan: ' + design.plan.sentence(src.plan),
      ...design.plan.compare(src.plan, null), ...design.plan.compare(src.plan, src.builtMarks)],
  },
  {
    id: 'coach-tasks', where: 'Design, coach panel',
    text: () => [...design.tasks.flatMap(task => [task.text, task.aside ?? '', task.now]),
      ...design.controls.flatMap(control => choiceTexts(control)), 'Read the cards for call–return and publish–subscribe.',
      ...design.simpleControls.flatMap(control => [control.legend, ...control.choices.map(item => item.label)])],
  },
  { id: 'reveal-connection-properties', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('keep-watching-connection-properties')] },
  {
    id: 'design-run', where: 'Design, stream instrument',
    text: src => [content.words.stimulusGroupLabel, ...content.stimuli.filter(item => !item.further).map(item => item.label), ...src.designRuns],
  },
  { id: 'reveal-style-check', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('keep-watching-style-check')] },
  { id: 'style-runs', where: 'Design, stream instrument', text: src => src.styleLines },
  { id: 'design-stuck', where: 'Design, coach panel after a failing run', text: src => [design.stuck.hint, 'The card that names this: Introduce concurrency.', ...src.fixedParts] },
  { id: 'why-q', where: 'Design, coach panel', question: true, needs: ['design-passes', 'blocker-named'], text: () => choiceTexts(design.why) },
  { id: 'why-fb', where: 'Design, coach panel', text: () => feedbackTexts(design.why) },
  { id: 'payoff', where: 'Design, coach panel', speaker: 'pilot', text: () => [content.payoff.text] },

  // ------------------------------------------------ Decide
  { id: 'decide-plan', where: 'Decide', text: src => ['Your plan in Design: ' + design.plan.sentence(src.plan)] },
  {
    id: 'decide-table', where: 'Decide, quality impact table', question: true, needs: ['design-passes', 'own-runs'],
    text: src => [content.words.decideIntro, ...src.tableWords, ...content.table.notes, ...content.table.columns.flatMap(column => column.predict?.choices.map(item => item.label) ?? [])],
  },
  { id: 'comparison', where: 'Decide, after prediction', needs: ['own-row', 'third-predicted'], text: () => content.table.afterPredictionNotes },
  {
    id: 'record-fixed', where: 'Decide, decision record',
    text: src => [step('decide').next().text, record.title, ...src.recordWords, ...content.options.filter(option => option.decision).map(option => option.decision)],
  },
  { id: 'record-cost', where: 'Decide, decision record', question: true, needs: ['own-row'], text: () => [record.cost.label, record.cost.placeholder, record.cost.missing] },
  { id: 'evidence-q', where: 'Decide, decision record', question: true, needs: ['own-runs'], text: src => [record.evidence.prompt, ...src.runLabels] },
  { id: 'evidence-fb', where: 'Decide, decision record', text: src => [record.evidence.right, src.wrongRun, record.evidence.cannotFail] },
  {
    id: 'revisit-q', where: 'Decide, decision record', question: true, needs: ['own-row', 'twenty-a-second', 'archive-recalibrates', 'memory-tight'],
    text: () => [record.revisitLegend, ...content.revisit.map(item => item.label)],
  },
  { id: 'record-saved', where: 'Decide', text: src => [...cardText(src.cards, 'safe-to-repeat'), content.objective] },

  // ------------------------------------------------ Guard
  { id: 'guard-patch', where: 'Guard, Kite', speaker: 'kite', text: src => [src.patchWords] },
  { id: 'guard-compare', where: 'Guard, beside Kite’s patch', text: () => ['Compare Kite’s patch to your design', guard.diffUnavailable] },
  { id: 'guard-check-q', where: 'Guard, Kite', speaker: 'kite', text: () => [guard.checkQuestion] },
  {
    id: 'checks', where: 'Guard', question: true, needs: ['record-decision', 'patch-broker-waits', 'archive-recalibrates', 'guidance-limit'],
    text: src => [...src.checkLabels, step('guard').next(products()).text],
  },
  {
    id: 'check-results', where: 'Guard', text: src => [...src.checkResults,
      step('guard').next(products(made => { made.guard.checks = [{ checkId: 'stall', passed: false }]; })).text],
  },
  { id: 'guard-correction', where: 'Guard, Kite', speaker: 'kite', text: src => [src.correctionWords] },
  { id: 'finished', where: 'Exercise room', text: () => [content.finished.text] },
];

/** Recorded lines that break a rule: none, since nothing in this exercise is recorded yet. */
export const recordedBreaks = [];

/** Content strings the student never reads as a line on screen, each with why. */
export const offScreen = [
  { text: card.parts.find(part => part.id === 'measure').text, why: 'Both model answers together, written only into the Studio’s Architecture review.' },
  { text: content.calledIn[0].sentence(content.sampleWords), why: 'Called in at the start of exercise 4 (shared plan S9, not built); the walk of Last Light reads it with real numbers.' },
  { text: content.calledIn[0].entry(content.sampleWords).scenario, why: 'A quality sheet entry written when exercise 4 calls the decision in.' },
  { text: content.calledIn[0].label, why: 'Called in at the start of exercise 4 (shared plan S9, not built).' },
  { text: content.stimuli.find(item => item.id === 'long-stall').label, why: 'A further stimulus, measured for the called-in replay only.' },
];

/** The one thing each step carries (section 23, rule 7). */
export const worthFindingOut = {
  listen: 'Malik and Sophia need different promises from the same readings: a fresh one often enough, against every one within five seconds.',
  diagnose: 'A stall in the archive reaches guidance through the dispatcher’s call, which waits: guidance went two seconds without a new reading and nothing was lost.',
  design: 'Swapping the calls saves only the first reading (25 ms); what keeps guidance fresh is a connection that does not wait, and the style’s name alone does not.',
  decide: 'Only a stall run of your own design could have failed it; a run with no stall passes every design.',
  guard: 'A broker that waits when the archive’s queue is full keeps every reading and still lets guidance go stale, and only replaying the stall shows it.',
};

/** The words on screen for the guided path, built from the game's own modules, which the moments read. */
export function sources() {
  const optionId = 'publish-subscribe';
  const build = id => options.find(option => option.id === id).build(startingDesign());
  const sentence = (design, stimulusId) => streamReadout(measure(design, { stimulusId }), design).sentence;
  const pubsub = build(optionId);
  const predicted = { decide: { predictions: { 'third-consumer': { choice: 'none', correct: true } } } };
  const table = qualityTable(entry, optionId, predicted);
  const made = emptyProducts();
  made.design.model = pubsub;
  made.diagnose.ranBroken = true;
  made.design.runs = [
    { optionId: 'reordered', stimulusId: 'stall' }, { optionId: 'dispatcher-queues', stimulusId: 'stall' },
    { optionId, stimulusId: 'stall' }, { optionId, stimulusId: 'calm' },
  ];
  const runs = runChoices(content, made, optionId);
  const draft = { ...draftRecord(content, table, optionId), cost: 'Archive queue overflow.', evidenceRun: runs.find(run => run.correct), revisitIf: ['long-stall'] };
  const words = entry.guardWords(pubsub);
  const asFoundRun = measure(startingDesign(), { stimulusId: 'stall' });
  const plan = { archive: { waits: 'no', holds: 64, whenFull: 'drop-newest' }, guidance: { waits: 'no', holds: 64, whenFull: 'drop-newest' } };
  // Designs a student may reach that change a part the exercise holds fixed, for the fixed-part sentences.
  const edited = [
    design => { design.types.find(type => type.id === 'Guidance').handlers[0].outcomes[0].durationMs = 5; },
    design => { design.instances = design.instances.filter(item => item.id !== 'guidance'); },
    design => { design.hosts.push({ ...design.hosts[0], id: 'Spare' }); design.instances[0].host = 'Spare'; },
    design => { design.instances.find(item => item.id === 'dispatcher').queue = 8; },
    design => { design.instances.find(item => item.id === 'archive').queue = 8; },
    design => { design.connections.find(item => item.id === 'g').mode = 'queue'; },
  ].map(edit => {
    const design = startingDesign();
    edit(design);
    return recognise(design).fixedPart;
  });
  const sweep = streamReadout(asFoundRun).rows;
  return {
    scenario: keepWatchingScenario(crewScenario(content.missionIndex)),
    labels: interviewLabels(content),
    goalFeedback: keepWatchingScenario(crewScenario(content.missionIndex)).goals.map(goal => goal.feedback),
    cards: [...sharedCards, ...content.handbook.cards],
    asFound: sentence(startingDesign(), 'stall'),
    instrumentWords: [...Object.values(WORDS), ...ASSUMPTIONS, ...Object.values(streamReadout(asFoundRun).numbers), nowText(sweep.guidance[5], sweep.archive[5])],
    plan,
    builtMarks: entry.design.marksOf(pubsub),
    designRuns: [
      sentence(startingDesign(), 'calm'),
      ...['reordered', 'publish-subscribe', 'dispatcher-queues'].flatMap(id => ['stall', 'calm'].map(stimulusId => sentence(build(id), stimulusId))),
      ...Object.values(streamReadout(measure(pubsub, { stimulusId: 'stall' })).numbers),
    ],
    styleLines: [styleLine(pubsub), styleLine(withStyleClaim(pubsub, 'call-return')), styleLine(withStyleClaim(pubsub, 'publish-subscribe'))],
    fixedParts: [...new Set(edited)],
    tableWords: [...table.columns.flatMap(column => [column.quality, column.scenario]), ...table.rows.flatMap(row => [row.label, ...row.cells.map(cell => cell.value)])],
    recordWords: recordLines(draft, content).map(line => line.label + ': ' + line.text),
    runLabels: runs.map(run => run.label),
    wrongRun: runs.find(run => !run.correct).feedback,
    patchWords: guard.patchText(words),
    checkLabels: guard.checks(words).flatMap(check => [check.label, check.prediction]),
    checkResults: [...guard.checks(words).filter(check => !check.right).map(check => guard.weakPassed(words, check)), guard.chooseAnother, guard.rightFailed(words), guard.repairLabel, guard.repairPassed(words),
      streamReadout(measure(waitingBroker(startingDesign()), { stimulusId: 'stall' })).sentence],
    correctionWords: guard.correction(words),
  };
}

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, worthFindingOut, sources };

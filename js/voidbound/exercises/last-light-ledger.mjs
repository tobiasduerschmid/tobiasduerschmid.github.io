// Last Light's ledger (design section 23): in the order a student meets them, every line on screen from the bridge
// through the check-ins, the interview, the five steps, the coach and the feedback, and what each moment adds to what
// the student knows (terms), has been told, has seen and has done. scripts/tests/stargazer-last-light.test.js walks it
// with what Dead Air carries in; the shared ledger test walks it once the exercise is registered.
//
// The guided path: Malik's two check-ins, the captain first in the interview, then Mara, Malik and Sophia; the cards
// ranked once and Sophia's measure written; in Design the student first sets the processor to earliest deadline
// first on the design as found, then publishes the position with a call for pod air, then samples the voice channel
// (call-charts-full). Hint texts shown only after a failing run are walked at the end of Design.
import { cameraPrediction } from './new-instrument-board-ending.mjs';
import { boardDesign as cameraDesign } from './new-instrument-board-design.mjs';
import { lastLight, lastLightScenario } from './last-light.mjs';
import { startingDesign, withFrame, options } from './last-light-design.mjs';
import { entry } from './last-light-entry.mjs';
import { NEW_INTROS } from './last-light-interview.mjs';
import { crewScenario } from '../crew-dialogue.mjs';
import { missions } from '../voyage.mjs';
import { measure } from '../measure-frame.mjs';
import { frameReadout, FRAME_ASSUMPTIONS } from '../frame-readout.mjs';
import { FRAME_WORDS } from '../frame-instrument.mjs';
import { interviewLabels } from '../exercise-flow.mjs';
import { extraTables, qualityTable } from '../quality-table.mjs';
import { draftRecord, recordLines, revisitChoices } from '../decision-record.mjs';
import { emptyProducts } from '../voyage-save.mjs';

const content = lastLight;
const YOURS = 'call-charts-full';

/** Words a line may use only once the moment `by` has introduced them ('carried': Dead Air introduced it). */
export const vocabulary = [
  { id: 'tick', pattern: /\bticks?\b/i, by: 'carried' },
  { id: 'rail', pattern: /\brails?\b/i, by: 'carried' },
  { id: 'scenario-card', pattern: /\bscenario cards?\b/i, by: 'carried' },
  { id: 'response-measure', pattern: /\bresponse measure\b/i, by: 'carried' },
  { id: 'studio', pattern: /\bStudio\b/, by: 'carried' },
  { id: 'coach', pattern: /\bcoach\b/i, by: 'carried' },
  { id: 'patch', pattern: /\bpatch\b/i, by: 'carried' },
  { id: 'decision-record', pattern: /\bdecision record\b/i, by: 'carried' },
  { id: 'frame', pattern: /\bframes?\b/i, by: 'listen-intro' },
  { id: 'sampled', pattern: /\bsampl(ed|ing)\b/i, by: 'listen-intro' },
  { id: 'requirements-view', pattern: /\bRequirements view\b/, by: 'reveal-requirements-view' },
  { id: 'voice-channel', pattern: /\bvoice channel\b/i, by: 'interview-questions' },
  { id: 'charts', pattern: /\bcharts?\b/i, by: 'interview-questions' },
  { id: 'deadline', pattern: /\bdeadlines?\b/i, by: 'diagnose-run' },
  { id: 'tracker', pattern: /\btracker\b/i, by: 'diagnose-intro' },
  { id: 'scheduling', pattern: /\bschedul\w*/i, by: 'diagnose-named' },
  { id: 'buffer', pattern: /\bbuffers?\b/i, by: 'plan-q' },
  { id: 'publish', pattern: /\bpublish\w*|\bpublication\b|\bsubscri\w*/i, by: 'coach-tasks' },
  { id: 'priority', pattern: /\bpriorit\w*/i, by: 'diagnose-named' },
  { id: 'bridge-display', pattern: /\bbridge display\b/i, by: 'decide-table' },
];

/** What questions need, each with the moment that brings it and its kind: told, seen or done. */
export const facts = [
  { id: 'camera-choice', kind: 'seen', by: 'saved-camera', text: 'The optical branch and the fate of the patch are recalled from the saved design.' },
  { id: 'camera-predicted', kind: 'done', by: 'camera-q', text: 'The student traced the readers of the old format and predicted the work.' },
  { id: 'frame-ten', kind: 'told', by: 'listen-intro', text: 'Each position report starts a docking frame of ten ticks.' },
  { id: 'sampled-means', kind: 'told', by: 'listen-intro', text: 'A job that runs sampled does less work in fewer ticks and loses detail.' },
  { id: 'air-first', kind: 'told', by: 'a-first', text: 'The captain: crew air comes first.' },
  { id: 'docking-twenty', kind: 'told', by: 'malik-intro', text: 'Malik: twenty frames from here to the collar.' },
  { id: 'docking-needs-answer', kind: 'told', by: 'a-docking', text: 'Mara: pod air must act within four ticks, and docking must know it acted.' },
  { id: 'tick-budget', kind: 'told', by: 'a-budget', text: 'Mara: crew air 2 ticks, pod air 2, the voice channel 3, the charts 4: eleven in a ten-tick frame.' },
  { id: 'voice-sampled', kind: 'told', by: 'a-voice', text: 'Malik: the voice channel takes 1 tick sampled, 3 in full.' },
  { id: 'charts-sampled', kind: 'told', by: 'a-charts', text: 'Sophia: the charts take 2 ticks sampled, 4 in full; tell her if they are sampled.' },
  { id: 'pinned-a-quote', kind: 'done', by: 'a-first', text: 'The student pinned a crew quote.' },
  { id: 'cards-seen', kind: 'seen', by: 'listen-cards', text: 'The four cards, each with its limit in ticks.' },
  { id: 'calls-in-turn', kind: 'told', by: 'diagnose-intro', text: 'As found, the tracker calls each job in turn and waits for each reply, pod air last through docking.' },
  { id: 'sampled-run', kind: 'seen', by: 'diagnose-run', text: 'With both sampled in arrival order, pod air finished at tick 7, late.' },
  { id: 'blocker-named', kind: 'done', by: 'blocker-q', text: 'The student named the calls in turn as what makes pod air late.' },
  { id: 'buffer-result', kind: 'seen', by: 'design-plan-result', text: 'Frame 1 is late either way. Positions are lost from frame 9 or 17. Docking takes 20.' },
  { id: 'design-passes', kind: 'seen', by: 'design-run', text: 'The student’s plan met every card, pod air at tick 4.' },
  { id: 'own-row', kind: 'seen', by: 'decide-table', text: 'The table shows the student’s row and the other plans that meet the cards.' },
  { id: 'record-decision', kind: 'seen', by: 'record-fixed', text: 'The record’s decision has docking call pod air and wait for its reply.' },
  { id: 'patch-subscriber', kind: 'seen', by: 'guard-patch', text: 'Kite made pod air a subscriber, so docking no longer waits for its reply.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  { id: 'camera-readers', by: 'camera-result', pattern: /each read the camera’s raw file/i },
  { id: 'order-not-sampling', by: 'diagnose-run', pattern: /not which goes first/i },
  { id: 'pod-air-reaches-last', by: 'blocker-q', pattern: /one report at a time|one at a time|reaches the processor last/i },
  { id: 'buffer-buys-time', by: 'design-plan-result', pattern: /first chart is late in frame 1|fills after 16 frames/i },
  { id: 'no-slack', by: 'design-run', pattern: /no slack|exactly on (its|their) deadline/i },
  { id: 'answer-lost', by: 'check-results', pattern: /never told|nothing tells it|lost answer|no longer (knows|learns)/i },
];

const turn = (scenario, id) => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
const person = (scenario, id) => scenario.stakeholders.find(item => item.id === id);
const choiceTexts = question => [question.prompt, ...question.choices.map(choice => choice.label)];
const feedbackTexts = question => question.choices.map(choice => choice.feedback);
const reveal = id => content.console.reveals.find(item => item.id === id).kite;
const cardText = (cards, id) => {
  const card = cards.find(item => item.id === id);
  return card ? [card.term, card.definition, card.example, card.costs, card.promotes ?? '', card.hint ?? '', ...(card.assumes ?? [])] : [];
};
const ask = (id, speaker) => ({ id: 'q-' + id, where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'last-light-' + id).label], ...speaker });
const answer = (id, speaker) => ({ id: 'a-' + id, where: 'Crew interviews', speaker, text: src => [turn(src.scenario, 'last-light-' + id).reply] });
const { card, design, diagnose, guard, record, plan } = { ...content, plan: content.design.plan };

/** Every moment in order; `src` (sources() below) holds the words on screen built from the game's own modules. */
export const moments = [
  // ------------------------------------------------ The bridge and the check-ins
  { id: 'bridge-line', where: 'Bridge', speaker: 'engineer', recorded: true, text: src => [src.mission.dialogue, src.mission.recap] },
  { id: 'checkin-styles', where: 'Listen, check-in', speaker: 'pilot', text: () => [content.checkIns.framing.styles] },
  { id: 'checkin-retry', where: 'Listen, check-in', speaker: 'pilot', text: () => [content.checkIns.framing.retry] },
  { id: 'saved-camera', where: 'Listen, earlier decisions', text: src => [src.camera.prompt] },
  { id: 'camera-q', where: 'Listen, camera change', question: true, needs: ['camera-choice'], text: src => src.camera.choices.map(choice => choice.label) },
  { id: 'camera-result', where: 'Listen, after a prediction', needs: ['camera-predicted'], text: src => src.camera.choices.map(choice => choice.feedback) },
  { id: 'bridge-now', where: 'Listen, Now line', text: () => [content.steps[0].next(emptyProducts(), { pins: new Set() }).text] },

  // ------------------------------------------------ Listen, before the interview
  { id: 'listen-intro', where: 'Listen', text: () => [content.words.listenIntro] },
  { id: 'reveal-requirements-view', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('last-light-requirements-view')] },
  { id: 'card-waiting', where: 'Listen, Requirements view', text: () => [card.title, ...card.given.map(part => part.label + ': ' + part.text), card.waiting] },

  // ------------------------------------------------ The crew interviews
  { id: 'interview-ask', where: 'Crew interviews', text: src => [src.labels.askText] },
  { id: 'interview-questions', where: 'Crew interviews, the questions on offer', text: src => src.scenario.stakeholders.flatMap(item => item.turns.map(entry => entry.label)) },
  { id: 'captain-intro', where: 'Crew interviews', speaker: 'captain', recorded: true, text: src => [person(src.scenario, 'captain').intro] },
  ask('first'), answer('first', 'captain'), ask('less'), answer('less', 'captain'),
  { id: 'mara-intro', where: 'Crew interviews', speaker: 'engineer', recorded: true, text: src => [person(src.scenario, 'engineer').intro] },
  ask('docking'), answer('docking', 'engineer'), ask('budget'), answer('budget', 'engineer'),
  { id: 'malik-intro', where: 'Crew interviews', speaker: 'pilot', text: () => [NEW_INTROS.pilot] },
  ask('voice'), answer('voice', 'pilot'),
  { id: 'sophia-intro', where: 'Crew interviews', speaker: 'sophia', text: () => [NEW_INTROS.sophia] },
  ask('charts'), answer('charts', 'sophia'),
  { id: 'interview-done', where: 'Crew interviews', text: src => [src.labels.doneText] },

  // ------------------------------------------------ Listen, the cards
  {
    id: 'listen-cards', where: 'Listen, Requirements view',
    text: () => [...card.cards.flatMap(item => [item.speaker, item.text, 'Quality: ' + item.quality,
      'No crew quote backs this card yet. To find one, ask ' + item.speaker + ' in the crew interviews.']),
    'Response measure: to write below, once the cards are ranked.'],
  },
  { id: 'rank-q', where: 'Listen, Requirements view', question: true, needs: ['air-first', 'docking-needs-answer', 'sampled-means'], text: () => [card.rank.prompt, card.rank.check] },
  { id: 'rank-fb', where: 'Listen, Requirements view', text: () => [card.rankRule(['crew-air', 'pod-air', 'voice', 'charts']).feedback, card.rankRule(['voice', 'crew-air', 'pod-air', 'charts']).feedback] },
  { id: 'write-q', where: 'Listen, Sophia’s card', question: true, needs: ['charts-sampled', 'frame-ten', 'cards-seen'], text: () => [card.write.label, card.write.placeholder, card.write.compareLabel, card.write.missing] },
  {
    id: 'write-compared', where: 'Listen, Sophia’s card',
    text: () => ['Compare your measure with the one the card keeps, and tick what yours has.', card.write.modelLabel + ': ' + card.write.modelAnswer,
      card.write.checklistLegend, ...card.write.checklist.map(item => item.text)],
  },
  { id: 'listen-done', where: 'Listen, Now line', text: () => [content.steps[1].next(emptyProducts()).text] },

  // ------------------------------------------------ Diagnose
  { id: 'diagnose-intro', where: 'Diagnose', text: () => [content.words.diagnoseIntro] },
  { id: 'prediction-q', where: 'Diagnose', question: true, needs: ['tick-budget', 'calls-in-turn', 'sampled-means'], text: () => choiceTexts(diagnose.prediction) },
  { id: 'run-label', where: 'Diagnose', text: () => [diagnose.run.label] },
  { id: 'diagnose-run', where: 'Diagnose, frame instrument', text: src => [diagnose.run.regionLabel, src.readout(startingDesign(), 'kite-sampled'), ...src.instrumentWords] },
  { id: 'prediction-fb', where: 'Diagnose', text: () => feedbackTexts(diagnose.prediction) },
  { id: 'blocker-q', where: 'Diagnose', question: true, needs: ['sampled-run', 'calls-in-turn'], text: () => choiceTexts(diagnose.questions[0]) },
  { id: 'blocker-fb', where: 'Diagnose', text: () => feedbackTexts(diagnose.questions[0]) },
  { id: 'diagnose-named', where: 'Diagnose, the card that arrives', text: src => ['What you watched has a name: Schedule resources.', ...cardText(src.cards, 'schedule-resources')] },

  // ------------------------------------------------ Design
  { id: 'design-intro', where: 'Design', text: () => [content.words.designIntro, card.statement] },
  { id: 'design-frame', where: 'Design, Studio frame (locked)', text: () => ['The Deployment view of the design as found.'] },
  {
    id: 'plan-q', where: 'Design, coach panel', question: true, needs: ['tick-budget', 'frame-ten', 'docking-twenty'],
    text: () => [plan.title, plan.intro, ...plan.questions.flatMap(question => [question.legend, ...question.choices.map(item => item.label)]), plan.commitLabel, plan.missing],
  },
  {
    id: 'design-plan-result', where: 'Design, coach panel',
    text: () => [plan.committed, plan.reviseLabel, plan.result.title, ...plan.result.lines, 'Your plan: ' + plan.sentence({ late: '1', loss: '9', double: 'loss' }),
      ...Object.values(plan.result.feedback).flatMap(Object.values)],
  },
  { id: 'reveal-host-scheduling', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [reveal('last-light-host-scheduling')] },
  {
    id: 'coach-tasks', where: 'Design, coach panel',
    text: () => [...design.tasks.flatMap(task => [task.text, task.now]), content.words.studioGuide,
      ...design.controls.flatMap(control => [...choiceTexts(control), ...(control.cards ? ['Read the cards for ' + control.cards.map(item => item.text).join(' and ') + '.'] : [])])],
  },
  { id: 'design-cards', where: 'Handbook, the cards that arrive in Design', text: src => ['prioritize-events', 'manage-sampling-rate'].flatMap(id => cardText(src.cards, id)) },
  { id: 'design-run', where: 'Design, frame instrument', text: src => [content.words.stimulusGroupLabel, content.stimuli[0].label, ...src.designRuns] },
  { id: 'design-stuck', where: 'Design, coach panel after a failing run', text: () => [design.stuck.hint, 'The card that names this: Schedule resources.'] },
  { id: 'why-q', where: 'Design, coach panel', question: true, needs: ['design-passes', 'sampled-run'], text: () => choiceTexts(design.why) },
  { id: 'why-fb', where: 'Design, coach panel', text: () => feedbackTexts(design.why) },

  // ------------------------------------------------ Decide
  { id: 'decide-plan', where: 'Decide', text: () => ['Your plan in Design: ' + plan.sentence({ late: '1', loss: '9', double: 'loss' })] },
  { id: 'decide-table', where: 'Decide, quality impact tables', text: src => [content.words.decideIntro, ...src.tableWords, ...content.table.notes] },
  {
    id: 'record-fixed', where: 'Decide, decision record',
    text: src => [content.steps[3].next().text, record.title, ...src.recordWords, ...content.options.filter(option => option.decision).map(option => option.decision)],
  },
  {
    id: 'who-pays-q', where: 'Decide, decision record', question: true, needs: ['own-row', 'charts-sampled', 'voice-sampled'],
    text: () => [record.fields[0].label, record.fields[0].placeholder, ...record.fields[0].problems(''), ...record.fields[0].problems('nobody')],
  },
  { id: 'revisit-q', where: 'Decide, decision record', question: true, needs: ['own-row'], text: () => [record.revisitLegend, ...content.revisit.map(item => item.label)] },
  { id: 'record-saved', where: 'Decide', text: src => [...cardText(src.cards, 'degradation'), content.objective] },

  // ------------------------------------------------ Guard
  { id: 'guard-patch', where: 'Guard, Kite', speaker: 'kite', text: src => [src.patchWords] },
  { id: 'guard-compare', where: 'Guard, beside Kite’s patch', text: () => ['Compare Kite’s patch to your design', guard.diffUnavailable] },
  { id: 'guard-check-q', where: 'Guard, Kite', speaker: 'kite', text: () => [guard.checkQuestion] },
  { id: 'checks', where: 'Guard', question: true, needs: ['record-decision', 'patch-subscriber', 'docking-needs-answer'], text: src => src.checkLabels },
  { id: 'check-results', where: 'Guard', text: src => src.checkResults },
  { id: 'guard-correction', where: 'Guard, Kite', speaker: 'kite', text: src => [src.correctionWords] },
  { id: 'finished', where: 'Exercise room', text: () => [content.finished.text] },
];

/** Recorded lines that break a section 23 rule, for re-recording; none in Last Light. */
export const recordedBreaks = [];

/** Content strings the student never reads as a line on screen, each with why. */
export const offScreen = [
  ...card.parts.map(part => ({ text: part.text, why: 'The card as one Studio scenario, written into the design’s Architecture review, not shown in a step.' })),
  { text: 'Kite’s sampled frame', why: 'A further stimulus: Diagnose runs it under its own run label, and no button shows this name.' },
];

/** The one thing each step carries (section 23, rule 7). */
export const worthFindingOut = {
  listen: 'Eleven ticks of work and ten ticks a frame: someone must get less, and only the two air cards are beyond argument.',
  diagnose: 'Sampling alone does not save pod air: the tracker’s calls in turn bring its report to the processor last, so it finishes at tick 7.',
  design: 'Doubling storage moves the first lost position from frame 9 to 17 without rescuing the first deadline, and the processor’s scheduling can serve pod air second only once every report waits together.',
  decide: 'Every plan that meets the cards makes someone pay, Malik, Sophia or both, and pod air finishes exactly at tick 4 with no slack.',
  guard: 'Publishing pod air keeps the timing and loses docking’s answer; only the style check on the claim that docking calls pod air catches it.',
};

/** The words on screen for the guided path, built from the game's own modules, which the moments read. */
export function sources() {
  const table = qualityTable(entry, YOURS);
  const products = emptyProducts();
  products.design.optionId = YOURS;
  const extra = extraTables(entry, products);
  const draft = draftRecord(content, table, YOURS);
  const filled = { ...draft, fields: { 'who-pays': 'Malik gets 1 tick of voice instead of 3. He agreed that sampled voice is clear enough to steer by.' }, revisitIf: revisitChoices(content, YOURS).map(item => item.id) };
  const yours = options.find(option => option.id === YOURS).build(startingDesign());
  const words = entry.guardWords(yours);
  const readout = (model, stimulusId = 'frame') => frameReadout(measure(model, { stimulusId })).sentence;
  const tableWords = [
    ...table.columns.flatMap(column => [column.quality, column.scenario]), ...table.rows.flatMap(row => [row.label, ...row.cells.map(cell => cell.value)]),
    ...extra.flatMap(item => [item.caption, ...item.columns.flatMap(column => [column.quality, column.scenario]), ...item.rows.flatMap(row => [row.label, ...row.cells.map(cell => cell.value)])]),
  ];
  return {
    camera: cameraPrediction(cameraDesign({ heat: 'copy', optical: 'legacy', window: 600 }), false).prediction,
    scenario: lastLightScenario(crewScenario(content.missionIndex)), mission: missions[content.missionIndex], cards: content.handbook.cards,
    labels: interviewLabels(content), readout,
    instrumentWords: [FRAME_WORDS.title, FRAME_WORDS.late, FRAME_WORDS.answer, FRAME_WORDS.pause, FRAME_WORDS.shown, FRAME_WORDS.table, FRAME_WORDS.caption, ...FRAME_WORDS.headings, FRAME_WORDS.assumptions, ...FRAME_ASSUMPTIONS],
    // The guided path in Design: the scheduling first, then the connection, then the sampling.
    designRuns: [
      readout(withFrame(startingDesign(), { scheduling: 'deadline' })),
      readout(withFrame(startingDesign(), { scheduling: 'deadline', connection: 'call-for-pod-air' })),
      readout(yours),
    ],
    tableWords,
    recordWords: recordLines(filled, content).map(line => line.label + ': ' + line.text),
    patchWords: guard.patchText(words),
    checkLabels: [guard.checkQuestion, ...guard.checks(words).flatMap(check => [check.label, check.prediction])],
    checkResults: [...guard.checks(words).filter(check => !check.right).map(check => guard.weakPassed(words, check)), guard.chooseAnother, guard.rightFailed(words), guard.repairLabel, guard.repairPassed(words)],
    correctionWords: guard.correction(words),
  };
}

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, worthFindingOut, sources };

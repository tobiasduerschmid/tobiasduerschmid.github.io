// The Builders' Machine's ledger (design section 23): in the order a student meets them, every line on screen, from
// Mara's check-in through the interview, the five steps and the debrief's check, and what each moment adds to what
// the student knows (terms), has been told, has seen and has done. The shape is Dead Air's (dead-air-ledger.mjs);
// scripts/tests/stargazer-builders-machine.test.js walks it with what Dead Air carries in.
//
// The path is the guided one: every interview turn asked, the card written and compared, the plan committed once, the
// design changed from central control to delegated control with a version and an expiry time, a weak check chosen
// before the right one in Guard.
import { buildersMachine as content } from './builders-machine.mjs';
import { buildersMachineScenario } from './builders-machine-interview.mjs';
import { entry } from './builders-machine-entry.mjs';
import { probeReadout, PROBE_LEGEND, SHELL_ASSUMPTIONS, TRACE_ASSUMPTIONS } from '../probe-readout.mjs';
import { cards as handbookCards } from '../handbook-cards.mjs';
import { interviewLabels } from '../exercise-flow.mjs';
import { measuredResults, qualityTable } from '../quality-table.mjs';
import { draftRecord, recordLines } from '../decision-record.mjs';
import { emptyProducts } from '../voyage-save.mjs';

/** Words a line may use only once the moment `by` has introduced them; `carried` ones Dead Air introduced. */
export const vocabulary = [
  { id: 'scenario-card', pattern: /\bscenario card\b/i, by: 'carried' },
  { id: 'stimulus', pattern: /\bstimulus\b/i, by: 'carried' },
  { id: 'response-measure', pattern: /\bresponse measure\b/i, by: 'carried' },
  { id: 'availability', pattern: /\bavailability\b/i, by: 'carried' },
  { id: 'redundancy', pattern: /\bredundan/i, by: 'carried' },
  { id: 'heartbeat', pattern: /\bheartbeat\b/i, by: 'carried' },
  { id: 'process-control', pattern: /\bprocess.control\b/i, by: 'carried' },
  { id: 'sensor', pattern: /\bsensors?\b/i, by: 'carried' },
  { id: 'actuator', pattern: /\bactuator\b/i, by: 'carried' },
  { id: 'patch', pattern: /\bpatch\b/i, by: 'carried' },
  { id: 'decision-record', pattern: /\bdecision record\b/i, by: 'carried' },
  { id: 'studio', pattern: /\bStudio\b/, by: 'carried' },
  { id: 'shell', pattern: /\bshell\b/i, by: 'listen-intro' },
  { id: 'plate', pattern: /\bplates?\b/i, by: 'bridge' },
  { id: 'probe', pattern: /\bprobes?\b/i, by: 'bridge' },
  { id: 'shutter', pattern: /\bshutters?\b/i, by: 'a-probes' },
  { id: 'link', pattern: /\blink\b/i, by: 'a-link' },
  { id: 'relay', pattern: /\brelays?\b/i, by: 'a-link' },
  { id: 'clock', pattern: /\bclocks?\b/i, by: 'mara-intro' },
  { id: 'safety', pattern: /\bsafety\b/i, by: 'card-compare' },
  { id: 'ring', pattern: /\brings?\b/i, by: 'diagnose-intro' },
  { id: 'mirror', pattern: /\bmirrors?\b/i, by: 'diagnose-intro' },
  { id: 'rule', pattern: /\brule\b/i, by: 'diagnose-intro' },
  { id: 'peer-to-peer', pattern: /\bpeer-to-peer\b/i, by: 'between-q' },
  { id: 'central', pattern: /\bcentral\b/i, by: 'between-q' },
  { id: 'fault-isolation', pattern: /\bfault isolation\b/i, by: 'isolation-fb' },
  { id: 'authority', pattern: /\bauthority\b/i, by: 'design-intro' },
  { id: 'delegated', pattern: /\bdelegat\w*/i, by: 'design-intro' },
  { id: 'version', pattern: /\bversions?\b|\bplan [67]\b/i, by: 'design-intro' },
  { id: 'fixed-trace', pattern: /\bfixed trace\b/i, by: 'design-intro' },
  { id: 'expiry', pattern: /\bexpir(y|es|ed)\b/i, by: 'design-intro' },
  { id: 'changeability', pattern: /\bchangeability\b/i, by: 'record-fixed' },
  { id: 'safe-default', pattern: /\bsafe default\b/i, by: 'record-saved' },
];

/** What questions need, each with the moment that brings it and its kind: told, seen or done. */
export const facts = [
  { id: 'probes-20ms', kind: 'told', by: 'a-probes', text: 'All twelve shutters must open within 20 ms of the dim.' },
  { id: 'time-can-change', kind: 'told', by: 'a-change', text: 'Sophia may learn at the last moment that the dim comes early.' },
  { id: 'link-drops', kind: 'told', by: 'a-link', text: 'The link takes 100 ms each way, drops for all or one probe as the edge passes, and a relay can hold a message for minutes.' },
  { id: 'clocks-10ms', kind: 'told', by: 'a-clocks', text: 'Each probe’s clock is within 10 ms of the ship’s clock.' },
  { id: 'wrong-moment-worse', kind: 'told', by: 'a-worry', text: 'A shutter open at the wrong moment is worse than a missed dim; when in doubt, it stays closed.' },
  { id: 'card-written', kind: 'done', by: 'card-write', text: 'The student wrote every part of the scenario card.' },
  { id: 'shell-structure', kind: 'told', by: 'diagnose-intro', text: 'Eight plates in two rings; each plate senses, decides by the same rule and turns its own mirrors, and tells the next plate in its ring.' },
  { id: 'ring-a-kept-turning', kind: 'seen', by: 'shell-run', text: 'With ring B’s power cut, ring A turned 40 of 40 and ring B 20 of 40.' },
  { id: 'two-designs', kind: 'told', by: 'design-intro', text: 'Central control sends each command live; delegated control sends each probe a plan ahead.' },
  { id: 'repeated-plan', kind: 'told', by: 'design-intro', text: 'A plan repeats until it expires or the probe replaces it. Plan 6 used an earlier forecast.' },
  { id: 'plan', kind: 'done', by: 'plan-q', text: 'The student committed a plan in their own words.' },
  { id: 'central-misses', kind: 'seen', by: 'design-run', text: 'With the link down, central control opened no shutter.' },
  { id: 'design-passes', kind: 'seen', by: 'design-run', text: 'Delegated control with a version and an expiry time passed all three tests.' },
  { id: 'own-row', kind: 'seen', by: 'decide-table', text: 'Only the three measured results for the student’s design are visible.' },
  { id: 'own-explanation', kind: 'done', by: 'record-free', text: 'The student explains the two eleven-opening outcomes before seeing the comparison.' },
  { id: 'record-decision', kind: 'seen', by: 'record-fixed', text: 'The record’s decision gives every plan an expiry time.' },
  { id: 'patch-no-expiry', kind: 'seen', by: 'guard-patch', text: 'Kite kept the version and removed the expiry time.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  { id: 'ring-independent', by: 'shell-run', pattern: /\bring A turns its mirrors \d+ times of \d+|nothing in ring A waits\b/i },
  { id: 'shared-rule', by: 'blocker-q', pattern: /\b(one|a) (mistake|flaw)\b[^.]*\brule\b|\bshared way to (fail|be wrong)\b/i },
  { id: 'link-kills-central', by: 'design-run', pattern: /\bcommands? cannot cross the link\b|\bstay closed and the dim is missed\b/i },
  { id: 'delegated-passes', by: 'design-run', pattern: /\b12 of 12 open within\b/i },
  { id: 'no-expiry-acts', by: 'check-results', pattern: /\bon a plan that had been replaced\b|\b299 ms\b/i },
];

const turn = (scenario, id) => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
const person = (scenario, id) => scenario.stakeholders.find(item => item.id === id);
const choiceTexts = question => [question.prompt, ...question.choices.map(choice => choice.label)];
const feedbackTexts = question => question.choices.map(choice => choice.feedback);
const question = id => content.diagnose.questions.find(item => item.id === id);
const cardText = card => [card.term, card.definition, card.example, card.costs, card.promotes ?? '', ...(card.assumes ?? [])];
const interview = (id, who) => [
  { id: 'q-' + id, where: 'Crew interviews', speaker: 'student', text: src => [turn(src.scenario, 'bm-' + id).label] },
  { id: 'a-' + id, where: 'Crew interviews', speaker: who, text: src => [turn(src.scenario, 'bm-' + id).reply] },
];
const intro = (id, who) => ({ id, where: 'Crew interviews', speaker: who, text: src => [person(src.scenario, who).intro] });
const readoutWords = readout => [readout.title, readout.sentence, ...readout.numbers.flatMap(number => [number.label, number.value]),
  readout.caption, readout.table.caption, ...readout.table.head];

/**
 * Every moment in order. `src` (sources below) holds the words on screen, built from the game's own modules.
 */
export const moments = [
  // ------------------------------------------------ Mara's check-in, before Listen (the checks are earlier exercises')
  { id: 'bridge', where: 'Bridge', speaker: 'captain', text: () => [content.bridge.dialogue, content.bridge.recap] },
  { id: 'check-in-overload', where: 'Check-in, before Listen', speaker: 'engineer', text: () => [content.checkIns.framing.overload] },
  { id: 'check-in-queue', where: 'Check-in, before Listen', speaker: 'engineer', text: () => [content.checkIns.framing.queue] },

  // ------------------------------------------------ Listen
  { id: 'listen-intro', where: 'Listen', text: () => [content.words.listenIntro] },
  { id: 'listen-now', where: 'The Now line', text: src => [content.steps[0].next(src.products.empty, { heard: new Set() }).text] },
  { id: 'interview-ask', where: 'Crew interviews', text: src => [src.labels.askText] },
  intro('sophia-intro', 'hana'),
  ...interview('probes', 'hana'),
  ...interview('change', 'hana'),
  intro('malik-intro', 'pilot'),
  ...interview('link', 'pilot'),
  intro('mara-intro', 'engineer'),
  ...interview('clocks', 'engineer'),
  intro('captain-intro', 'captain'),
  ...interview('worry', 'captain'),
  { id: 'interview-done', where: 'Crew interviews', text: src => [src.labels.doneText] },
  {
    id: 'card-given', where: 'Listen, your scenario card',
    text: () => [content.card.title, content.card.intro, ...content.card.given.map(part => part.label + ': ' + part.text)],
  },
  {
    id: 'card-write', where: 'Listen, your scenario card', question: true, needs: ['probes-20ms', 'link-drops', 'wrong-moment-worse'],
    text: src => [...content.card.parts.flatMap(part => [part.label, part.hint, 'Check your ' + part.label.toLowerCase(),
      ...part.checklist.map(item => item.text), content.steps[0].next(src.products.written(part.id), { heard: new Set(['bm-probes']) }).text]),
    content.card.unsure, content.card.missing.write('Stimulus'), content.card.missing.check('Stimulus')],
  },
  { id: 'card-compare', where: 'Listen, the crew’s card', text: () => [content.card.compareLabel, content.card.missing.compare, content.card.compareIntro,
    ...content.card.parts.map(part => part.label + ': ' + part.model), content.card.statement] },

  // ------------------------------------------------ Diagnose: reading the builders' shell
  { id: 'reveal-console', where: 'Kite, in the coach panel (mission mode)', speaker: 'kite', text: () => [content.console.reveals[0].kite] },
  { id: 'diagnose-intro', where: 'Diagnose', text: () => [content.words.diagnoseIntro] },
  { id: 'prediction-q', where: 'Diagnose', question: true, needs: ['shell-structure'], text: src => [...choiceTexts(content.diagnose.prediction), src.nowLines.diagnose[0]] },
  { id: 'run-shell', where: 'Diagnose', text: src => [content.diagnose.run.label, src.nowLines.diagnose[1]] },
  { id: 'shell-run', where: 'Diagnose, shell instrument', text: src => [content.diagnose.run.regionLabel, ...readoutWords(src.shell), ...SHELL_ASSUMPTIONS] },
  { id: 'prediction-fb', where: 'Diagnose', text: () => feedbackTexts(content.diagnose.prediction) },
  { id: 'between-q', where: 'Diagnose', question: true, needs: ['shell-structure', 'ring-a-kept-turning'], text: src => [...choiceTexts(question('between')), src.nowLines.diagnose[2]] },
  { id: 'between-fb', where: 'Diagnose', text: () => feedbackTexts(question('between')) },
  { id: 'inside-q', where: 'Diagnose', question: true, needs: ['shell-structure', 'loop-roles'], text: src => [...choiceTexts(question('inside')), src.nowLines.diagnose[3]] },
  { id: 'inside-fb', where: 'Diagnose', text: () => feedbackTexts(question('inside')) },
  { id: 'isolation-q', where: 'Diagnose', question: true, needs: ['ring-a-kept-turning', 'shell-structure'], text: src => [...choiceTexts(question('isolation')), src.nowLines.diagnose[4]] },
  { id: 'isolation-fb', where: 'Diagnose', text: () => feedbackTexts(question('isolation')) },
  { id: 'blocker-q', where: 'Diagnose', question: true, needs: ['shell-structure', 'shared-rail'], text: src => [...choiceTexts(question('blocker')), src.nowLines.diagnose[5]] },
  { id: 'blocker-fb', where: 'Diagnose', text: () => feedbackTexts(question('blocker')) },
  { id: 'diagnose-named', where: 'Diagnose, the card that arrives', text: src => ['What you watched has a name: Peer-to-peer.', ...cardText(src.card('peer-to-peer'))] },

  // ------------------------------------------------ Design
  { id: 'design-intro', where: 'Design', text: () => [content.words.designIntro, content.card.statement] },
  { id: 'design-frame', where: 'Design, Studio frame (locked)', text: () => ['The Deployment view of the twelve probes, with central control as the crew first wired it.'] },
  {
    id: 'plan-q', where: 'Design, coach panel', question: true, needs: ['two-designs', 'link-drops', 'wrong-moment-worse'],
    text: src => {
      const { plan } = content.design;
      return [src.nowLines.design[0], plan.title, plan.intro, plan.label, plan.hint, plan.commitLabel, plan.missing];
    },
  },
  { id: 'plan-committed', where: 'Design, coach panel', text: src => [content.design.plan.committed, 'Your plan: ' + content.design.plan.sentence(src.plan)] },
  {
    id: 'coach-tasks', where: 'Design, coach panel',
    text: src => [...content.design.tasks.flatMap(task => [task.text, task.now]), src.nowLines.design[1],
      ...content.design.simpleControls.flatMap(control => [control.legend, ...control.choices.map(item => item.label)]),
      content.words.stimulusGroupLabel, ...content.stimuli.filter(stimulus => !stimulus.further).map(stimulus => stimulus.label)],
  },
  {
    id: 'design-run', where: 'Design, probe instrument',
    text: src => [...src.designReadouts.flatMap(readoutWords), ...PROBE_LEGEND.map(item => item.word), ...TRACE_ASSUMPTIONS],
  },
  { id: 'why-q', where: 'Design, coach panel', question: true, needs: ['design-passes', 'two-designs'], text: src => [...choiceTexts(content.design.why), src.nowLines.design[2]] },
  { id: 'why-fb', where: 'Design, coach panel', text: () => feedbackTexts(content.design.why) },

  // ------------------------------------------------ Decide
  { id: 'decide-plan', where: 'Decide', text: src => ['Your plan in Design: ' + content.design.plan.sentence(src.plan)] },
  { id: 'decide-table', where: 'Decide, your results', text: src => [content.words.decideIntro, content.record.comparison.caption, ...src.ownRow, ...content.table.notes] },
  {
    id: 'record-free', where: 'Decide, decision record', question: true, needs: ['own-row', 'design-passes', 'wrong-moment-worse', 'time-can-change'],
    text: () => [content.steps[3].next().text, content.record.title, content.record.fields[0].label, content.record.fields[0].placeholder,
      ...content.record.fields[0].problems(''), content.record.comparison.label],
  },
  {
    id: 'record-fixed', where: 'Decide, compare and revise', needs: ['own-explanation'],
    text: src => [...src.tableWords, content.record.comparison.title, ...content.record.comparison.feedback, content.record.comparison.details, ...src.recordWords],
  },
  {
    id: 'record-saved', where: 'Decide, the cards that arrive',
    text: src => [...['delegated-authority', 'safe-default', 'trade-off'].flatMap(id => cardText(src.card(id))), content.objective],
  },

  // ------------------------------------------------ Guard
  { id: 'guard-patch', where: 'Guard, Kite', speaker: 'kite', text: src => [src.guard.patch] },
  { id: 'guard-compare', where: 'Guard, beside Kite’s patch', text: () => ['Compare Kite’s patch to your design', content.guard.diffUnavailable] },
  { id: 'guard-check-q', where: 'Guard, Kite', speaker: 'kite', text: () => [content.guard.checkQuestion()] },
  { id: 'checks', where: 'Guard', question: true, needs: ['record-decision', 'patch-no-expiry', 'link-drops', 'repeated-plan'], text: src => [...src.guard.checks, src.nowLines.guard[0]] },
  { id: 'weak-check', where: 'Guard, choose again', text: src => src.guard.weak },
  { id: 'check-results', where: 'Guard', text: src => [...src.guard.results, ...readoutWords(src.guard.missed)] },
  { id: 'revisit-table', where: 'Decide, if reopened after the cutoff test', text: src => src.guard.newRow },
  { id: 'guard-correction', where: 'Guard, Kite', speaker: 'kite', text: src => [src.nowLines.guard[1], src.guard.correction] },
  { id: 'finished', where: 'Exercise room', text: () => [content.finished.text] },

  // ------------------------------------------------ The debrief asks this exercise's own check
  {
    id: 'debrief-check', where: 'Debrief', question: true, needs: ['design-passes', 'patch-no-expiry'],
    text: () => content.checks.flatMap(check => [check.prompt, ...check.choices.flatMap(item => [item.label, item.feedback])]),
  },
];

/** Recorded lines that break a section 23 rule, for re-recording. Every line of this exercise is new. */
export const recordedBreaks = [];

/** Content strings the student never reads as a line on screen, each with why. */
export const offScreen = [
  { text: 'Cut ring B’s power in the shell', why: 'A further stimulus: Diagnose runs it under its own button label, “Cut ring B’s power”.' },
  { text: 'Revise my plan', why: 'Design shows a revise button for its built-in plan only; a free plan cannot be revised until the shared Design step offers it.' },
]

/** The one thing each step carries (section 23, rule 7). */
export const worthFindingOut = {
  listen: 'The student can write a measurable card unaided, and the crew’s card shows what a test of it would count: 20 ms, and never at another moment.',
  diagnose: 'Ring A made its own 40 turns while each B plate missed 20. That shows fault isolation. Judging service needs a target for the whole shell.',
  design: 'Who holds the authority decides what a cut link does: central control opens no shutter, a plan the probes already hold opens all twelve.',
  decide: 'Eleven openings fail the availability test but can pass the safety test. Sophia loses the ability to change an isolated probe’s plan.',
  guard: 'Authority without an expiry outlives its plan: the link and late-command tests pass Kite’s patch, and only cutting one probe off catches it.',
};

/** The words on screen for the guided path, built from the game's own modules, which the moments read. */
export function sources() {
  const optionId = 'delegated';
  const build = id => entry.design.options.find(option => option.id === id).build();
  const readout = (id, stimulusId) => probeReadout(entry.measuring.measure(build(id), { stimulusId }));
  const table = qualityTable(entry, optionId);
  const tableWords = data => [...data.columns.flatMap(column => [column.quality, column.scenario]),
    ...data.rows.flatMap(row => [row.label, ...row.cells.map(cell => cell.value)])];
  const checked = qualityTable(entry, optionId, { guard: { checks: [{ checkId: 'cut-off', passed: false }] } });
  const noExpiry = checked.rows.find(row => row.optionId === 'delegated-no-expiry');
  const record = { ...draftRecord(content, table, optionId), fields: { free: 'The student’s own words.' } };
  const design = build(optionId);
  const words = entry.guardWords(design);
  const { guard } = content;
  const checks = guard.checks(words);
  const cards = [...content.handbook.cards, ...handbookCards];

  // Products along the guided path, for the Now lines.
  const empty = emptyProducts();
  const written = partId => {
    const products = emptyProducts();
    const parts = Object.fromEntries(content.card.parts.map(part => [part.id, 'Written by the student.']));
    delete parts[partId];
    products.card.written = { parts, marked: [], compared: false };
    return products;
  };
  const diagnosed = (step, fill) => {
    const products = emptyProducts();
    fill(products);
    return step.next(products, { heard: new Set() }).text;
  };
  const [, diagnoseStep, designStep, , guardStep] = content.steps;
  const plan = { text: 'Delegated, because a plan the probes already hold does not need the link at the dim.' };
  return {
    scenario: buildersMachineScenario(), labels: interviewLabels(content),
    products: { empty, written },
    card: id => cards.find(item => item.id === id),
    shell: probeReadout(entry.measuring.measure(entry.design.startingDesign(), { stimulusId: 'ring-b-power' })),
    designReadouts: [['central', 'link-fails'], ['central', 'late-command'], ['central', 'cut-off-probe'],
      ['delegated', 'link-fails'], ['delegated', 'late-command'], ['delegated', 'cut-off-probe']].map(([id, stimulusId]) => readout(id, stimulusId)),
    plan,
    nowLines: {
      diagnose: [
        diagnosed(diagnoseStep, () => {}),
        diagnosed(diagnoseStep, products => { products.diagnose.prediction = { choice: 'keeps-turning', correct: true, tries: 1 }; }),
        diagnosed(diagnoseStep, products => { products.diagnose.prediction = { correct: true }; products.diagnose.ranBroken = true; }),
        ...['inside', 'isolation', 'blocker'].map((id, index, ids) => diagnosed(diagnoseStep, products => {
          products.diagnose.prediction = { correct: true };
          products.diagnose.ranBroken = true;
          for (const done of ['between', ...ids.slice(0, index)]) products.diagnose.questions[done] = { correct: true };
        })),
      ],
      design: [
        diagnosed(designStep, () => {}),
        diagnosed(designStep, products => { products.design.plans = [plan]; products.design.optionId = 'central'; }),
        diagnosed(designStep, products => {
          Object.assign(products.design, { plans: [plan], optionId, meetsCard: true,
            runs: ['link-fails', 'late-command', 'cut-off-probe'].map(stimulusId => ({ optionId, stimulusId })) });
        }),
      ],
      guard: [
        diagnosed(guardStep, () => {}),
        diagnosed(guardStep, products => { products.guard.checks = [{ checkId: 'cut-off', passed: false }]; }),
      ],
    },
    ownRow: tableWords(measuredResults(table)),
    tableWords: tableWords(table),
    recordWords: recordLines(record, content).map(line => line.label + ': ' + line.text),
    guard: {
      patch: guard.patchText(words),
      checks: checks.flatMap(check => [check.label, check.prediction]),
      weak: [...checks.filter(check => !check.right).map(check => guard.weakPassed(words, check)), guard.chooseAnother],
      results: [guard.rightFailed(words), guard.repairLabel, guard.repairPassed(words)],
      newRow: [noExpiry.label, ...noExpiry.cells.map(cell => cell.value)],
      missed: probeReadout(entry.measuring.measure(entry.design.kitePatch(design).design, { stimulusId: guard.missedStimulus(words) })),
      correction: guard.correction(words),
    },
  };
}

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, worthFindingOut, sources };

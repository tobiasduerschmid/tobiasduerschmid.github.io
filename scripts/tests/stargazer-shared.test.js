// The parts of Stargazer every exercise shares: the registry through which the shared modules reach an exercise,
// the contract an exercise module meets (docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md,
// "Contract as built"), and the save, version 2, with its migration of version 1.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const load = file => import('../../js/voidbound/' + file);
const right = choice => ({ choice, correct: true, tries: 1 });

// ---------------------------------------------------------------- The registry

test('the registry finds Dead Air by id, by mission and as the first', async () => {
  const { exercises, exerciseById, exerciseForMission, nextExercise } = await load('exercise-registry.mjs');
  assert.equal(exercises[0].content.id, 'dead-air');
  assert.equal(exerciseById('dead-air'), exercises[0]);
  assert.equal(exerciseById('no-such-exercise'), null);
  assert.equal(exerciseForMission(0).content.id, 'dead-air');
  assert.equal(exerciseForMission(exercises.length + 3), null);
  assert.equal(nextExercise('dead-air'), exercises[1] ?? null);
});

test('the voyage plays the five exercises in order, each at its mission', async () => {
  const { exercises, exerciseForMission, nextExercise } = await load('exercise-registry.mjs');
  const ids = ['dead-air', 'new-instrument', 'keep-watching', 'last-light', 'builders-machine'];
  assert.deepEqual(exercises.map(exercise => exercise.content.id), ids);
  ids.forEach((id, index) => assert.equal(exerciseForMission(index).content.id, id));
  assert.equal(nextExercise('builders-machine'), null);
});

test('every registered exercise has its own id, number and mission', async () => {
  const { exercises } = await load('exercise-registry.mjs');
  for (const field of ['id', 'number', 'missionIndex']) {
    const values = exercises.map(exercise => exercise.content[field]);
    assert.equal(new Set(values).size, values.length, field + ' is unique');
  }
  assert.deepEqual(exercises.map(exercise => exercise.content.number), exercises.map((_, index) => index + 1), 'numbered in order');
});

test('loading an entry gives the exercise’s architecture, measuring and instrument behind the same content', async () => {
  const { exercises, loadEntry } = await load('exercise-registry.mjs');
  const entry = await loadEntry('dead-air');
  assert.equal(entry.content, exercises[0].content);
  assert.equal(entry.scenario, exercises[0].scenario);
  const design = entry.design.startingDesign();
  assert.equal(entry.design.recognise(design).optionId, 'as-found');
  assert.equal(entry.measuring.meetsCard(entry.measuring.measureAll(design)), false);
  assert.match(entry.instrument.readout(entry.measuring.measure(design, { stimulusId: 'rail-a' }), design).sentence, /^Rail A fails/);
  await assert.rejects(loadEntry('no-such-exercise'), /no exercise no-such-exercise/);
});

test('the registry stays light: it loads no simulation engine until an entry is loaded', () => {
  const source = readFileSync(path.join(root, 'js/voidbound/exercise-registry.mjs'), 'utf8');
  const statics = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map(match => match[1]);
  assert.ok(statics.includes('./exercises/dead-air.mjs'));
  // Only each exercise's content module, which is data; its design, measuring and instrument load with its entry.
  for (const file of statics) assert.match(file, /^\.\/exercises\/[a-z-]+(?<!-entry|-design|-ledger|-log)\.mjs$/, file);
});

// ---------------------------------------------------------------- The contract

test('every registered exercise meets the contract', async () => {
  const { loadEntries } = await load('exercise-registry.mjs');
  const { contractProblems } = await load('exercise-contract.mjs');
  const entries = await loadEntries();
  assert.ok(entries.length >= 1);
  for (const entry of entries) assert.deepEqual(contractProblems(entry, entries), [], entry.content.id);
});

test('the contract names what an entry lacks, in words', async () => {
  const { loadEntry } = await load('exercise-registry.mjs');
  const { contractProblems } = await load('exercise-contract.mjs');
  // Dead Air as the step views show it: its places replace the card and plan views the contract asks about here.
  const deadAirEntry = await loadEntry('dead-air');
  const entry = { ...deadAirEntry, content: { ...deadAirEntry.content, places: undefined } };
  const problems = changed => contractProblems(changed, [changed]).join(' ');
  const steps = { ...entry, content: { ...entry.content, steps: entry.content.steps.slice(0, 4) } };
  assert.match(problems(steps), /dead-air: content\.steps must have the ids listen, diagnose, design, decide and guard, in that order\./);
  assert.match(problems({ ...entry, design: { ...entry.design, recognise: undefined } }), /dead-air: design\.recognise must be a function\./);
  const twoRight = structuredClone(entry.content.card.quality.choices).map(choice => ({ ...choice, correct: true }));
  const card = { ...entry.content.card, quality: { ...entry.content.card.quality, choices: twoRight } };
  assert.match(problems({ ...entry, content: { ...entry.content, card } }), /card\.quality must have exactly one correct choice/);
  const mode = { ...entry, content: { ...entry.content, card: { ...entry.content.card, mode: 'rank-and-write' } } };
  assert.match(problems(mode), /card mode rank-and-write needs views\.card/);
  assert.doesNotMatch(problems({ ...mode, views: { card: () => ({}) } }), /views\.card/, 'an exercise that builds its own card meets the contract');
  const plan = { ...entry, content: { ...entry.content, design: { ...entry.content.design, plan: { ...entry.content.design.plan, kind: 'free' } } } };
  assert.match(problems(plan), /plan kind free needs views\.plan/);
  const noDecision = structuredClone(entry.content.options.map(({ decision, ...rest }) => rest));
  assert.match(problems({ ...entry, content: { ...entry.content, options: noDecision } }), /option passive-redundancy meets the card and needs a decision/);
});

test('an exercise without a coach passes the contract with stuck null', async () => {
  const { loadEntry } = await load('exercise-registry.mjs');
  const { contractProblems } = await load('exercise-contract.mjs');
  const entry = await loadEntry('dead-air');
  const noCoach = { ...entry, content: { ...entry.content, design: { ...entry.content.design, stuck: null } } };
  assert.deepEqual(contractProblems(noCoach, [noCoach]), []);
});

test('no shared module imports an exercise directly', () => {
  const dir = path.join(root, 'js/voidbound');
  // An exercise's own measuring adapter, readout and instrument (measure-*.mjs, *-readout.mjs, *-instrument.mjs; Dead
  // Air's measure.mjs and air-instrument.mjs predate the names), and the registry.
  const ownedByAnExercise = file => file === 'exercise-registry.mjs' || /^measure(-[a-z-]+)?\.mjs$|-(readout|instrument)\.mjs$/.test(file);
  const shared = readdirSync(dir).filter(file => file.endsWith('.mjs') && !ownedByAnExercise(file));
  const direct = shared.filter(file => /from '\.\/exercises\/|import\('\.\/exercises\//.test(readFileSync(path.join(dir, file), 'utf8')));
  assert.deepEqual(direct, []);
});

// ---------------------------------------------------------------- The save, version 2

function memoryStorage() {
  const items = new Map();
  return {
    getItem: key => items.has(key) ? items.get(key) : null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => { items.delete(key); },
  };
}

// A version 1 voyage of a student mid-way through Dead Air's Design, as the game saved it before version 2.
function versionOne() {
  return {
    version: 1,
    products: {
      'dead-air': {
        card: { stimulus: right('any-rail'), measure: right('from-last-command'), quality: right('availability') },
        diagnose: { prediction: right('coast-then-stop'), ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') },
        design: {
          model: { title: 'x' }, readiness: 'active', readinessChosen: true, optionId: 'active-redundancy', meetsCard: true,
          spareHostAnswer: null, why: right('different-rails'), plans: [{ rail: 'RailB', reason: 'no-shared-rail' }],
          runs: [{ optionId: 'active-redundancy', stimulusId: 'rail-a' }],
        },
        decide: { draft: null, record: null, evidenceRun: null, sheetWritten: false },
        guard: { brokenLine: null, checks: [], done: false },
      },
    },
    sheet: [{ quality: 'Availability', value: '2 ticks' }],
    handbook: { arrived: ['scenario'], unread: ['scenario'] },
    checkIns: [{ lesson: 'air', due: 'exercise-2', from: 'dead-air' }],
    interviews: { 'dead-air': { version: 1, speaker: 'engineer' } },
  };
}

test('a version 1 voyage migrates without loss', async () => {
  const { parseVoyage, SAVE_VERSION } = await load('voyage-save.mjs');
  assert.equal(SAVE_VERSION, 2);
  const v2 = parseVoyage(JSON.stringify(versionOne()));
  const p = v2.products['dead-air'];
  assert.equal(v2.version, 2);
  assert.equal(v2.current, 'dead-air');
  assert.deepEqual(p.card, { stimulus: right('any-rail'), measure: right('from-last-command'), quality: right('availability'), written: null, ranking: null });
  assert.deepEqual(p.diagnose, { prediction: right('coast-then-stop'), ranBroken: true, questions: { 'loop-part': right('controller'), blocker: right('shared-rail') } });
  assert.deepEqual([p.design.controls, p.design.controlsChosen], [{ readiness: 'active' }, ['readiness']]);
  assert.deepEqual(p.design.answers, {});
  assert.deepEqual([p.design.plans, p.design.runs, p.design.optionId, p.design.why], [
    [{ rail: 'RailB', reason: 'no-shared-rail' }], [{ optionId: 'active-redundancy', stimulusId: 'rail-a' }], 'active-redundancy', right('different-rails')]);
  for (const gone of ['readiness', 'readinessChosen', 'spareHostAnswer']) assert.equal(gone in p.design, false, gone);
  assert.deepEqual(p.decide.predictions, {});
  assert.deepEqual(v2.checkIns, [{ lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] }]);
  assert.deepEqual(v2.console, { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} });
  assert.deepEqual(v2.calledIn, {});
  assert.deepEqual([v2.sheet, v2.handbook, v2.interviews], [versionOne().sheet, versionOne().handbook, versionOne().interviews]);
});

test('a version 1 spare-host answer and an unchosen readiness migrate as well', async () => {
  const { parseVoyage } = await load('voyage-save.mjs');
  const v1 = versionOne();
  Object.assign(v1.products['dead-air'].design, { readiness: 'passive', readinessChosen: false, spareHostAnswer: right('RailA') });
  const { design } = parseVoyage(JSON.stringify(v1)).products['dead-air'];
  assert.deepEqual([design.controls, design.controlsChosen, design.answers], [{ readiness: 'passive' }, [], { 'find-spare': right('RailA') }]);
});

test('the migrated Dead Air products open the same step', async () => {
  const { parseVoyage } = await load('voyage-save.mjs');
  const { openStep } = await load('exercise-loop.mjs');
  const { deadAir } = await load('exercises/dead-air.mjs');
  const view = { pins: new Set(['outage', 'wiring', 'air-need', 'coast']) };
  const v2 = parseVoyage(JSON.stringify(versionOne()));
  assert.equal(openStep(deadAir, v2.products['dead-air'], view), 'decide');
  const v1 = versionOne();
  v1.products['dead-air'].design.readinessChosen = false;
  assert.equal(openStep(deadAir, parseVoyage(JSON.stringify(v1)).products['dead-air'], view), 'design', 'the readiness task is open again');
  v1.products['dead-air'].diagnose.blocker = { choice: 'slow-spare', correct: false, tries: 1 };
  assert.equal(openStep(deadAir, parseVoyage(JSON.stringify(v1)).products['dead-air'], view), 'diagnose');
});

test('a version 3 or broken save starts fresh, and a saved version 2 round-trips', async () => {
  const { parseVoyage, emptyVoyage, saveVoyage, loadVoyage } = await load('voyage-save.mjs');
  assert.deepEqual(parseVoyage(JSON.stringify({ ...emptyVoyage(), version: 3 })), emptyVoyage());
  assert.deepEqual(parseVoyage('not json'), emptyVoyage());
  assert.deepEqual(parseVoyage(JSON.stringify({ version: 1 })), emptyVoyage(), 'a version 1 save without products');
  const storage = memoryStorage();
  const voyage = emptyVoyage();
  voyage.products['dead-air'].design.controls.readiness = 'active';
  voyage.console.revealed.push('run');
  saveVoyage(voyage, storage);
  assert.deepEqual(loadVoyage(storage), voyage);
});

test('a version 2 save from before a product slot existed gets that slot empty', async () => {
  const { parseVoyage, emptyVoyage } = await load('voyage-save.mjs');
  const old = emptyVoyage();
  delete old.products['dead-air'].card.ranking;
  delete old.products['dead-air'].decide.predictions;
  delete old.console;
  const parsed = parseVoyage(JSON.stringify(old));
  assert.equal(parsed.products['dead-air'].card.ranking, null);
  assert.deepEqual(parsed.products['dead-air'].decide.predictions, {});
  assert.deepEqual(parsed.console, emptyVoyage().console);
});

test('products of a later exercise are created on first use', async () => {
  const { emptyVoyage, emptyProducts, ensureProducts } = await load('voyage-save.mjs');
  const voyage = emptyVoyage();
  const products = ensureProducts(voyage, 'new-instrument');
  assert.deepEqual(products, emptyProducts());
  assert.equal(ensureProducts(voyage, 'new-instrument'), products, 'the same products the second time');
  assert.equal(voyage.interviews['new-instrument'], null);
});

// ---------------------------------------------------------------- The loop over any exercise

test('first tries follow a question’s path into the products', async () => {
  const { firstTries } = await load('exercise-loop.mjs');
  const exercise = { questions: [['card', 'stimulus'], ['diagnose', 'questions', 'blocker'], ['design', 'why']] };
  const products = { card: { stimulus: right('a') }, diagnose: { questions: { blocker: right('b') } }, design: { why: null } };
  assert.deepEqual(firstTries(exercise, products), { asked: 2, right: 2 });
  products.diagnose.questions.blocker = { choice: 'c', correct: true, tries: 2 };
  assert.deepEqual(firstTries(exercise, products), { asked: 2, right: 1 });
});

// A Dead Air product set with Listen finished: every card question right. The view's pins fill the card.
function finishedListenProducts(emptyProducts) {
  const products = emptyProducts();
  Object.assign(products.card, { stimulus: right('any-rail'), measure: right('from-last-command'), quality: right('availability') });
  return products;
}
const listenView = () => ({ pins: new Set(['outage']) });

test('a pending preface keeps Listen open and leads the Now line', async () => {
  const { nowLine, openStep } = await load('exercise-loop.mjs');
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const products = finishedListenProducts(emptyProducts);
  const view = { ...listenView(), preface: { pending: [{ kind: 'check-in', text: 'answer Mara’s check-in', where: 'Listen' }] } };
  assert.equal(openStep(deadAir, products, view), 'listen');
  assert.deepEqual(nowLine(deadAir, products, view), { stepId: 'listen', text: 'Next: answer Mara’s check-in', where: 'Listen' });
  assert.equal(openStep(deadAir, products, { ...view, preface: { pending: [] } }), 'diagnose');
  assert.equal(openStep(deadAir, products, listenView()), 'diagnose', 'a view without a preface has nothing pending');
  // The preface comes before the card: an unfinished card still names the check-in first.
  assert.equal(nowLine(deadAir, emptyProducts(), view).text, 'Next: answer Mara’s check-in');
});

test('the step rail and a step’s own done agree with the gated loop', async () => {
  const { stepStates, stepDone } = await load('exercise-loop.mjs');
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const products = finishedListenProducts(emptyProducts);
  const view = { ...listenView(), preface: { pending: [{ kind: 'called-in', text: 'read what was called in', where: 'Listen' }] } };
  assert.equal(stepDone(deadAir, 'listen', products, view), false);
  assert.equal(stepDone(deadAir, 'listen', products, listenView()), true);
  assert.deepEqual(stepStates(deadAir, products, view).map(step => step.state), ['open', 'locked', 'locked', 'locked', 'locked']);
});

// ---------------------------------------------------------------- Counted evidence and predicted cells

test('parts touched are read off the Studio’s differences', async () => {
  const { partsTouched } = await load('design-checks.mjs');
  const { passiveDesign, activeDesign } = await load('exercises/dead-air-design.mjs');
  assert.deepEqual(partsTouched(passiveDesign('RailA', 'RailA'), passiveDesign('RailA', 'RailA')), { added: [], removed: [], changed: [] });
  assert.deepEqual(partsTouched(passiveDesign('RailA', 'RailA'), passiveDesign('RailA', 'RailB')),
    { added: [], removed: [], changed: ['tacticApplications:warmSpare'] });
  const toActive = partsTouched(passiveDesign('RailA', 'RailB'), activeDesign('RailA', 'RailB'));
  assert.ok(toActive.added.length + toActive.removed.length > 0, 'a change of tactic adds or removes parts');
  for (const part of [...toActive.added, ...toActive.removed, ...toActive.changed]) assert.match(part, /^\w+(:[\w-]+)?$/, part);
});

test('the module check names a layer bypass', async () => {
  const { moduleViolations } = await load('design-checks.mjs');
  const { passiveDesign } = await load('exercises/dead-air-design.mjs');
  const modules = [{ id: 'consoles', layer: 4, uses: ['services'] }, { id: 'services', layer: 3, uses: ['messaging', 'radio'] },
    { id: 'messaging', layer: 2, uses: ['radio'] }, { id: 'radio', layer: 1 }];
  const found = moduleViolations({ ...passiveDesign('RailA', 'RailB'), review: { modules } });
  assert.deepEqual(found.map(item => item.id), ['services']);
  assert.match(found[0].message, /uses radio on layer 1/);
  assert.deepEqual(moduleViolations(passiveDesign('RailA', 'RailB')), [], 'a design without modules breaks no module rule');
});

test('the style check reports nothing for a design that claims no style', async () => {
  const { styleViolations } = await load('design-checks.mjs');
  const { passiveDesign } = await load('exercises/dead-air-design.mjs');
  assert.deepEqual(styleViolations(passiveDesign('RailA', 'RailB')), []);
});

// A test-only entry over Dead Air's architecture: one predicted counted column and one argued column.
async function predictingEntry() {
  const { loadEntry } = await load('exercise-registry.mjs');
  const dead = await loadEntry('dead-air');
  const columns = [
    {
      id: 'touched', quality: 'Modifiability', scenario: 'Parts the change touched', evidence: 'counted',
      cell(all, option, context) {
        const { added, removed, changed } = context.checks.partsTouched(context.startingDesign, context.design);
        const count = added.length + removed.length + changed.length;
        return { value: String(count), rank: count };
      },
      predict: { choices: [{ id: 'one', label: 'One part' }, { id: 'several', label: 'Several parts' }], correct: optionId => optionId === 'passive-redundancy' ? 'one' : 'several' },
    },
    { id: 'said', quality: 'Testability', scenario: 'Exercising the recovery path', evidence: 'argued', cell: () => ({ value: 'Argued', rank: 0 }) },
  ];
  return { ...dead, content: { ...dead.content, table: { ...dead.content.table, columns } } };
}

test('a predicted cell stays hidden in the student’s row until predicted', async () => {
  const { qualityTable } = await load('quality-table.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const entry = await predictingEntry();
  const products = emptyProducts();
  const before = qualityTable(entry, 'passive-redundancy', products);
  assert.deepEqual(before.pending, ['touched']);
  const yours = before.rows.find(row => row.isYours);
  assert.deepEqual(yours.cells[0], { columnId: 'touched', evidence: 'counted', value: null, rank: null, hidden: true });
  assert.equal(yours.cells[1].value, 'Argued', 'an argued cell is never hidden');
  assert.ok(before.rows.filter(row => !row.isYours).every(row => !row.cells[0].hidden), 'other rows show their cells');
  products.decide.predictions.touched = { choice: 'one', correct: true };
  const after = qualityTable(entry, 'passive-redundancy', products);
  assert.deepEqual(after.pending, []);
  assert.equal(after.rows.find(row => row.isYours).cells[0].value, '1', 'the counted cell is computed from the Studio’s differences');
});

test('Decide stays open while a predicted cell is pending', async () => {
  const { openStep } = await load('exercise-loop.mjs');
  const entry = await predictingEntry();
  const { products } = await deadAirFinished();
  const view = { pins: new Set(['outage']) };
  assert.equal(openStep(entry.content, products, view), 'decide');
  products.decide.predictions.touched = { choice: 'several', correct: false };
  assert.equal(openStep(entry.content, products, view), 'finished', 'a wrong prediction is still a prediction');
  const { deadAir } = await load('exercises/dead-air.mjs');
  delete products.decide.predictions.touched;
  assert.equal(openStep(deadAir, products, view), 'finished', 'Dead Air predicts no cell');
});

// Dead Air's products, finished with the warm spare, built from the game's modules.
async function deadAirFinished() {
  const { finishedDeadAirVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const voyage = await finishedDeadAirVoyage('passive');
  return { voyage, products: voyage.products['dead-air'] };
}

test('the costs are weighed against the row the exercise names', async () => {
  const { costsAgainst } = await load('quality-table.mjs');
  const row = (optionId, label, meetsCard, ranks) => ({ optionId, label, meetsCard, cells: ranks.map((rank, index) => ({ columnId: 'c' + index, value: String(rank), rank, evidence: 'measured' })) });
  const table = {
    columns: [{ scenario: 'Wait' }, { scenario: 'Power' }],
    rows: [row('mine', 'Mine', true, [5, 1]), row('cheap', 'Cheap', true, [1, 1]), row('strong', 'Strong', true, [9, 0])],
  };
  assert.deepEqual(costsAgainst(table, 'mine').map(cost => cost.columnId), ['c0'], 'the first other passing row by default');
  table.compareWith = () => 'strong';
  assert.deepEqual(costsAgainst(table, 'mine').map(cost => cost.columnId), ['c1']);
  assert.match(costsAgainst(table, 'mine')[0].text, /with Strong$/);
});

// ---------------------------------------------------------------- The crew interview's recordings

test('the interview asks for no recording of a person or turn marked unrecorded', async () => {
  const { crewRecordings, questionClip } = await load('interviewer.mjs');
  const scenario = {
    stakeholders: [
      { id: 'engineer', intro: 'Recorded opening.', turns: [{ id: 'old', label: 'Old?', reply: 'Old.' }, { id: 'new', label: 'New?', reply: 'New.', unrecorded: true }] },
      { id: 'pilot', intro: 'A new opening.', unrecorded: true, turns: [{ id: 'fresh', label: 'Fresh?', reply: 'Fresh.' }] },
    ],
  };
  const clips = Object.keys(crewRecordings(3, scenario));
  assert.ok(clips.includes('engineer/intro'));
  assert.ok(clips.includes('engineer/old'));
  for (const clip of ['engineer/new', 'pilot/intro', 'pilot/fresh']) assert.ok(!clips.includes(clip), clip + ' has no recording');
  assert.ok(clips.some(clip => clip.endsWith('/old')), 'the student’s question for a recorded turn');
  assert.ok(!clips.some(clip => /\/(new|fresh)$/.test(clip) && clip.startsWith('student/')), 'no question clip for an unrecorded turn');
  assert.equal(typeof questionClip, 'function');
});

test('the interview’s pin wording fits a card the student writes', async () => {
  const { interviewLabels } = await load('exercise-flow.mjs');
  const { exerciseById } = await load('exercise-registry.mjs');
  const chosen = interviewLabels(exerciseById('dead-air').content);
  assert.match(chosen.doneText, /Every part of the card has a quote/);
  const written = interviewLabels(exerciseById('builders-machine').content);
  for (const text of [written.askText, written.doneText, written.proceedLabel]) assert.doesNotMatch(text, /Build the scenario card|card has a quote|quote for the scenario card/, text);
  assert.match(written.proceedLabel, /Write/);
});

test('a mission beyond the old ones has no old crew scenario, and its exercise builds its own', async () => {
  const { crewScenario } = await load('crew-dialogue.mjs');
  const { exerciseForMission } = await load('exercise-registry.mjs');
  assert.equal(crewScenario(4), null);
  const scenario = exerciseForMission(4).scenario(crewScenario(4));
  assert.ok(scenario.stakeholders.length > 0);
});

// ---------------------------------------------------------------- Decide for exercises unlike Dead Air

test('with no other passing design, the alternatives considered are the designs that fail the card', async () => {
  const { draftRecord } = await load('decision-record.mjs');
  const exercise = { card: { statement: 'S' }, record: { mechanism: 'M' }, options: [{ id: 'mine', decision: 'D' }, { id: 'other' }] };
  const row = (optionId, label, meetsCard) => ({ optionId, label, meetsCard, cells: [{ value: '3 ms' }] });
  const table = { columns: [{ scenario: 'Wait' }], rows: [row('mine', 'Mine', true), row('other', 'Other', false)] };
  assert.deepEqual(draftRecord(exercise, table, 'mine').alternatives, ['Other: does not meet the card; wait: 3 ms']);
  table.rows[1].meetsCard = true;
  assert.deepEqual(draftRecord(exercise, table, 'mine').alternatives, ['Other: meets the card; wait: 3 ms']);
});

test('a run that cannot fail any design is never the run that could have proved the decision wrong', async () => {
  const { runChoices } = await load('decision-record.mjs');
  const exercise = {
    diagnose: { run: { optionId: 'as-found', stimulusId: 'stall' } },
    stimuli: [{ id: 'stall', label: 'Stall' }, { id: 'calm', label: 'Calm', cannotFail: true }],
    options: [{ id: 'as-found', label: 'As found' }, { id: 'mine', label: 'Mine' }],
    record: { evidence: { right: 'Right.', wrong: design => 'Not ' + design + '.', cannotFail: 'Every design passes that run.' } },
  };
  const products = { diagnose: { ranBroken: true }, design: { runs: [{ optionId: 'mine', stimulusId: 'calm' }, { optionId: 'mine', stimulusId: 'stall' }] } };
  const choices = runChoices(exercise, products, 'mine');
  assert.deepEqual(choices.map(choice => [choice.id, choice.correct, choice.feedback]), [
    ['as-found:stall', false, 'Not As found.'], ['mine:calm', false, 'Every design passes that run.'], ['mine:stall', true, 'Right.'],
  ]);
});

test('an exercise’s one question about its table keeps Decide open until answered', async () => {
  const { openStep, nowLine } = await load('exercise-loop.mjs');
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { products } = await deadAirFinished();
  const view = { pins: new Set(['outage']) };
  const question = { prompt: 'Which change tells them apart?', choices: [{ id: 'a', label: 'A', feedback: 'Yes.', correct: true }, { id: 'b', label: 'B', feedback: 'No.' }] };
  const asking = { ...deadAir, table: { ...deadAir.table, question } };
  assert.equal(openStep(asking, products, view), 'decide');
  assert.match(nowLine(asking, products, view).text, /question about the table/);
  products.decide.tableAnswer = { choice: 'b', correct: false, tries: 1 };
  assert.equal(openStep(asking, products, view), 'decide', 'a wrong answer is answered again');
  products.decide.tableAnswer = { choice: 'a', correct: true, tries: 2 };
  assert.equal(openStep(asking, products, view), 'finished');
});

test('every exercise’s ship log entry builds from a finished voyage, whatever kind of card it has', async () => {
  const { finishedVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const { loadEntries } = await load('exercise-registry.mjs');
  const voyage = await finishedVoyage('builders-machine');
  for (const entry of await loadEntries()) {
    const log = entry.logEntry(voyage.products[entry.content.id], { quotes: [], notes: '' });
    const [scenario] = log.design.review.scenarios.filter(item => item.title === entry.content.objective);
    assert.ok(scenario, entry.content.id + ' writes its card into the review');
    for (const field of ['stimulus', 'measure', 'quality']) assert.match(scenario[field] ?? '', /\S/, entry.content.id + ' ' + field);
  }
});

test('every registered exercise’s crew interview opens: each pinned quote is quoted from its reply', async () => {
  const { exercises } = await load('exercise-registry.mjs');
  const { crewScenario } = await load('crew-dialogue.mjs');
  const { Interview } = await import('../../js/stakeholder-interview/conversation.mjs');
  for (const { content, scenario } of exercises) {
    assert.doesNotThrow(() => new Interview(scenario(crewScenario(content.missionIndex))), content.id);
  }
});

test('a record that asks for no evidence run offers none, and Decide opens without one', async () => {
  const { runChoices } = await load('decision-record.mjs');
  const exercise = { diagnose: { run: { optionId: 'a', stimulusId: 's' } }, stimuli: [{ id: 's', label: 'S' }], options: [{ id: 'a', label: 'A' }], record: {} };
  assert.deepEqual(runChoices(exercise, { diagnose: { ranBroken: true }, design: { runs: [{ optionId: 'a', stimulusId: 's' }] } }, 'a'), []);
});

test('a design’s Architecture review always describes its brief, even with no quote pinned', async () => {
  const { withReview, draftRecord } = await load('decision-record.mjs');
  const { loadEntry } = await load('exercise-registry.mjs');
  const { qualityTable } = await load('quality-table.mjs');
  const entry = await loadEntry('builders-machine');
  const record = draftRecord(entry.content, qualityTable(entry, 'delegated'), 'delegated');
  const reviewed = withReview(entry.design.startingDesign(), { exercise: entry.content, record });
  assert.match(reviewed.review.requirements[0].markdown, /\S/);
});

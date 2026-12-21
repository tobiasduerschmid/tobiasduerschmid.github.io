const assert = require('node:assert/strict');
const { test } = require('node:test');

const saves = import('../../js/voidbound/voyage-save.mjs');

function memoryStorage() {
  const items = new Map();
  return {
    getItem: key => items.has(key) ? items.get(key) : null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => { items.delete(key); },
    items,
  };
}

const brokenStorage = {
  getItem() { throw new Error('storage is disabled'); },
  setItem() { throw new Error('quota exceeded'); },
  removeItem() { throw new Error('storage is disabled'); },
};

// ---------------------------------------------------------------- B1 voyage save

test('a saved voyage round-trips', async () => {
  const { emptyVoyage, saveVoyage, loadVoyage, SAVE_KEY } = await saves;
  const storage = memoryStorage();
  const voyage = emptyVoyage();
  voyage.products['dead-air'].card.stimulus = { choice: 'any-rail', correct: true, tries: 2 };
  voyage.products['dead-air'].design.readiness = 'active';
  voyage.sheet.push({ quality: 'Availability', scenario: 'Air gap after a rail fails', value: 'None' });
  saveVoyage(voyage, storage);
  assert.equal(SAVE_KEY, 'stargazer-voyage');
  assert.ok(storage.items.has('stargazer-voyage'), 'the voyage is stored under its documented key');
  assert.deepEqual(loadVoyage(storage), voyage);
});

test('another version or broken JSON starts fresh', async () => {
  const { emptyVoyage, parseVoyage, loadVoyage, SAVE_VERSION } = await saves;
  assert.equal(SAVE_VERSION, 1);
  const fresh = emptyVoyage();
  assert.deepEqual(parseVoyage('{not json'), fresh);
  assert.deepEqual(parseVoyage(JSON.stringify({ ...fresh, version: 2 })), fresh);
  assert.deepEqual(parseVoyage(JSON.stringify({ version: 1 })), fresh, 'a save without products starts fresh');
  assert.deepEqual(parseVoyage('null'), fresh);
  assert.deepEqual(loadVoyage(memoryStorage()), fresh, 'nothing saved starts fresh');
});

test('a fresh voyage has every product slot empty', async () => {
  const { emptyVoyage } = await saves;
  const voyage = emptyVoyage();
  assert.equal(voyage.version, 1);
  assert.deepEqual(voyage.interviews, { 'dead-air': null });
  const products = voyage.products['dead-air'];
  assert.deepEqual(products.card, { stimulus: null, quality: null });
  assert.equal(products.design.readiness, 'passive');
  assert.equal(products.design.readinessChosen, false);
  assert.equal(products.decide.record, null);
  assert.deepEqual(products.guard.checks, []);
  assert.notEqual(emptyVoyage().products, voyage.products, 'each fresh voyage is its own object');
});

test('a storage that throws neither loses the voyage in memory nor throws', async () => {
  const { emptyVoyage, saveVoyage, loadVoyage, clearVoyage } = await saves;
  const voyage = emptyVoyage();
  voyage.products['dead-air'].diagnose.ranBroken = true;
  assert.doesNotThrow(() => saveVoyage(voyage, brokenStorage));
  assert.doesNotThrow(() => clearVoyage(brokenStorage));
  assert.equal(voyage.products['dead-air'].diagnose.ranBroken, true);
  assert.deepEqual(loadVoyage(brokenStorage), emptyVoyage());
});

test('clearing the voyage removes it from storage', async () => {
  const { emptyVoyage, saveVoyage, clearVoyage, SAVE_KEY } = await saves;
  const storage = memoryStorage();
  saveVoyage(emptyVoyage(), storage);
  clearVoyage(storage);
  assert.equal(storage.items.has(SAVE_KEY), false);
});

// ---------------------------------------------------------------- B2 Dead Air teaching content

const content = import('../../js/voidbound/exercises/dead-air.mjs');
const crew = import('../../js/voidbound/crew-dialogue.mjs');

function choiceSets(deadAir) {
  return {
    stimulus: deadAir.card.stimulus,
    quality: deadAir.card.quality,
    prediction: deadAir.diagnose.prediction,
    loopPart: deadAir.diagnose.loopPart,
    blocker: deadAir.diagnose.blocker,
    spareHost: deadAir.design.tasks.find(task => task.id === 'find-spare').question,
    why: deadAir.design.why,
    tablePassive: deadAir.tableQuestion('passive-redundancy'),
    tableActive: deadAir.tableQuestion('active-redundancy'),
  };
}

test('every choice set has exactly one correct choice and feedback for every choice', async () => {
  const { deadAir } = await content;
  for (const [name, set] of Object.entries(choiceSets(deadAir))) {
    assert.match(set.prompt, /\S/, name + ' asks a question');
    assert.equal(set.choices.filter(c => c.correct).length, 1, name + ' has exactly one correct choice');
    assert.equal(new Set(set.choices.map(c => c.id)).size, set.choices.length, name + ' choice ids are unique');
    for (const c of set.choices) {
      assert.match(c.label, /\S/, name + '/' + c.id + ' has a label');
      assert.match(c.feedback, /\S/, name + '/' + c.id + ' has feedback');
    }
  }
  const { brokenLine } = deadAir.guard;
  assert.deepEqual(Object.keys(brokenLine.feedback).sort(), ['costs', 'decision', 'reason', 'revisit', 'scenario']);
  assert.ok(brokenLine.correct in brokenLine.feedback);
});

function strings(value, seen = new Set()) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  return Object.values(value).flatMap(item => strings(item, seen));
}

test('no on-screen string says misconception or uses an example in a placeholder', async () => {
  const { deadAir } = await content;
  const rails = { sharedRail: 'A', otherRail: 'B', gap: 6 };
  const generated = [
    deadAir.tableQuestion('passive-redundancy'), deadAir.tableQuestion('active-redundancy'),
    deadAir.guard.patchText(rails), deadAir.guard.checks(rails), deadAir.guard.weakPassed(rails),
    deadAir.guard.rightFailed(rails), deadAir.guard.correction(rails),
  ];
  const all = strings([deadAir, generated]);
  assert.ok(all.length > 100, 'the walk reaches the content');
  for (const text of all) assert.doesNotMatch(text, /misconception|e\.g\.|for example/i);
});

test('the extended interview needs four pins and keeps the crew file untouched', async () => {
  const { listenScenario } = await content;
  const { crewScenario } = await crew;
  const scenario = listenScenario(crewScenario(0));
  assert.deepEqual(scenario.goals.flatMap(goal => goal.requires.flat()), ['outage', 'wiring', 'coast', 'air-need']);
  const coast = scenario.stakeholders.flatMap(person => person.turns).find(turn => turn.id === 'coast');
  // The turn is recorded (scripts/tests/voidbound-recordings.test.js checks the clips), so the interview plays it.
  assert.equal(coast.unrecorded, undefined);
  assert.deepEqual(coast.requires, ['outage']);
  assert.ok(coast.reply.startsWith(coast.evidence), 'the reply opens with the quote the student pins');
  assert.equal(crewScenario(0).stakeholders.flatMap(person => person.turns).some(turn => turn.id === 'coast'), false);
});

test('the card statement keeps the exact numbers', async () => {
  const { deadAir } = await content;
  assert.match(deadAir.card.statement, /any one power rail/);
  assert.match(deadAir.card.statement, /within 10 ticks/);
});

test('table columns turn measurements into the exercise document’s cells', async () => {
  const { deadAir } = await content;
  const run = (delayA, delayB, powerUnits) => ({
    'rail-a': { commandDelayTicks: delayA, powerUnits }, 'rail-b': { commandDelayTicks: delayB, powerUnits },
  });
  const cells = (all, option) => deadAir.table.columns.map(column => column.cell(all, option));
  const option = id => deadAir.options.find(o => o.id === id);
  assert.deepEqual(cells(run(0, 0, 2), option('active-redundancy')), [
    { value: 'None', rank: 0 }, { value: '2 units', rank: 2 }, { value: 'Both paths run all the time', rank: 0 },
  ]);
  const passive = cells(run(6, 0, 4 / 3), option('passive-redundancy'));
  assert.deepEqual(passive.map(c => c.value), ['6 ticks', 'About 1⅓ units', 'The takeover runs only in a failure and needs its own drill']);
  assert.deepEqual(passive.map(c => c.rank), [6, 4 / 3, 1]);
  assert.deepEqual(cells(run(null, 0, 4 / 3), option('as-found'))[0], { value: 'Air stops when rail A fails', rank: Infinity });
  assert.deepEqual(cells(run(0, null, 4 / 3), option('both-on-b'))[0], { value: 'Air stops when rail B fails', rank: Infinity });
});

test('revisit conditions are the stimuli each passing design does not survive', async () => {
  const { deadAir } = await content;
  const open = optionId => deadAir.revisit.filter(entry => !entry.survives(optionId)).map(entry => entry.id);
  assert.deepEqual(open('passive-redundancy'), ['both-rails', 'shared-defect', 'tighter-card']);
  assert.deepEqual(open('active-redundancy'), ['both-rails', 'shared-defect']);
});

test('Kite’s words follow the rails of the patch', async () => {
  const { deadAir } = await content;
  const onB = { sharedRail: 'B', otherRail: 'A' };
  assert.match(deadAir.guard.patchText(onB), /spare on rail B,/);
  assert.deepEqual(deadAir.guard.checks(onB).map(check => check.stimulusId ?? check.stimulusIds), ['program-stop', 'rail-a', ['rail-a', 'rail-b']]);
  assert.equal(deadAir.guard.missedStimulus(onB), 'rail-b');
  assert.match(deadAir.guard.correction({ otherRail: 'A', gap: 6 }), /back on rail A .* within 6 ticks both times\.$/);
  assert.match(deadAir.guard.correction({ otherRail: 'A', gap: 0 }), /without a gap both times\.$/);
});

// ---------------------------------------------------------------- B3 the loop and the Now line

const loop = import('../../js/voidbound/exercise-loop.mjs');
const right = choice => ({ choice, correct: true, tries: 1 });
const allPins = () => new Set(['outage', 'wiring', 'air-need', 'coast']);

// A student's products after every step of Dead Air, with passive redundancy.
async function finishedProducts() {
  const { emptyProducts } = await saves;
  const products = emptyProducts();
  products.card = { stimulus: right('any-rail'), quality: right('availability') };
  products.diagnose = { prediction: { choice: 'spare-saves', correct: false, tries: 1 }, ranBroken: true, loopPart: right('controller'), blocker: right('shared-rail') };
  Object.assign(products.design, { readiness: 'passive', readinessChosen: true, optionId: 'passive-redundancy', meetsCard: true, spareHostAnswer: right('RailA'), why: right('different-rails') });
  products.decide = { tableAnswer: right('own-costs'), record: { optionId: 'passive-redundancy', revisitIf: ['both-rails'], sentence: 'Our reason.' }, sheetWritten: true };
  products.guard = { brokenLine: right('decision'), checks: [{ checkId: 'drill', passed: true }, { checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }], done: true };
  return products;
}

test('a fresh voyage opens Listen and asks Mara first', async () => {
  const { nowLine, openStep } = await loop;
  const { deadAir } = await content;
  const { emptyProducts } = await saves;
  const view = { pins: new Set(), measurements: null, recognition: null };
  assert.equal(openStep(deadAir, emptyProducts(), view), 'listen');
  assert.deepEqual(nowLine(deadAir, emptyProducts(), view), { stepId: 'listen', text: 'Next: ask Mara what stopped when rail A tripped', where: 'Crew interviews' });
});

test('steps open in order', async () => {
  const { stepStates, nowLine } = await loop;
  const { deadAir } = await content;
  const { emptyProducts } = await saves;
  const products = emptyProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  const states = () => stepStates(deadAir, products, view).map(step => step.label + ' ' + step.state);
  assert.deepEqual(nowLine(deadAir, products, view).text, 'Next: choose the stimulus the card must survive');
  products.card = { stimulus: right('any-rail'), quality: right('availability') };
  assert.deepEqual(states(), ['Listen done', 'Diagnose open', 'Design locked', 'Decide locked', 'Guard locked']);
  assert.deepEqual(nowLine(deadAir, products, view), { stepId: 'diagnose', text: 'Next: predict what the air does when rail A fails', where: 'Diagnose' });
  view.pins = new Set(['coast']);
  assert.equal(states()[0], 'Listen done', 'one pinned quote is enough for the card');
  view.pins.clear();
  assert.deepEqual(states(), ['Listen open', 'Diagnose locked', 'Design locked', 'Decide locked', 'Guard locked'], 'removing every pin reopens Listen');
});

test('a changed option reopens Decide and locks Guard', async () => {
  const { stepStates, openStep } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  assert.equal(openStep(deadAir, products, view), 'finished');
  products.design.optionId = 'active-redundancy';
  assert.equal(openStep(deadAir, products, view), 'decide');
  assert.equal(stepStates(deadAir, products, view).find(step => step.id === 'guard').state, 'locked');
});

test('finished', async () => {
  const { stepStates, nowLine } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  assert.deepEqual(stepStates(deadAir, products, view).map(step => step.state), ['done', 'done', 'done', 'done', 'done']);
  assert.deepEqual(nowLine(deadAir, products, view), { stepId: 'finished', text: 'Dead Air is done. Continue to the bridge.', where: 'Bridge' });
});

test('Guard waits for the repaired check, not the failed one', async () => {
  const { openStep, nowLine } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  products.guard.checks = [{ checkId: 'each-rail', passed: false }];
  assert.equal(openStep(deadAir, products, view), 'guard');
  assert.equal(nowLine(deadAir, products, view).text, 'Next: ask Kite to repair the patch');
});

// ---------------------------------------------------------------- B4 handbook cards

const handbookCards = import('../../js/voidbound/handbook-cards.mjs');
const catalog = import('../../js/architecture-studio/tactic-catalog.mjs');
const library = import('../../js/voidbound/library-lessons.mjs');

test('every needed card exists and Dead Air needs at most four', async () => {
  const { cards } = await handbookCards;
  const { deadAir } = await content;
  const ids = new Set(cards.map(card => card.id));
  assert.equal(ids.size, cards.length, 'card ids are unique');
  assert.ok(deadAir.handbook.needed.length <= 4);
  for (const id of deadAir.handbook.needed) assert.ok(ids.has(id), id + ' is needed and exists');
  for (const id of Object.values(deadAir.handbook.arrivals).flat()) assert.ok(ids.has(id), id + ' arrives and exists');
  assert.equal(deadAir.design.stuck.card, 'fault-isolation');
  for (const card of cards) {
    for (const field of ['term', 'definition', 'example', 'costs']) assert.match(card[field], /\S/, card.id + ' has ' + field);
    assert.match(card.book, /^SEBook\/[\w/]+\.html#[\w-]+$/, card.id + ' links to a section of the SE Book');
  }
});

test('tactic cards read promotes and costs from the Studio catalog', async () => {
  const { cards } = await handbookCards;
  const { tacticCatalog } = await catalog;
  for (const id of ['active-redundancy', 'passive-redundancy', 'heartbeat']) {
    const entry = tacticCatalog.find(tactic => tactic.id === id);
    const card = cards.find(c => c.id === id);
    assert.equal(card.promotes, entry.promotes, id + ' promotes');
    assert.equal(card.costs, entry.inhibits, id + ' costs');
  }
});

test('moved lessons keep their words', async () => {
  const { cards, movedLessons } = await handbookCards;
  const { lessons } = await library;
  assert.deepEqual(movedLessons, ['air', 'tactics', 'tradeoffs']);
  for (const lessonId of movedLessons) {
    const lesson = lessons.find(l => l.id === lessonId);
    const card = cards.find(c => c.lessonId === lessonId);
    assert.deepEqual([card.definition, card.example, card.costs, card.hint], [lesson.answer, lesson.example, lesson.cost, lesson.hint], lessonId);
  }
  assert.equal(cards.find(c => c.id === 'fault-isolation').lessonId, 'air');
});

test('usage quotes the student’s own numbers', async () => {
  const { cards, cardUsage } = await handbookCards;
  const card = id => cards.find(c => c.id === id);
  const sheet = [
    { optionId: 'passive-redundancy', scenario: 'Air gap after a rail fails', value: '6 ticks' },
    { optionId: 'active-redundancy', scenario: 'Air gap after a rail fails', value: 'None' },
  ];
  assert.deepEqual(cardUsage(card('passive-redundancy'), sheet), ['Dead Air: Air gap after a rail fails: 6 ticks']);
  assert.deepEqual(cardUsage(card('active-redundancy'), []), []);
});

// ---------------------------------------------------------------- Kite's words fit the student's design

const designModule = import('../../js/voidbound/exercises/dead-air-design.mjs');

for (const [optionId, primaryHost] of [['passive-redundancy', 'RailA'], ['passive-redundancy', 'RailB'], ['active-redundancy', 'RailA'], ['active-redundancy', 'RailB']]) {
  test(`Kite names the controllers and rails of ${optionId} with the primary on ${primaryHost}`, async () => {
    const { deadAir } = await content;
    const { options, startingDesign, kitePatch } = await designModule;
    const option = options.find(o => o.id === optionId);
    const design = option.build(startingDesign());
    design.instances.find(i => i.id === 'primary').host = primaryHost;
    design.instances.find(i => i.id === 'spare').host = primaryHost === 'RailA' ? 'RailB' : 'RailA';
    const patch = { ...kitePatch(design), readiness: option.readiness };
    const [shared, other] = primaryHost === 'RailA' ? ['A', 'B'] : ['B', 'A'];
    const said = deadAir.guard.patchText(patch);
    const repaired = deadAir.guard.correction({ otherRail: patch.otherRail, gap: option.readiness === 'active' ? 0 : 6, readiness: option.readiness });
    const controller = option.readiness === 'active' ? 'second controller' : 'spare';
    assert.match(said, new RegExp(`I started the ${controller} on rail ${shared},`));
    assert.match(repaired, new RegExp(`I put the ${controller} back on rail ${other} `));
    if (option.readiness === 'active') {
      assert.doesNotMatch(said + repaired, /spare/, 'both controllers decide, so neither is a spare');
      assert.match(repaired, /without a gap both times\.$/);
    } else {
      assert.match(said, /the spare took over/);
      assert.match(repaired, /within 6 ticks both times\.$/);
    }
  });
}

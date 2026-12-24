const assert = require('node:assert/strict');
const { test } = require('node:test');
// Parked (design section 25): Dead Air plays on the board now, not as five places with Kite's stops. The tests marked
// test.skip below describe the places and their guide (dead-air-places.mjs, dead-air-guide.mjs), which stay in the
// repository unused; the board is tested in stargazer-board.test.js.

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
  voyage.products['dead-air'].design.controls.readiness = 'active';
  voyage.sheet.push({ quality: 'Availability', scenario: 'Longest wait for a fan command', value: '2 ticks' });
  saveVoyage(voyage, storage);
  assert.equal(SAVE_KEY, 'stargazer-voyage');
  assert.ok(storage.items.has('stargazer-voyage'), 'the voyage is stored under its documented key');
  assert.deepEqual(loadVoyage(storage), voyage);
});

test('another version or broken JSON starts fresh', async () => {
  const { emptyVoyage, parseVoyage, loadVoyage, SAVE_VERSION } = await saves;
  assert.equal(SAVE_VERSION, 2);
  const fresh = emptyVoyage();
  assert.deepEqual(parseVoyage('{not json'), fresh);
  assert.deepEqual(parseVoyage(JSON.stringify({ ...fresh, version: 3 })), fresh);
  assert.deepEqual(parseVoyage(JSON.stringify({ version: 1 })), fresh, 'a save without products starts fresh');
  assert.deepEqual(parseVoyage('null'), fresh);
  assert.deepEqual(loadVoyage(memoryStorage()), fresh, 'nothing saved starts fresh');
});

test('a fresh voyage has every product slot empty', async () => {
  const { emptyVoyage } = await saves;
  const voyage = emptyVoyage();
  assert.equal(voyage.version, 2);
  assert.deepEqual(voyage.interviews, { 'dead-air': null });
  const products = voyage.products['dead-air'];
  assert.deepEqual(products.card, { stimulus: null, measure: null, quality: null, written: null, ranking: null });
  assert.deepEqual([products.design.plans, products.design.runs, products.decide.evidenceRun], [[], [], null]);
  assert.deepEqual(products.diagnose.questions, {});
  assert.deepEqual([products.design.controls, products.design.controlsChosen, products.design.answers], [{}, [], {}]);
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
    measure: deadAir.card.measure,
    quality: deadAir.card.quality,
    prediction: deadAir.diagnose.prediction,
    ...Object.fromEntries(deadAir.diagnose.questions.map(question => [question.id, question])),
    why: deadAir.design.why,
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
  assert.deepEqual(Object.keys(brokenLine.feedback).sort(), ['alternatives', 'costs', 'decision', 'evidence', 'mechanism', 'revisit', 'scenario']);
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
    deadAir.design.plan.sentence({ rail: 'RailB', reason: 'no-shared-rail' }), deadAir.record.evidence.wrong('the design as found'),
    deadAir.guard.patchText(rails), deadAir.guard.checks(rails), deadAir.guard.weakPassed(rails),
    deadAir.guard.rightFailed(rails), deadAir.guard.correction(rails),
  ];
  const all = strings([deadAir, generated]);
  assert.ok(all.length > 100, 'the walk reaches the content');
  for (const text of all) assert.doesNotMatch(text, /misconception|e\.g\.|for example/i);
});

test('the bridge interview asks three turns, and Mara tells what she saw, not what the controllers share', async () => {
  const { listenScenario } = await content;
  const { crewScenario } = await crew;
  const scenario = listenScenario(crewScenario(0));
  const turns = person => scenario.stakeholders.find(item => item.id === person).turns;
  assert.deepEqual(scenario.goals.map(goal => goal.requires), [[['outage'], ['coast']], [['air-need']]]);
  assert.deepEqual(turns('engineer').map(turn => turn.id), ['outage', 'coast']);
  assert.deepEqual(turns('captain').map(turn => turn.id), ['air-need']);
  const outage = turns('engineer').find(turn => turn.id === 'outage');
  assert.equal(outage.reply, 'The air stopped moving during the jump. Rail A had tripped. Rail B stayed live the whole time.');
  assert.equal(outage.unrecorded, true, 'her new words are on screen until recorded');
  assert.doesNotMatch(outage.reply, /\b(both|two|instances|copies|controllers)\b/i);
  assert.deepEqual(turns('captain')[0].requires, [], 'the captain can be asked first');
  const coast = turns('engineer').find(turn => turn.id === 'coast');
  // The turn is recorded (scripts/tests/voidbound-recordings.test.js checks the clips), so the interview plays it.
  assert.equal(coast.unrecorded, undefined);
  assert.deepEqual(coast.requires, ['outage']);
  assert.ok(coast.reply.startsWith(coast.evidence), 'the reply opens with the quote the student pins');
  assert.equal(crewScenario(0).stakeholders.flatMap(person => person.turns).some(turn => turn.id === 'coast'), false);
  assert.match(crewScenario(0).stakeholders[0].turns[0].reply, /^Both instances/, 'the crew file keeps its recorded words');
});

test('the card statement keeps the exact numbers', async () => {
  const { deadAir } = await content;
  assert.match(deadAir.card.statement, /rail A or rail B fails/);
  assert.match(deadAir.card.statement, /within 10 ticks of the last one/);
});

test('table columns turn measurements into the exercise document’s cells', async () => {
  const { deadAir } = await content;
  // A measurement as the table reads it: the longest wait for a command in each rail cut, and the controllers' power.
  const run = (silenceA, silenceB, controllerPowerW) => ({
    'rail-a': { longestSilenceTicks: silenceA, controllerPowerW }, 'rail-b': { longestSilenceTicks: silenceB, controllerPowerW },
  });
  const cells = (all, option) => deadAir.table.columns.map(column => column.cell(all, option));
  const option = id => deadAir.options.find(o => o.id === id);
  assert.deepEqual(cells(run(2, 2, 6), option('active-redundancy')), [
    { value: '2 ticks', rank: 2 }, { value: '6 W', rank: 6 }, { value: 'Both paths run all the time', rank: 0 },
  ]);
  const passive = cells(run(8, 2, 4), option('passive-redundancy'));
  assert.deepEqual(passive.map(c => c.value), ['8 ticks', '4 W', 'The takeover runs only in a failure and needs its own drill']);
  assert.deepEqual(passive.map(c => c.rank), [8, 4, 1]);
  assert.deepEqual(cells(run(26, 2, 4), option('as-found'))[0], { value: 'Air stops when rail A fails', rank: Infinity });
  assert.deepEqual(cells(run(2, 26, 4), option('both-on-b'))[0], { value: 'Air stops when rail B fails', rank: Infinity });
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
  assert.deepEqual(deadAir.guard.checks(onB).map(check => check.stimulusId ?? check.stimulusIds), ['program-stop', 'rail-a', 'rail-b', ['rail-a', 'rail-b']]);
  assert.deepEqual(deadAir.guard.checks(onB).filter(check => check.narrow).map(check => check.stimulusId), ['rail-b'], 'the single pull of the shared rail is the narrow catch');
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
  products.card = { stimulus: right('any-rail'), measure: right('from-last-command'), quality: right('availability') };
  products.diagnose = { prediction: { choice: 'spare-saves', correct: false, tries: 1 }, ranBroken: true, questions: { 'loop-part': right('controller'), blocker: right('shared-rail') } };
  Object.assign(products.design, {
    controls: { readiness: 'passive' }, controlsChosen: ['readiness'], optionId: 'passive-redundancy', meetsCard: true, why: right('different-rails'),
    plans: [{ rail: 'RailB', reason: 'more-capacity' }], runs: [{ optionId: 'passive-redundancy', stimulusId: 'rail-a' }],
  });
  products.decide = {
    record: { optionId: 'passive-redundancy', revisitIf: ['both-rails'], cost: 'An 8-tick wait.' },
    evidenceRun: right('passive-redundancy:rail-a'), sheetWritten: true,
  };
  products.guard = { brokenLine: right('decision'), checks: [{ checkId: 'drill', passed: true }, { checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }], done: true };
  return products;
}

test('a fresh voyage opens Listen and asks Mara first', async () => {
  const { nowLine, openStep } = await loop;
  const { deadAir } = await content;
  const { emptyProducts } = await saves;
  const view = { pins: new Set(), measurements: null, recognition: null };
  assert.equal(openStep(deadAir, emptyProducts(), view), 'listen');
  assert.deepEqual(nowLine(deadAir, emptyProducts(), view), { stepId: 'listen', text: 'Next: ask Mara what went dark during the jump', where: 'Crew interviews' });
});

test('steps open in order', async () => {
  const { stepStates, nowLine } = await loop;
  const { deadAir } = await content;
  const { emptyProducts } = await saves;
  const products = emptyProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  const states = () => stepStates(deadAir, products, view).map(step => step.label + ' ' + step.state);
  assert.deepEqual(nowLine(deadAir, products, view).text, 'Next: choose the stimulus the card must survive');
  products.card = { stimulus: right('any-rail'), measure: null, quality: right('availability') };
  assert.deepEqual(nowLine(deadAir, products, view).text, 'Next: choose the response measure a test can check');
  products.card.measure = right('from-last-command');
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
  // Keep Watching the Star moves the retry lesson onto its own card, Safe to repeat, worded for the archive.
  assert.deepEqual(movedLessons, ['air', 'tactics', 'tradeoffs', 'retry', 'overload']);
  for (const lessonId of ['air', 'tactics', 'tradeoffs', 'overload']) {
    const lesson = lessons.find(l => l.id === lessonId);
    const card = cards.find(c => c.lessonId === lessonId);
    assert.deepEqual([card.example, card.costs, card.hint], [lesson.example, lesson.cost, lesson.hint], lessonId);
    // The air lesson defines a failure domain; its card is the books' single point of failure (wording file, section
    // 18), so only its definition is its own. The lesson keeps its words for the check-ins of other exercises.
    if (lessonId === 'air') assert.match(card.definition, /^A single point of failure is one part where a single fault stops the whole service\./);
    else assert.equal(card.definition, lesson.answer, lessonId);
  }
  assert.ok(cards.some(c => c.id === 'safe-to-repeat'), 'the retry lesson’s card');
  assert.equal(cards.find(c => c.id === 'fault-isolation').lessonId, 'air');
});

test('usage quotes the student’s own numbers', async () => {
  const { cards, cardUsage } = await handbookCards;
  const card = id => cards.find(c => c.id === id);
  const sheet = [
    { optionId: 'passive-redundancy', scenario: 'Longest wait for a fan command', value: '8 ticks', exercise: 'Dead Air' },
    { optionId: 'active-redundancy', scenario: 'Longest wait for a fan command', value: '2 ticks', exercise: 'Dead Air' },
  ];
  assert.deepEqual(cardUsage(card('passive-redundancy'), sheet), ['Dead Air: Longest wait for a fan command: 8 ticks']);
  assert.deepEqual(cardUsage(card('active-redundancy'), []), []);
});

// ---------------------------------------------------------------- Kite's words fit the student's design

const designModule = import('../../js/voidbound/exercises/dead-air-design.mjs');

for (const [optionId, primaryHost] of [['passive-redundancy', 'RailA'], ['passive-redundancy', 'RailB'], ['active-redundancy', 'RailA'], ['active-redundancy', 'RailB']]) {
  test(`Kite names the controllers and rails of ${optionId} with the primary on ${primaryHost}`, async () => {
    const { deadAir } = await content;
    const { options, kitePatch, withControllerHosts } = await designModule;
    const option = options.find(o => o.id === optionId);
    const design = withControllerHosts(option.build(), primaryHost, primaryHost === 'RailA' ? 'RailB' : 'RailA');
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

// ---------------------------------------------------------------- Corrections from the reviews

test('no on-screen text says “any rail”: the stimulus is a failure of rail A or rail B', async () => {
  const { deadAir } = await content;
  for (const text of strings(deadAir)) assert.doesNotMatch(text, /any (one )?(power )?rail/i, text);
});

test('the coach names no target rail and no longer repeats Diagnose’s blocker', async () => {
  const { deadAir } = await content;
  assert.deepEqual(deadAir.design.tasks.map(task => task.id), ['move-spare', 'readiness', 'both-cuts']);
  for (const task of deadAir.design.tasks) assert.doesNotMatch(task.text + (task.aside ?? ''), /RailB|rail B|RailA|rail A/, task.id);
});

test('Listen does not say the controllers share a rail before Diagnose', async () => {
  const { deadAir } = await content;
  const programStop = deadAir.card.stimulus.choices.find(choice => choice.id === 'program-stop');
  const artifact = deadAir.card.parts.find(part => part.id === 'artifact');
  for (const text of [programStop.feedback, artifact.ask]) assert.doesNotMatch(text, /shar/i, text);
});

test('the assumptions behind the designs are stated on the cards and under the table', async () => {
  const { deadAir } = await content;
  const { cards } = await handbookCards;
  const assumes = id => cards.find(card => card.id === id).assumes.join(' ');
  assert.match(assumes('passive-redundancy'), /keeps no state, so a warm spare needs none/);
  assert.match(assumes('active-redundancy'), /failed controller sends nothing/);
  assert.match(assumes('active-redundancy'), /first command of a cycle/);
  assert.match(assumes('active-redundancy'), /queued connection, not through a message queue/);
  const notes = deadAir.table.notes.join(' ');
  for (const pattern of [/keeps no state/, /first command of a cycle/, /queued connection/]) assert.match(notes, pattern);
});

// ---------------------------------------------------------------- A. Listen: the student builds the response measure

test('the response measure is chosen from three: one a test can check, one no test can fail, one counted from the failure', async () => {
  const { deadAir } = await content;
  const { measure, parts } = deadAir.card;
  const byId = Object.fromEntries(measure.choices.map(c => [c.id, c]));
  assert.equal(measure.choices.length, 3);
  assert.equal(byId['from-last-command'].correct, true);
  assert.equal(byId['from-last-command'].label, parts.find(part => part.id === 'measure').text, 'the right choice is the card’s measure');
  assert.doesNotMatch(byId['air-moves'].label, /\d/, 'the unmeasurable candidate names no quantity');
  assert.match(byId['air-moves'].feedback, /no test can fail it/);
  assert.match(byId['from-failure'].label, /rail failing/);
  assert.match(byId['from-failure'].feedback, /last command.*before the rail failed/);
  assert.equal(measure.source, 'coast', 'the number comes from Mara’s answer about the fans');
  assert.match(measure.whoKnows, /^The number .* comes from Mara\. Ask her how long the fans keep the air moving/);
});

test('one pinned quote is enough to go on, and Listen waits for the right measure', async () => {
  const { openStep } = await loop;
  const { deadAir } = await content;
  const { emptyProducts } = await saves;
  const products = emptyProducts();
  const view = { pins: new Set(['outage']), measurements: null, recognition: null };
  products.card = { stimulus: right('any-rail'), measure: { choice: 'from-failure', correct: false, tries: 1 }, quality: right('availability') };
  assert.equal(openStep(deadAir, products, view), 'listen');
  products.card.measure = right('from-last-command');
  assert.equal(openStep(deadAir, products, view), 'diagnose');
});

// ---------------------------------------------------------------- B. Design: a plan before anything reacts

test('a plan reads as one line with the rail and the reason the student chose', async () => {
  const { deadAir } = await content;
  const { plan } = deadAir.design;
  assert.equal(plan.sentence({ rail: 'RailB', reason: 'no-shared-rail' }),
    'The second controller runs on rail B, because the two controllers would no longer share a power rail.');
  const [rails, reasons] = plan.blanks.map(blank => blank.choices);
  assert.deepEqual([plan.kind, plan.blanks.map(blank => blank.id)], ['blanks', ['rail', 'reason']]);
  assert.equal(rails.length, 2);
  assert.ok(reasons.length >= 3 && reasons.length <= 4, 'three or four reasons');
  assert.deepEqual(reasons.filter(r => r.right).map(r => r.id), ['no-shared-rail']);
  assert.match(reasons.find(r => r.right).label, /share/, 'the right reason names what the two controllers share');
});

test('Design waits for a committed plan, and a plan with the right reason already says why', async () => {
  const { openStep, nowLine } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  products.design.plans = [];
  assert.equal(openStep(deadAir, products, view), 'design');
  assert.equal(nowLine(deadAir, products, view).text, 'Next: commit a plan: where the second controller runs, and why');
  products.design.plans = [{ rail: 'RailA', reason: 'two-copies' }, { rail: 'RailB', reason: 'no-shared-rail' }];
  products.design.why = null;
  assert.notEqual(openStep(deadAir, products, view), 'design', 'the latest plan gave the right reason');
  products.design.plans = [{ rail: 'RailB', reason: 'more-capacity' }];
  assert.equal(openStep(deadAir, products, view), 'design', 'a plan with another reason still asks why');
});

// ---------------------------------------------------------------- C. Decide: the student writes

test('Decide has no table question: it waits for a record with the student’s cost', async () => {
  const { openStep, nowLine } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  const view = { pins: allPins(), measurements: null, recognition: null };
  assert.equal(deadAir.tableQuestion, undefined);
  products.decide.record = null;
  products.decide.sheetWritten = false;
  assert.equal(openStep(deadAir, products, view), 'decide');
  assert.equal(nowLine(deadAir, products, view).text, 'Next: write the cost you accept and complete your decision record');
});

// ---------------------------------------------------------------- D. The debrief counts first tries

test('the debrief counts the questions right at the first try', async () => {
  const { firstTries } = await loop;
  const { deadAir } = await content;
  const products = await finishedProducts();
  products.card.stimulus = { choice: 'any-rail', correct: true, tries: 2 };
  // Asked: three card questions, three in Diagnose, why, the evidence run and the broken line. The prediction was wrong.
  assert.deepEqual(firstTries(deadAir, products), { asked: 9, right: 7 });
  products.design.why = null;
  assert.deepEqual(firstTries(deadAir, products), { asked: 8, right: 6 }, 'a question never asked is not counted');
});

// ---------------------------------------------------------------- The ship log

const logQuotes = ['Mara Voss — Both instances stopped when rail A tripped. Rail B stayed live.'];

// The products of a student who finished Dead Air with `optionId`, built from the option's own design.
async function finishedWith(optionId, { primaryOnB = false } = {}) {
  const { options, withControllerHosts } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await import('../../js/voidbound/exercises/dead-air.mjs');
  const { draftRecord } = await import('../../js/voidbound/decision-record.mjs');
  const { qualityTable } = await import('../../js/voidbound/quality-table.mjs');
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const deadAirEntry = await import('../../js/voidbound/exercise-registry.mjs').then(registry => registry.loadEntry('dead-air'));
  const option = options.find(item => item.id === optionId);
  const model = primaryOnB ? withControllerHosts(option.build(), 'RailB', 'RailA') : option.build();
  const products = emptyProducts();
  Object.assign(products.design, { model, controls: { readiness: option.readiness }, controlsChosen: ['readiness'], optionId, meetsCard: true });
  products.decide.record = { ...draftRecord(deadAir, qualityTable(deadAirEntry, optionId), optionId), revisitIf: ['both-rails'], cost: 'An 8-tick wait.',
    evidenceRun: { id: optionId + ':rail-a', label: 'Cut rail A', correct: true } };
  products.guard.checks = [{ checkId: 'drill', passed: true }, { checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }];
  return products;
}

test('Dead Air’s ship log entry holds the crew’s quotes, the decision, Kite’s checks and the instrument’s sentences', async () => {
  const { deadAirLogEntry } = await import('../../js/voidbound/exercises/dead-air-log.mjs');
  const entry = deadAirLogEntry({ products: await finishedWith('passive-redundancy'), quotes: logQuotes, notes: 'Test each rail.' });
  const [requirement] = entry.design.review.requirements;
  const [decision] = entry.design.review.decisions;
  assert.match(requirement.markdown, /Both instances stopped/);
  assert.match(requirement.markdown, /Test each rail\./);
  assert.equal(decision.id, 'dead-air-decision');
  for (const field of ['choice', 'alternatives', 'consequences']) assert.match(decision[field], /\S/, field);
  assert.match(decision.evidence, /Both instances stopped/);
  assert.deepEqual(entry.verification, [
    'Stop the primary controller’s program, as yesterday’s drill did: passed on Kite’s patch',
    'Cut each rail in turn: failed on Kite’s patch',
    'Cut each rail in turn: passed after Kite’s repair',
  ]);
  assert.equal(entry.trace.length, 2);
  assert.match(entry.trace[0], /^Rail A fails at tick 10\. The spare on rail B takes over and commands the fans at tick 16/);
  assert.match(entry.trace[1], /^Rail B fails at tick 10/);
});

// ---------------------------------------------------------------- The life-support alarm (adventure B2)

const alarmJudge = import('../../js/voidbound/alarm-setting.mjs');
const deadAirPanels = import('../../js/voidbound/exercises/dead-air-panels.mjs');

async function judged(setting, previous) {
  const { judgeAlarm } = await alarmJudge;
  const { alarmPanel } = await deadAirPanels;
  const { deadAir } = await import('../../js/voidbound/exercises/dead-air.mjs');
  return judgeAlarm(setting, { panel: alarmPanel, card: deadAir.card }, previous);
}
const rightAlarm = { test: 'any-rail', count: 'last-command', ticks: 10 };

test('the alarm refuses the unmeasurable count, the failure-time count and every limit but 10, with the reason', async () => {
  const { alarmPanel } = await deadAirPanels;
  const none = await judged({ ...rightAlarm, count: 'none' });
  assert.deepEqual([none.measure.choice, none.measure.correct, none.armed], ['air-moves', false, null]);
  assert.match(none.refusal, /names nothing to count and no limit/);
  const failure = await judged({ ...rightAlarm, count: 'failure' });
  assert.deepEqual([failure.measure.choice, failure.measure.correct], ['from-failure', false]);
  assert.match(failure.refusal, /which came before the rail failed/);
  for (const ticks of [9, 11]) {
    const off = await judged({ ...rightAlarm, ticks });
    assert.deepEqual([off.measure.choice, off.measure.correct, off.armed], ['from-last-command', false, null], `${ticks} ticks`);
    assert.match(off.refusal, new RegExp(`At ${ticks}\\b`), `${ticks} ticks`);
  }
  assert.match((await judged({ ...rightAlarm, ticks: 9 })).refusal, /^Too early\./, 'below the coast it is a false alarm');
  assert.match((await judged({ ...rightAlarm, ticks: 12 })).refusal, /stand still for 2 ticks/);
  assert.match((await judged({ ...rightAlarm, ticks: 11 })).refusal, /stand still for 1 tick before/);
  const right = await judged(rightAlarm);
  assert.deepEqual([right.measure.correct, right.stimulus.correct, right.refusal, right.armed], [true, true, null, alarmPanel.armed]);
});

test('the alarm refuses a test of one rail or of the program, and names the first wrong row', async () => {
  const railA = await judged({ ...rightAlarm, test: 'rail-a', count: 'none' });
  assert.deepEqual([railA.stimulus.choice, railA.stimulus.correct, railA.refusedRow], ['rail-a', false, 'test']);
  assert.match(railA.refusal, /Rail B can fail too/);
  const drill = await judged({ ...rightAlarm, test: 'program-stop' });
  assert.equal(drill.stimulus.correct, false);
  assert.match(drill.refusal, /yesterday’s drill/);
  assert.equal((await judged({ ...rightAlarm, ticks: 11 })).refusedRow, 'ticks');
});

test('an alarm with a row not yet set saves nothing and says which row', async () => {
  const unset = await judged({ test: null, count: 'last-command', ticks: 10 });
  assert.deepEqual([unset.stimulus, unset.measure, unset.armed, unset.refusedRow], [null, null, null, 'test']);
  assert.match(unset.refusal, /Test against/);
});

test('a right row keeps its first try, and a changed row adds one', async () => {
  const first = await judged({ ...rightAlarm, ticks: 9 });
  assert.deepEqual([first.stimulus.tries, first.measure.tries], [1, 1]);
  const second = await judged(rightAlarm, { setting: { ...rightAlarm, ticks: 9 }, stimulus: first.stimulus, measure: first.measure });
  assert.deepEqual([second.stimulus.tries, second.measure.tries, second.measure.correct], [1, 2, true]);
  const again = await judged(rightAlarm, { setting: rightAlarm, stimulus: second.stimulus, measure: second.measure });
  assert.deepEqual([again.stimulus.tries, again.measure.tries], [1, 2], 'arming the same setting again adds no try');
  // After a reload only the saved answers are known: a row whose saved answer differs counts as changed.
  const reloaded = await judged(rightAlarm, { stimulus: first.stimulus, measure: first.measure });
  assert.deepEqual([reloaded.stimulus.tries, reloaded.measure.tries], [1, 2]);
});

// ---------------------------------------------------------------- Kite's voice follows his recordings

test('Kite’s correction at a timeout whose wording has no recording is shown as text, without a voice', async () => {
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { kiteVoiced } = await import('../../js/voidbound/kite-clips.mjs');
  const entry = await loadEntry('dead-air');
  const built = timeout => entry.design.applyControl(entry.design.options.find(o => o.id === 'passive-redundancy').build(), 'timeout', timeout);
  const correction = timeout => {
    const design = built(timeout);
    return entry.content.guard.correction(entry.guardWords(design, entry.design.controlValues(design)));
  };
  // Kite's 4- and 8-tick corrections are recorded too; a 10-tick one is not.
  assert.match(correction(7), /within 10 ticks/);
  assert.equal(kiteVoiced(correction(7)), false);
  assert.match(correction(4), /within 6 ticks/);
  assert.equal(kiteVoiced(correction(4)), true, 'the recorded wording keeps its voice');
});

test('the game’s list of Kite’s recordings is the files on disk', async () => {
  const { readdirSync } = require('node:fs');
  const path = require('node:path');
  const { kiteRecordings } = await import('../../js/voidbound/kite-clips.mjs');
  const onDisk = readdirSync(path.join(__dirname, '../../assets/voidbound/speech'))
    .filter(file => /^kite-.*\.mp3$/.test(file)).map(file => file.replace(/\.mp3$/, ''));
  assert.deepEqual(kiteRecordings().sort(), onDisk.sort());
});

// ---------------------------------------------------------------- Dead Air as five places (adventure B5)

const places = async () => {
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const entry = await loadEntry('dead-air');
  const ledger = await entry.loadLedger();
  return { entry, content: entry.content, src: await ledger.sources(), model: await import('../../js/voidbound/place-model.mjs') };
};

test.skip('every place lists its things as buttons in reading order: people, panels, instruments, the notebook', async () => {
  const { content, model } = await places();
  for (const place of content.places) {
    const kinds = place.things.map(thing => model.THING_KINDS.indexOf(model.thingKind(place, thing)));
    assert.deepEqual(kinds, [...kinds].sort((a, b) => a - b), place.id);
  }
});

test.skip('Dead Air keeps D1’s word limits on its right path', async () => {
  const { content, src, model } = await places();
  const words = model.placeWords(content, src);
  const report = JSON.stringify({ silent: words.byPlace, spoken: words.spoken.byPlace });
  // Kite's why question meets only a plan that gave another reason, so the right path leaves it out.
  assert.ok(words.total <= 900, 'silent words ' + words.total + ' ' + report);
  assert.ok(words.spoken.total <= 400, 'spoken words ' + words.spoken.total + ' ' + report);
  assert.deepEqual(words.longSpoken.filter(line => !line.recorded), [], 'no new spoken line over 30 words');
  for (const [place, before] of Object.entries(words.before)) {
    assert.ok(before.silent <= 40, place + ' says ' + before.silent + ' words before the first press');
    assert.ok(before.spokenLines <= 1, place + ' says ' + before.spokenLines + ' spoken lines before the first press');
  }
});

test.skip('a student who answers right completes each step in its place', async () => {
  const { entry, content, model } = await places();
  const { emptyProducts } = await saves;
  const { stepDone } = await loop;
  const { judgeAlarm } = await alarmJudge;
  const { alarmPanel } = await deadAirPanels;
  const products = emptyProducts();
  const view = { pins: new Set(), heard: new Set() };
  const place = id => content.places.find(item => item.id === id);
  const say = (placeId, talkId, lineId, value) => {
    const line = place(placeId).talks[talkId].script.find(item => item.id === lineId);
    line.answer.save(products, value);
    assert.equal(line.answer.done(products, view), true, `${placeId} ${lineId} is answered`);
  };
  const choose = (placeId, talkId, lineId, choiceId) => {
    const line = place(placeId).talks[talkId].script.find(item => item.id === lineId);
    const choices = typeof line.answer.choices === 'function' ? line.answer.choices(products, view) : line.answer.choices;
    const chosen = choices.find(choice => choice.id === choiceId);
    line.answer.save(products, { choice: chosen.id, correct: chosen.correct === true, tries: 1 });
  };
  const placeDone = (placeId, stepId) => {
    for (const beat of place(placeId).beats.filter(item => item.id !== 'why')) assert.equal(beat.done(products, view), true, `${placeId} ${beat.id}`);
    assert.equal(stepDone(content, stepId, products, view), true, stepId);
  };

  // The bridge: both crew members asked, the alarm armed, its quality named.
  for (const id of ['outage', 'coast', 'air-need']) { view.heard.add(id); view.pins.add(id); }
  const alarm = judgeAlarm({ test: 'any-rail', count: 'last-command', ticks: 10 }, { panel: alarmPanel, card: content.card });
  Object.assign(products.card, { stimulus: alarm.stimulus, measure: alarm.measure, quality: { choice: 'availability', correct: true, tries: 1 } });
  placeDone('bridge', 'listen');

  // Engineering: the bet, the pull, the loop part, what both controllers shared.
  choose('engineering', 'mara-bet', 'bet', 'coast-then-stop');
  products.diagnose.ranBroken = true;
  products.diagnose.questions = { ...products.diagnose.questions, 'loop-part': { choice: 'controller', correct: true, tries: 1 } };
  choose('engineering', 'mara-bet', 'shared', 'shared-rail');
  placeDone('engineering', 'diagnose');

  // The software bay: the plan told to Kite, the second controller on rail B, a warm spare, the dial tried.
  choose('software-bay', 'kite-plan', 'plan-rail', 'RailB');
  choose('software-bay', 'kite-plan', 'plan-reason', 'no-shared-rail');
  say('software-bay', 'kite-plan', 'plan-commit');
  const assess = design => Object.assign(products.design, {
    model: design, optionId: entry.design.recognise(design).optionId, controls: entry.design.controlValues(design),
    meetsCard: entry.measuring.meetsCard(entry.measuring.measureAll(design)),
  });
  assess(entry.design.applySimple(entry.design.startingDesign(), 'spare', 'RailB'));
  assess(entry.design.applyControl(products.design.model, 'timeout', 3));
  products.design.controlsChosen = ['readiness', 'timeout'];
  // The rack's instrument showed the cut of rail A; the student cut rail B too.
  products.design.runs = [{ optionId: products.design.optionId, stimulusId: 'rail-a' }];
  assert.equal(place('software-bay').beats.find(beat => beat.id === 'plug').done(products, view), false, 'the plug waits for both cuts');
  products.design.runs.push({ optionId: products.design.optionId, stimulusId: 'rail-b' });
  placeDone('software-bay', 'design');

  // The bridge again: the captain's questions, answered with the student's own numbers.
  say('bridge-again', 'captain-record', 'changed');
  say('bridge-again', 'captain-record', 'another');
  const cost = place('bridge-again').talks['captain-record'].script.find(line => line.id === 'cost').answer;
  assert.deepEqual(cost.problems('It waits longer.', products), [cost.problems('It waits longer.', products)[0]], 'a cost without a number is asked for one');
  assert.deepEqual(cost.problems('A wait of 8 ticks.', products), []);
  say('bridge-again', 'captain-record', 'cost', 'A wait of 8 ticks.');
  choose('bridge-again', 'captain-record', 'evidence', 'passive-redundancy:rail-a');
  const voyage = { sheet: [] };
  const revisit = place('bridge-again').talks['captain-record'].script.find(line => line.id === 'revisit').answer;
  assert.equal(revisit.problems([], products).length, 1, 'at least one condition');
  revisit.save(products, ['both-rails'], voyage);
  assert.equal(voyage.sheet.length, content.table.columns.length, 'the student’s row goes on the quality sheet');
  placeDone('bridge-again', 'decide');

  // The drill: the broken line marked, Mara's drill, the shared rail pulled, Kite's repair.
  products.guard.brokenLine = { choice: 'decision', correct: true, tries: 1 };
  products.guard.checks = [{ checkId: 'drill', passed: true }, { checkId: 'shared-rail', passed: false, narrow: true }, { checkId: 'each-rail', passed: true }];
  products.guard.done = true;
  placeDone('drill', 'guard');
});

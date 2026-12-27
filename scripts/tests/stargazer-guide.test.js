// Kite's guide through an exercise (js/voidbound/guide.mjs, Dead Air's data in exercises/dead-air-guide.mjs): which
// stop is current as the game's state changes, what "Where are we?" says, how skipping, the three settings, Show me,
// backgrounds and follow-ups are recorded, and the rules every guide keeps. The browser side is
// tests/stargazer-guide.spec.js; the ledger walk of every line is scripts/tests/stargazer-ledger.test.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');
// Parked (design section 25): Dead Air plays on the board now, not as five places with Kite's stops. The tests marked
// test.skip below describe the places and their guide (dead-air-places.mjs, dead-air-guide.mjs), which stay in the
// repository unused; the board is tested in stargazer-board.test.js.
const { finishedDeadAirVoyage } = require('../../tests/helpers/stargazer-voyages');

const load = file => import('../../js/voidbound/' + file);
const right = choice => ({ choice, correct: true, tries: 1 });
const wrong = choice => ({ choice, correct: false, tries: 1 });

async function setup() {
  const guide = await load('guide.mjs');
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  return { ...guide, deadAir, products: emptyProducts(), view: { pins: new Set(), heard: new Set() } };
}

test.skip('the open stop follows the game’s state, one beat at a time, and says what the last one showed', async () => {
  const { position, deadAir, products, view } = await setup();
  const at = step => position(deadAir.guide, step, products, view);
  assert.equal(at('listen').current.id, 'ask-mara');
  assert.equal(at('listen').current.target, 'mara', 'Kite points at a thing of the place');
  assert.equal(at('listen').last, null);
  view.heard.add('outage').add('coast');
  assert.equal(at('listen').current.target, 'captain', 'then at whoever is still to ask');
  view.heard.add('air-need');
  assert.equal(at('listen').current.id, 'set-alarm');
  assert.equal(at('listen').last.id, 'ask-captain');
  products.card.stimulus = wrong('rail-a');
  products.card.measure = right('from-last-command');
  assert.equal(at('listen').current.id, 'set-alarm', 'a refused setting keeps the beat open');
  assert.ok(at('listen').current.retry.when(products, view), 'and Kite says where to look next');
  products.card.stimulus = right('any-rail');
  assert.equal(at('listen').current.id, 'name-quality');
  products.card.quality = right('availability');
  assert.deepEqual(at('listen'), { current: null, last: deadAir.guide.stops.find(stop => stop.id === 'name-quality'), finished: true });
});

test.skip('Kite’s stops are the places’ beats, with one source for his words', async () => {
  const { deadAir } = await setup();
  const beats = deadAir.places.flatMap(place => place.beats.map(beat => [place.step, beat.id, beat.thing]));
  assert.deepEqual(deadAir.guide.stops.map(stop => [stop.step, stop.id, stop.target]), beats);
});

test.skip('a finished Dead Air finishes every stop of every step', async () => {
  const { position, deadAir } = await setup();
  const voyage = await finishedDeadAirVoyage();
  const view = { pins: new Set(['outage', 'air-need', 'coast']), heard: new Set() };
  for (const step of deadAir.steps) assert.equal(position(deadAir.guide, step.id, voyage.products['dead-air'], view).finished, true, step.id);
});

test.skip('every decision is the student’s: it says what to weigh and offers no Show me', async () => {
  const { deadAir } = await setup();
  const decisions = deadAir.guide.stops.filter(stop => stop.yours);
  assert.deepEqual(decisions.map(stop => stop.id),
    ['set-alarm', 'name-quality', 'bet', 'loop-part', 'shared', 'plan', 'readiness', 'timeout', 'why', 'answer-captain', 'record', 'broken-line', 'pull']);
  for (const stop of decisions) assert.equal(stop.showMe, undefined, stop.id);
});

test.skip('“Where are we?” grows with what the student has found out, and never says more', async () => {
  const { problemNow, deadAir, products, view } = await setup();
  const start = problemNow(deadAir.guide, products, view);
  assert.equal(start.length, 4);
  assert.match(start.join(' '), /We are on the bridge/);
  assert.doesNotMatch(start.join(' '), /\brail\b/i, 'no rail before the crew names one');
  view.heard.add('outage');
  assert.match(problemNow(deadAir.guide, products, view)[0], /Rail A tripped/);
  products.card.measure = right('from-last-command');
  products.card.quality = right('availability');
  assert.match(problemNow(deadAir.guide, products, view).join(' '), /We are in engineering/);
  // D2: that both controllers lost power, or share a rail, waits for engineering's breakers.
  assert.doesNotMatch(problemNow(deadAir.guide, products, view).join(' '), /share|both|controllers/, 'the breakers show it first');
  products.diagnose.ranBroken = true;
  assert.match(problemNow(deadAir.guide, products, view)[0], /both oxygen controllers lost power/);
  products.diagnose.questions = { blocker: right('shared-rail') };
  assert.match(problemNow(deadAir.guide, products, view).join(' '), /share rail A/);
});

test.skip('a step change says what the step gave and what the next is for', async () => {
  const { stepChange, deadAir } = await setup();
  assert.deepEqual(stepChange(deadAir.guide, 'listen', 'diagnose'), [deadAir.guide.steps.listen.gave, deadAir.guide.steps.diagnose.for]);
});

test.skip('three skips in a row bring one offer to keep to instructions; a skipped background is not offered again', async () => {
  const { skip, seePart, offersBackground, emptyGuideRecord, deadAir } = await setup();
  let record = emptyGuideRecord();
  const offers = [];
  for (const item of [{ kind: 'part', id: 'studio-frame' }, { kind: 'see', id: 'set-alarm' }, { kind: 'background', id: 'scenario' }, { kind: 'part', id: 'instrument-reading' }]) {
    const result = skip(record, item);
    record = result.record;
    offers.push(result.offer);
  }
  assert.deepEqual(offers, [false, false, true, false], 'offered once, at the third skip in a row');
  assert.ok(record.seen.includes('studio-frame') && record.skipped.includes('scenario'));
  assert.deepEqual(record.counts.skip, { 'studio-frame': 1, 'set-alarm': 1, scenario: 1, 'instrument-reading': 1 });
  const alarm = deadAir.guide.stops.find(stop => stop.id === 'set-alarm');
  assert.equal(offersBackground(record, 'full', alarm), false, 'a skipped concept is only named later');
  assert.equal(offersBackground(record, 'full', deadAir.guide.stops.find(stop => stop.id === 'name-quality')), true);
  assert.equal(offersBackground(record, 'instructions', deadAir.guide.stops.find(stop => stop.id === 'name-quality')), false);
  assert.equal(seePart(record, 'studio-hosts').streak, 0, 'acting or Next ends a run of skips');
});

test('the guide is on by default in Dead Air, saved per exercise, and absent from exercises without one', async () => {
  const { settingOf, withSetting, emptyGuideRecord, deadAir } = await setup();
  const { exercises } = await load('exercise-registry.mjs');
  const record = emptyGuideRecord();
  assert.equal(settingOf(record, deadAir), 'full');
  const changed = withSetting(record, deadAir, 'instructions');
  assert.equal(settingOf(changed, deadAir), 'instructions');
  assert.throws(() => withSetting(record, deadAir, 'loud'));
  // An exercise played on a board has Kite's guide too (exercise 2); the others have none.
  for (const { content } of exercises.slice(1)) assert.equal(settingOf(changed, content), content.board ? 'full' : 'off', content.id);
});

test.skip('a typed question is answered by a follow-up reachable here, or plainly not at all', async () => {
  const { answerTyped, reachableFollowUps, deadAir } = await setup();
  const atStart = reachableFollowUps(deadAir.guide, 'ask-mara');
  assert.deepEqual(answerTyped(deadAir.guide, 'What is a host?', atStart), { none: true, topic: null }, 'no host before the crew names one');
  assert.deepEqual(answerTyped(deadAir.guide, 'what is a HOST exactly', reachableFollowUps(deadAir.guide, 'shared')), { followUp: 'host' });
  assert.deepEqual(answerTyped(deadAir.guide, 'Why does it matter which rail?', reachableFollowUps(deadAir.guide, 'plan')), { followUp: 'why-rail' });
  const { topicOf } = await load('library-dialogue.mjs');
  const none = answerTyped(deadAir.guide, 'What about message queues?', atStart, topicOf('What about message queues?'));
  assert.equal(none.none, true);
  assert.ok(none.topic?.title, 'the library still names where it is covered');
  assert.equal(topicOf('purple elephants'), null);
});

test.skip('every follow-up a stop offers exists, the basics read the handbook’s own cards, and one leads to at most one more', async () => {
  const { deadAir } = await setup();
  const { cards } = await load('handbook-cards.mjs');
  for (const basic of ['component', 'connection', 'host', 'run', 'tick', 'requirement']) {
    const card = cards.find(item => item.id === basic);
    assert.ok(card?.definition && card.example && card.book, basic);
    assert.ok(Object.values(deadAir.guide.followUps).some(item => item.card === basic), basic + ' is a follow-up');
  }
  for (const stop of deadAir.guide.stops) assert.ok(stop.followUps.length >= 3 && stop.followUps.length <= 5, stop.id);
});

test.skip('a guide’s rules: no Show me on a decision, short layers, a background of two to four sentences, a picture with its id', async () => {
  const { guideProblems, GUIDE_TARGETS, deadAir } = await setup();
  const things = deadAir.places.flatMap(place => place.things.map(thing => thing.id));
  assert.deepEqual(guideProblems(deadAir, [...GUIDE_TARGETS, ...things]), []);
  const broken = { ...deadAir.guide, stops: [], concepts: {}, followUps: {} };
  const stop = { ...deadAir.guide.stops.find(item => item.id === 'plan'), showMe: { press: 'plan', say: 'I chose it.' }, target: 'nowhere' };
  broken.stops = [stop];
  broken.concepts = { architecture: { ...deadAir.guide.concepts.architecture, text: 'Too short.', picture: { description: 'A loop.' } } };
  broken.followUps = Object.fromEntries(stop.followUps.map(id => [id, deadAir.guide.followUps[id]]));
  const problems = guideProblems({ ...deadAir, guide: broken }, GUIDE_TARGETS);
  assert.ok(problems.some(text => /plan is the student’s decision, so Kite offers no Show me/.test(text)), problems.join('\n'));
  assert.ok(problems.some(text => /points at nowhere/.test(text)));
  assert.ok(problems.some(text => /background of architecture says 1 sentences/.test(text)));
  assert.ok(problems.some(text => /picture without an id/.test(text)));
});

test.skip('the debrief counts Background openings and skips per concept, without judgement', async () => {
  const { guideDebrief, openBackground, countUse, skip, emptyGuideRecord, deadAir } = await setup();
  let record = openBackground(emptyGuideRecord(), 'scenario');
  record = openBackground(record, 'scenario');
  record = countUse(record, 'showMe', 'run-broken');
  record = skip(record, { kind: 'background', id: 'view' }).record;
  assert.deepEqual(guideDebrief(record, deadAir.guide), [
    'Backgrounds you opened: Quality attribute scenario 2.',
    'Backgrounds you already knew: Views 1.',
    'You asked Kite to show you 1 times, why 0 times, and 0 follow-up questions.',
  ]);
});

test.skip('the ledger walk fails a guide line that uses a word before the student has met it', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger } = await load('exercises/dead-air-ledger.mjs');
  const src = await ledger.sources();
  const early = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'guide-overview'
    ? { ...moment, text: () => ['The patch cuts rail A, and the two controllers share rail A.'] } : moment) };
  const found = walkProblems(early, src).filter(problem => problem.moment === 'guide-overview').map(problem => problem.rule);
  assert.ok(found.includes('uses patch before drill-arrival'));
  assert.ok(found.includes('gives away shared-rail'));
});

test.skip('every background with a picture names one the pictures’ data describes, and opens after the beat that shows it', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const yaml = require('js-yaml');
  const { deadAir } = await setup();
  const { pictures } = yaml.load(fs.readFileSync(path.join(__dirname, '../../_data/stargazer_concepts.yml'), 'utf8'));
  const beats = deadAir.places.flatMap(place => place.beats);
  const withPicture = Object.entries(deadAir.guide.concepts).filter(([, concept]) => concept.picture);
  assert.deepEqual(withPicture.map(([id, concept]) => [id, concept.picture.id]), [
    ['scenario', 'scenario'], ['process-control', 'process-control'], ['shared-cause', 'shared-cause'], ['view', 'views'],
    ['readiness', 'redundancy'], ['heartbeat', 'heartbeat'], ['trade-off', 'trade-off'], ['decision-record', 'decision-record'],
    ['as-built', 'as-built'],
  ]);
  for (const [id, concept] of withPicture) {
    assert.ok(pictures.find(item => item.id === concept.picture.id)?.description?.trim(), concept.picture.id + ' is described');
    assert.equal(beats.filter(beat => beat.concept === id).length, 1, id + ' opens after one beat');
  }
  // Every beat that offers a background offers one Kite has.
  for (const beat of beats.filter(item => item.concept)) assert.ok(deadAir.guide.concepts[beat.concept], beat.id);
});

test.skip('a stop this student never meets is neither open, nor what Kite last said, nor a background', async () => {
  const { position, unlockedConcepts, deadAir, products, view } = await setup();
  const { options, startingDesign } = await load('exercises/dead-air-design.mjs');
  Object.assign(products.design, {
    plans: [{ rail: 'RailB', reason: 'no-shared-rail' }], optionId: 'passive-redundancy', meetsCard: true, controlsChosen: ['readiness', 'timeout'],
    model: options.find(option => option.id === 'passive-redundancy').build(startingDesign()),
    runs: [{ optionId: 'passive-redundancy', stimulusId: 'rail-a' }, { optionId: 'passive-redundancy', stimulusId: 'rail-b' }],
  });
  const at = position(deadAir.guide, 'design', products, view);
  assert.equal(at.finished, true);
  assert.equal(at.last.id, 'timeout', 'Kite says what the dial showed, not the why question this plan skipped');
  assert.ok(!unlockedConcepts(deadAir.guide, products, view).includes('architecture'));
  // A plan with another reason meets the question.
  products.design.plans = [{ rail: 'RailB', reason: 'faster-takeover' }];
  assert.equal(position(deadAir.guide, 'design', products, view).current.id, 'why');
});

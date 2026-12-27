// The two optional comparisons, and the same saved decisions in the record, log and replacement-camera call.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const board = file => import(`../../js/voidbound/exercises/new-instrument-board-${file}.mjs`);
const exercise = import('../../js/voidbound/exercises/new-instrument-entry.mjs');

async function saved(path, keep) {
  const { PATHS } = await board('ledger');
  const ni = { review: true };
  for (const { phase, event } of PATHS[path]) {
    if (event) (ni[phase] ??= []).push(event.kind === 'patch-decision' ? { ...event, keep } : event);
  }
  return { board: { ni } };
}

test('the five scenario choices vary the position of the key and Design keeps Sophia’s target', async () => {
  const { SCENARIOS } = await board('script');
  const parts = [SCENARIOS.changing, ...SCENARIOS.keeping.rows].flatMap(row => Object.values(row.parts)).filter(part => part.cards);
  assert.equal(parts.length, 5);
  assert.ok(parts.every(part => part.cards.filter(card => card.ok).length === 1));
  assert.equal(new Set(parts.map(part => part.cards.findIndex(card => card.ok))).size, 3);
  const { designLinesAfter } = await board('goals');
  for (const heardSee of [true, false]) {
    const lines = designLinesAfter([{ kind: 'opened', what: 'heat' }], { heardSee }).flatMap(block => block.lines);
    const text = lines.filter(line => line.speaker === 'Kite').map(line => line.text).join(' ');
    assert.match(text, /at least nine in ten dims.*on time/);
    assert.doesNotMatch(text, /every dim needs/);
  }
});

test('the first wait prediction gives way to measured choices, with feedback about both recordings', async () => {
  const { waitComparison } = await board('comparisons');
  const [prediction, wait] = waitComparison().questions;
  assert.match(prediction.choices.find(choice => choice.correct).label, /More dims.*report can arrive late/);
  assert.match(wait.prompt, /537 of 596.*zero late/);
  assert.deepEqual(wait.choices.filter(choice => choice.correct).map(choice => choice.label), ['600 ms · 567 with heat · 0 late lines']);
  assert.match(wait.choices.find(choice => choice.label.startsWith('400 ms · 501')).feedback, /36 more dims/);
  assert.match(wait.choices.find(choice => choice.label.startsWith('2000 ms · 575')).feedback, /8 extra readings.*line arrived after/);
});

test('the example forecasts use full branches and leave the student’s cheaper replay intact', async () => {
  const { comparisonsFor } = await board('comparisons');
  const { designState } = await board('goals');
  const { board: { ni } } = await saved('short', false);
  const build = ni.design.findIndex(event => event.kind === 'build');
  const replayed = designState(ni.design.slice(0, build));
  const options = comparisonsFor(replayed);
  const forecast = options.find(option => option.label === 'Compare forecasts');
  assert.match(forecast.current, /30 minutes now and about 23/);
  const example = forecast.open();
  assert.match(example.setup, /Copies cost 41 minutes now and about 34.*General filters cost 48 minutes now and about 14/);
  const correct = example.questions[0].choices.filter(choice => choice.correct);
  assert.equal(correct.length, 1);
  assert.match(correct[0].label, /new Unpack.*reuse/);
  assert.match(correct[0].feedback, /62 minutes.*75/);
  assert.equal(replayed.spent, 0);
  assert.deepEqual(comparisonsFor(designState(ni.design.slice(0, build + 1))), []);
  assert.deepEqual(comparisonsFor(designState([...ni.design.slice(0, build), { kind: 'undo' }])), []);
});

test('the ledger introduces each comparison before its decision and the camera change after the saved patch', async () => {
  const { ledgerFor } = await board('ledger');
  const ids = ledgerFor('comparisons').moments.map(moment => moment.id);
  let previous = -1;
  for (const id of ['d-g1-2', 'wait-prediction', 'wait-choice', 'cost-choice', 'd-built', 'rec-risk-patch', 'camera-choice']) {
    const index = ids.indexOf(id);
    assert.ok(index > previous, id);
    previous = index;
  }
});

test('taking out the patch on the shared store leaves a minute on the rail and the same chain in Studio and the log', async () => {
  const { entry } = await exercise;
  const products = await saved('store-copies', false);
  const log = await entry.logEntry(products);
  assert.equal(entry.board.signals.atRest(products.board).dawn.words, '1 min');
  assert.match(log.trace.join(' '), /69 of 70.*new camera 31/);
  assert.match(log.verification.join(' '), /patch taken out/);
  assert.doesNotMatch(log.verification.join(' '), /patch kept/);
  const ids = log.design.instances.map(box => box.id);
  for (const source of ['camera', 'heat', 'laser']) assert.ok(ids.includes(source), source);
  assert.ok(log.design.types.some(type => /shared store/i.test(type.label)));
  const review = log.design.review;
  assert.match(review.scenarios[0].measure, /70 minutes/);
  assert.match(review.decisions[0].choice, /patch taken out/);
  assert.match(review.decisions[0].evidence, /69 of 70/);
  assert.ok(review.decisions[0].consequences.includes(products.board.ni.ending.at(-1).sentence));
});

for (const [path, keep, general, minutes] of [
  ['store-copies', false, false, 31], ['short', true, false, 38],
  ['store', true, true, 18], ['store', false, true, 11],
  ['careful', false, false, 31], // Heat is general but the optical branch still uses copies.
]) {
  test(`replacing the optical camera costs ${minutes} minutes on ${path} with the patch ${keep ? 'kept' : 'removed'}`, async () => {
    const { entry } = await exercise;
    const products = await saved(path, keep);
    const item = entry.board.consequence(products);
    assert.equal(item.measurement.cameraMinutes, minutes);
    assert.ok(item.measurement.lines.length && item.measurement.lines.every(line => line.exposure === (keep ? 'unreadable' : null)));
    assert.ok(item.entry.value.includes(`${minutes} minutes`));
    assert.ok(item.sentence.includes(`${minutes} minutes`));
    assert.ok((await entry.logEntry(products)).trace.some(line => line.includes(`new camera ${minutes} (estimated)`)));
    const right = item.prediction.choices.filter(choice => choice.correct);
    assert.equal(right.length, 1);
    assert.match(right[0].label, general ? /one new Unpack/ : /three new optical filters/);
    assert.match(right[0].label, keep ? /change Report/ : /leave Report alone/);
    const missed = item.prediction.choices.find(choice => !choice.correct && choice.label.startsWith(right[0].label.split(' and ')[0]));
    assert.match(missed.feedback, keep ? /exposure time/ : /open the raw file/);
  });
}

test('no saved optical branch or patch choice means no personal camera prediction', async () => {
  const { entry } = await exercise;
  assert.equal(entry.board.consequence({}), null);
  const products = await saved('short', false);
  products.board.ni.ending = [];
  assert.equal(entry.board.consequence(products), null);
});

test('a missing decision or missing chain gets a labelled reference pipeline and retains saved words', async () => {
  const { entry } = await exercise;
  const products = await saved('store-copies', false);
  products.board.ni.ending = products.board.ni.ending.filter(event => event.kind !== 'patch-decision');
  const sentence = products.board.ni.ending.at(-1).sentence;
  for (const sample of [products, { decide: { record: { cost: sentence } } }, { decide: { draft: { cost: sentence } } }, {}]) {
    const log = await entry.logEntry(sample);
    assert.match(log.design.title, /Reference design/);
    assert.match(log.trace[0], /Reference design/);
    assert.match(log.design.review.decisions[0].choice, /Reference design/);
    assert.equal(entry.design.recognise(log.design).optionId, 'pipeline-heat');
    if (sample.board || sample.decide) assert.ok(log.design.review.decisions[0].consequences.includes(sentence));
    assert.equal(entry.board.consequence(sample), null);
  }
});

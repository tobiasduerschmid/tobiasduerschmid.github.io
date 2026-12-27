// Saved Stargazer voyages built from the game's own modules, for specs and Node tests that start part-way.
// No Playwright here, so `node --test` can load it.

/**
 * A saved voyage in which Dead Air is finished with `readiness` ('passive' or 'active'), built from the
 * game's own modules, so a spec can start on the bridge at mission 2.
 */
async function finishedDeadAirVoyage(readiness = 'passive') {
  const { emptyVoyage } = await import('../../js/voidbound/voyage-save.mjs');
  const { startingDesign, options } = await import('../../js/voidbound/exercises/dead-air-design.mjs');
  const { deadAir } = await import('../../js/voidbound/exercises/dead-air.mjs');
  const { qualityTable, sheetEntriesFor } = await import('../../js/voidbound/quality-table.mjs');
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { draftRecord } = await import('../../js/voidbound/decision-record.mjs');
  const optionId = readiness === 'active' ? 'active-redundancy' : 'passive-redundancy';
  const right = choice => ({ choice, correct: true, tries: 1 });
  const voyage = emptyVoyage();
  const products = voyage.products['dead-air'];
  const table = qualityTable(await loadEntry('dead-air'), optionId);
  Object.assign(products, {
    card: { ...products.card, stimulus: right('any-rail'), measure: right('from-last-command'), quality: right('availability') },
    diagnose: { prediction: right('coast-then-stop'), ranBroken: true, questions: { 'loop-part': right('controller'), blocker: right('shared-rail') } },
    design: {
      ...products.design,
      model: options.find(option => option.id === optionId).build(startingDesign()), controls: { readiness }, controlsChosen: ['readiness'],
      optionId, meetsCard: true, why: null,
      plans: [{ rail: 'RailB', reason: 'no-shared-rail' }], runs: [{ optionId, stimulusId: 'rail-a' }, { optionId, stimulusId: 'rail-b' }],
    },
    decide: {
      ...products.decide, draft: null, sheetWritten: true, evidenceRun: right(optionId + ':rail-a'),
      record: {
        ...draftRecord(deadAir, table, optionId), revisitIf: ['both-rails'], cost: 'An 8-tick wait.',
        evidenceRun: { id: optionId + ':rail-a', label: 'Cut rail A on your design', correct: true },
      },
    },
    guard: { brokenLine: right('decision'), checks: [{ checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }], done: true },
  });
  voyage.sheet = sheetEntriesFor(table);
  voyage.checkIns = deadAir.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: 'dead-air', answers: [] }));
  voyage.finished = ['dead-air'];
  voyage.interviews['dead-air'] = {
    version: 1, speaker: 'engineer', met: ['engineer', 'captain'],
    history: ['outage', 'air-need', 'deck', 'wiring', 'coast'], pins: ['outage', 'air-need', 'wiring', 'coast'], notes: '',
  };
  return voyage;
}

/**
 * The same finished Dead Air as `finishedDeadAirVoyage`, written as the game saved it before version 2: Dead Air's
 * own answers as named fields, no console, check-ins without answers. Opening it exercises the migration.
 */
async function finishedDeadAirVoyageV1(readiness = 'passive') {
  const voyage = await finishedDeadAirVoyage(readiness);
  const { diagnose: { questions, ...diagnose }, design: { controls, controlsChosen, answers, ...design }, ...rest } = voyage.products['dead-air'];
  const { console: _console, calledIn: _calledIn, current: _current, finished: _finished, ...kept } = voyage;
  return {
    ...kept,
    version: 1,
    products: {
      'dead-air': {
        ...rest,
        diagnose: { ...diagnose, loopPart: questions['loop-part'], blocker: questions.blocker },
        design: { ...design, readiness: controls.readiness, readinessChosen: controlsChosen.includes('readiness'), spareHostAnswer: answers['find-spare'] ?? null },
      },
    },
    checkIns: voyage.checkIns.map(({ answers: _answers, ...checkIn }) => checkIn),
  };
}

/** The passing design each later exercise finishes with in `finishedVoyage`, by exercise id. */
const PASSING = { 'new-instrument': 'pipeline-heat', 'keep-watching': 'publish-subscribe', 'last-light': 'call-voice-full', 'builders-machine': 'delegated' };

/**
 * A saved voyage in which every exercise up to `lastId` is finished, Dead Air as in `finishedDeadAirVoyage` and each
 * later one with a passing design (`designs` overrides `PASSING`, for Last Light's ending), its decision record as the
 * game drafts it, Kite's patch caught and repaired, and its check-ins written. The bridge opens at the exercise after
 * `lastId`, or at the debrief after the last.
 */
async function finishedVoyage(lastId, designs = {}) {
  const { exercises, loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { ensureProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const { qualityTable, sheetEntriesFor } = await import('../../js/voidbound/quality-table.mjs');
  const { draftRecord } = await import('../../js/voidbound/decision-record.mjs');
  const voyage = await finishedDeadAirVoyage();
  const ids = exercises.map(exercise => exercise.content.id);
  for (const id of ids.slice(1, ids.indexOf(lastId) + 1)) {
    const entry = await loadEntry(id);
    const { content } = entry;
    const optionId = designs[id] ?? PASSING[id];
    const model = entry.design.options.find(option => option.id === optionId).build(entry.design.startingDesign());
    const table = qualityTable(entry, optionId, { decide: { predictions: Object.fromEntries((content.table.columns ?? [])
      .filter(column => column.predict).map(column => [column.id, { choice: column.predict.correct(optionId), correct: true }])) } });
    const products = ensureProducts(voyage, id);
    const words = entry.guardWords(model, entry.design.controlValues(model));
    const right = content.guard.checks(words).find(check => check.right);
    Object.assign(products.design, { model, optionId, meetsCard: true, controls: entry.design.controlValues(model) });
    products.decide = {
      ...products.decide, sheetWritten: true,
      record: { ...draftRecord(content, table, optionId), cost: 'Its cost, from row 1.',
        fields: Object.fromEntries((content.record.fields ?? []).map(field => [field.id, 'Written by the student.'])) },
    };
    products.guard = { brokenLine: content.guard.brokenLine ? { choice: content.guard.brokenLine.correct, correct: true, tries: 1 } : null,
      checks: [{ checkId: right.id, passed: false }, { checkId: right.id, passed: true }], done: true };
    voyage.sheet.push(...sheetEntriesFor(table));
    voyage.checkIns.push(...content.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: id, answers: [] })));
    voyage.finished.push(id);
  }
  voyage.current = ids[ids.indexOf(lastId) + 1] ?? lastId;
  return voyage;
}

// The first two missions now save a board. This cross-mission fixture deliberately chooses different
// designs from the reference ones and a non-default pair of queues, using the actual camera board events.
async function beforeDocking() {
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const { PATHS } = await import('../../js/voidbound/exercises/new-instrument-board-ledger.mjs');
  const { withQueues } = await import('../../js/voidbound/exercises/keep-watching-design.mjs');
  const voyage = await finishedVoyage('keep-watching', { 'keep-watching': 'dispatcher-queues' });
  const choices = { primary: 'RailA', spare: 'RailB', watchdog: 'RailB', readiness: 'active', timeoutTicks: 5 };
  voyage.products['dead-air'] = { ...emptyProducts(), board: { design: { finished: true, choices } } };
  const ni = { review: true };
  for (const { phase, event } of PATHS['store-copies']) if (event) (ni[phase] ??= []).push(event);
  voyage.products['new-instrument'] = { ...emptyProducts(), board: { ni } };
  voyage.products['keep-watching'].design.model = withQueues(null, { archive: 40, guidance: 16 });
  voyage.sheet = [];
  return voyage;
}

module.exports = { finishedDeadAirVoyage, finishedDeadAirVoyageV1, finishedVoyage, beforeDocking };

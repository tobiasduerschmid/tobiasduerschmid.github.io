// Exercise 2's stage as Architecture Studio (js/voidbound/exercises/new-instrument-board-studio.mjs): the game's design
// handed to the Studio, the Studio's edits judged by the game, and the replay's marks for the moving stage. The
// simulator, fed the model, must give each design family the replay's processor load and verdict.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const ex = file => import(`../../js/voidbound/exercises/new-instrument-board-${file}.mjs`);
const load = () => Promise.all([ex('studio'), ex('design'), ex('recordings'), ex('replay'), ex('edits')])
  .then(([studio, design, recordings, replay, edits]) => ({ ...studio, ...design, ...recordings, ...replay, ...edits }));

const FAMILIES = {
  copies: { optical: 'legacy', heat: 'copy-nodrop', window: 600 },
  general: { optical: 'general', heat: 'general', window: 600 },
  'laser on processor one': { optical: 'general', heat: 'general', laser: 'general', window: 600, laserWindow: 0 },
  'laser on the spare': { optical: 'general', heat: 'general', laser: 'general', window: 600, laserWindow: 0, laserProcessor: 2 },
  store: { optical: 'general', heat: 'general', laser: 'general-nocal', join: 'store' },
  'match after count': { optical: 'legacy', heat: 'copy-nodrop', join: 'match-after-count', window: 600 },
};
const sourcesOf = choices => ['camera', 'heat', ...(choices.laser ? ['laser'] : [])];

test('every box keeps an id the Studio can hold, and back; a pipe’s id is its two ends', async () => {
  const { boardDesign, asFound, studioId, gameId, pipeKey, pipeEnds } = await load();
  for (const design of [asFound(), ...Object.values(FAMILIES).map(boardDesign), boardDesign({ heat: 'copy', laser: 'copy' })]) {
    for (const node of design.nodes) {
      const id = studioId(node.id);
      assert.match(id, /^[A-Za-z0-9_-]{1,18}$/, node.id);
      assert.equal(gameId(id), node.id);
      for (const ref of node.in) assert.deepEqual(pipeEnds(pipeKey(ref, node.id)), { from: ref, to: node.id });
    }
  }
});

test('the model: one instance per box with the game’s pipe keys, Match’s two ports by name, the processors as hosts', async () => {
  const { boardDesign, studioDesign, tonight, studioId } = await load();
  const design = boardDesign(FAMILIES['laser on the spare']);
  const model = studioDesign(design, { sources: sourcesOf(FAMILIES['laser on the spare']), measuredOn: tonight() });
  assert.deepEqual(model.instances.map(item => item.id).sort(), [...['camera', 'heat', 'laser'], ...design.nodes.map(node => studioId(node.id))].sort());
  const match = model.connections.filter(pipe => pipe.to.startsWith('matchHeat.'));
  assert.deepEqual(match.map(pipe => pipe.to.split('.')[1]), ['dims', 'readings']);
  assert.ok(model.instances.filter(item => item.host === 'Processor2').length >= 2);
  assert.ok(model.instances.every(item => item.queue === 10000));
});

test('the simulator, fed the model, gives each design family the replay’s processor load within two points, and its verdict', async () => {
  const { boardDesign, studioDesign, tonight, replay } = await load();
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  for (const [name, choices] of Object.entries(FAMILIES)) {
    const design = boardDesign(choices);
    const recording = tonight();
    const busy = replay(design, recording).processors;
    const hosts = analyzeArchitecture(studioDesign(design, { sources: sourcesOf(choices), measuredOn: recording })).simulated.hosts;
    for (const id of [1, 2]) {
      const simulated = hosts.find(host => host.id === `Processor${id}`).utilization.mean;
      const over = busy[id].busy > 1;
      assert.equal(simulated >= 0.995, over, `${name}, processor ${id}: ${simulated} against ${busy[id].busy}`);
      if (!over) assert.ok(Math.abs(simulated - busy[id].busy) <= 0.02, `${name}, processor ${id}: ${simulated} against ${busy[id].busy}`);
    }
  }
});

test('the pipeline: a row per camera, the other branches folded, at most seven columns, every pipe’s kind of data, the palette of the goal', async () => {
  const { boardDesign, asFound, studioPipeline, columnsOf, MAX_COLUMNS, pipeKey } = await load();
  const found = studioPipeline(asFound(), { sources: ['camera'], open: 'optical' });
  assert.equal(found.open, 'optical');
  assert.equal(found.kinds[pipeKey('camera', 'optical1-calibrateA')], 'a raw frame A');
  for (const [name, choices] of Object.entries(FAMILIES)) {
    const design = boardDesign(choices);
    for (const open of ['optical', 'heat', 'laser', null]) {
      const pipeline = studioPipeline(design, { sources: sourcesOf(choices), goal: 3, open });
      assert.ok(columnsOf(design, pipeline.folds, pipeline.open) <= MAX_COLUMNS, `${name}, ${open} open`);
      for (const node of design.nodes) for (const ref of node.in) assert.ok(pipeline.kinds[pipeKey(ref, node.id)], `${name}: ${ref} to ${node.id}`);
    }
  }
  const types = goal => studioPipeline(boardDesign(FAMILIES.copies), { sources: ['camera', 'heat'], goal }).palette.map(entry => entry.type);
  assert.ok(!types(1).includes('UnpackC') && types(3).includes('UnpackC'));
});

test('the Studio’s edits become the game’s, and the guard refuses with Kite’s own words', async () => {
  const { boardDesign, asFound, fromStudioEdit, guardFor, pipeKey, applyEdit } = await load();
  const found = asFound();
  const understand = guardFor({ phase: 'understand', design: () => found });
  // The fix of Understand: Drop damaged A dropped into the camera's pipe.
  const fix = { op: 'move', instance: 'opt2-dropA', connection: pipeKey('camera', 'optical1-calibrateA') };
  assert.equal(understand(fix), true);
  const fixed = applyEdit(found, fromStudioEdit(fix)).design;
  assert.deepEqual(fixed.nodes.find(node => node.id === 'optical2-dropA').in, ['camera']);
  assert.match(understand({ op: 'remove', instance: 'detect' }), /only lets its filters be moved/);
  // A move whose kinds disagree names the filter as Understand does, without the letter that comes with Mara (play-through 5, item 15).
  const wrong = understand({ op: 'move', instance: 'opt2-dropA', connection: pipeKey('optical3-measureA', 'detect') });
  assert.match(wrong, /^That doesn’t fit: Drop damaged can’t read/);
  // Design: Measure B on the heat camera's open output, then Match into the counted stream and Measure B to its partner.
  const design = boardDesign({ optical: 'legacy' });
  const guard = { design };
  const g = guardFor({ phase: 'design', design: () => guard.design });
  const step = edit => { assert.equal(g(edit), true, JSON.stringify(edit)); guard.design = applyEdit(guard.design, fromStudioEdit(edit)).design; };
  step({ op: 'insert', type: 'MeasureB', instance: 'measureB-1', after: 'heat' });
  assert.match(g({ op: 'insert', type: 'Match', instance: 'match-1', after: 'measureB-1' }), /first port/);
  step({ op: 'insert', type: 'Match', instance: 'match-1', connection: pipeKey('detect', 'count') });
  step({ op: 'connect', connection: pipeKey('measureB-1', 'match-1'), from: 'measureB-1.out', to: 'match-1.readings' });
  assert.deepEqual(guard.design.nodes.find(node => node.id === 'match-1').in, ['detect', 'measureB-1']);
  // A general filter on raw frames: Kite's two lines, as one sentence.
  assert.match(g({ op: 'insert', type: 'Drop', instance: 'drop-1', connection: pipeKey('heat', 'measureB-1') }), /Something has to unpack them first\.$/);
  // A folded branch put on the spare: every member, as one edit.
  assert.deepEqual(fromStudioEdit({ op: 'host', instances: ['measureB-1'], host: 'Processor2' }), { many: [{ op: 'runs-on', node: 'measureB-1', processor: 2 }] });
  assert.equal(g({ op: 'undo' }), true);
});

test('the flow: damaged frames, unpaired dims and Match holding, at their times in the window; the store read twice', async () => {
  const { asFound, boardDesign, timelineOf, lastNight, tonight, pipeKey } = await load();
  const { fixedChain } = await ex('understand');
  // As found, a damaged frame is marked only up to Calibrate A, which writes it out anew.
  const found = timelineOf(asFound(), { recording: lastNight() });
  assert.ok(found.marks.some(mark => mark.mark === 'damaged' && mark.connection === pipeKey('camera', 'optical1-calibrateA')));
  assert.ok(!found.marks.some(mark => mark.mark === 'damaged' && mark.connection !== pipeKey('camera', 'optical1-calibrateA')));
  // Fixed, it reaches Drop damaged A and goes no further.
  const fixed = timelineOf(fixedChain(), { recording: lastNight() });
  assert.ok(fixed.marks.some(mark => mark.connection === pipeKey('camera', 'optical1-dropA')));
  assert.ok(fixed.marks.every(mark => mark.connection === pipeKey('camera', 'optical1-dropA')));
  for (const mark of [...found.marks, ...fixed.marks]) assert.ok(mark.fromMs >= 0 && mark.fromMs < 10000);
  // Heat: Match holds dims for the late heat; with no window, dims go unpaired.
  const waiting = timelineOf(boardDesign(FAMILIES.copies), { recording: tonight() });
  assert.ok(waiting.holds.length > 0 && waiting.holds.every(hold => hold.instance === 'matchHeat' && hold.toMs >= hold.fromMs));
  const none = timelineOf(boardDesign({ ...FAMILIES.copies, window: 0 }), { recording: tonight() });
  assert.ok(none.marks.some(mark => mark.mark === 'unpaired'));
  const store = boardDesign(FAMILIES.store);
  assert.deepEqual(timelineOf(store, { recording: tonight(), doubled: true }).labels, { store: 'counts twice' });
});

test('a design the student is still building (a port open) is drawn and annotated without a replay', async () => {
  const { boardDesign, applyEdit, studioDesign, timelineOf, tonight } = await load();
  const open = applyEdit(boardDesign({ optical: 'legacy' }), { op: 'add', filter: 'match', after: 'detect' }).design;
  const model = studioDesign(open, { sources: ['camera', 'heat'], measuredOn: tonight() });
  assert.ok(model.instances.some(item => item.id === 'match-1'));
  assert.deepEqual(timelineOf(open, { recording: tonight() }), { marks: [], holds: [], labels: {} });
});

test('every model stays within the Studio’s 32 types, with the palette of the last goal and the largest designs', async () => {
  const { boardDesign, studioDesign, studioPipeline, filterOf, tonight } = await load();
  for (const choices of [...Object.values(FAMILIES), { optical: 'legacy', heat: 'copy', laser: 'copy', window: 600, laserWindow: 0 }]) {
    const design = boardDesign(choices);
    const palette = studioPipeline(design, { sources: sourcesOf(choices), goal: 3 }).palette.map(entry => filterOf(entry.type));
    const model = studioDesign(design, { sources: sourcesOf(choices), measuredOn: tonight(), palette });
    assert.ok(model.types.length <= 32, `${model.types.length} types`);
    for (const filter of palette) assert.ok(model.types.some(type => type.id.toLowerCase() === filter.toLowerCase()), filter);
  }
});

test('the handbook counts an edit made as several at once (a drop on the stage, a branch moved to a processor)', async () => {
  const { cardsMet } = await import('../../js/voidbound/exercises/new-instrument-board-play.mjs');
  const several = { kind: 'edit', edits: [{ op: 'add', filter: 'unpackC', id: 'unpackC-1', after: 'laser' }, { op: 'runs-on', node: 'unpackC-1', processor: 2 }] };
  assert.ok(cardsMet({ ni: { design: [several] } }).includes('intermediary'));
});

test('a processor’s load in the rail says its number, and "late" in words when it is over, not by colour alone', async () => {
  const { loadSignal } = await import('../../js/voidbound/exercises/new-instrument-board-signals.mjs');
  assert.deepEqual(loadSignal(undefined), { tone: 'off', words: 'no reading', level: 0 });
  assert.deepEqual(loadSignal(17), { tone: 'ok', words: '17 %', level: 0.17 });
  assert.deepEqual(loadSignal(100), { tone: 'ok', words: '100 %', level: 1 });
  assert.deepEqual(loadSignal(114), { tone: 'warn', words: '114 %, late', level: 1.14 });
});

test('a store dropped on the stage, which the guard pairs with removing Count bursts, is one accepted edit in the game', async () => {
  const { boardDesign, pipeKey, gameEditsOf } = await load();
  const { designState } = await import('../../js/voidbound/exercises/new-instrument-board-goals.mjs');
  const start = boardDesign({ optical: 'legacy', heat: 'copy' });
  const match = start.nodes.find(node => node.filter === 'match');
  const made = [{ op: 'insert', type: 'Store', instance: 'store-1', connection: pipeKey(match.id, 'count') }, { op: 'remove', instance: 'count' }];
  const edits = gameEditsOf(made, start);
  const state = designState([{ kind: 'edit', edits }], { start });
  assert.equal(state.lastRefusal, null);
  assert.ok(state.design.nodes.some(node => node.filter === 'store'));
  assert.ok(!state.design.nodes.some(node => node.id === 'count'));
});

test('each palette entry says what it does and what one more costs Kite from what he has built; the store is a store', async () => {
  const { boardDesign, studioPipeline, applyEdit } = await load();
  // A heat branch begun, its end still open: every group of the list is offered (pedagogy 6).
  const design = applyEdit(boardDesign({ optical: 'legacy' }), { op: 'add', filter: 'measureB', after: 'heat' }).design;
  const palette = studioPipeline(design, { sources: ['camera', 'heat'], goal: 1 }).palette;
  const entry = type => palette.find(item => item.type === type);
  for (const item of palette) { assert.ok(item.does, item.type); assert.match(item.cost, /\d+ min/, item.type); }
  // The cost in the list's words: new, a change of the A filter with the whole count again, or wiring alone.
  assert.equal(entry('DropB').cost, 'new: 10 min');
  // A general filter is a change only once the A filter it replaces goes; until then the clock counts it new (play-through 5, item 25).
  assert.equal(entry('Drop').cost, 'new: 10 min; or 5 min as a change to Drop damaged A once that goes, and 2 min to run the whole count again');
  // Priced from what Kite has built, as his clock is: a Measure B only placed is still new.
  const placed = studioPipeline(design, { sources: ['camera', 'heat'], goal: 1, built: boardDesign({ optical: 'legacy' }) }).palette;
  assert.equal(placed.find(item => item.type === 'MeasureB').cost, 'new: 10 min');
  assert.equal(entry('DropA').cost, '1 min to wire');
  assert.equal(entry('Match').cost, '1 min to wire');
  // Four groups, each with its heading and line, in the script's order but for the join group, which the open end
  // brings first (play-through 4, item 1); the store marked as one.
  const { groups } = studioPipeline(design, { sources: ['camera', 'heat'], goal: 1 });
  assert.deepEqual(groups.map(group => group.heading), ['To bring two cameras’ data together', 'For the heat camera only', 'For any camera', 'In the chain already']);
  assert.deepEqual([entry('DropB').group, entry('UnpackB').group, entry('Match').group, entry('Store').group, entry('DropA').group], ['heat', 'any', 'join', 'join', 'chain']);
  assert.equal(entry('Store').store, true);
});

test('the counts under the cards: damaged frames into Measure as found, the heat Match as the deck reads it, late lines into Report', async () => {
  const { boardDesign, asFound, lastNight, tonight, tracesOf } = await load();
  assert.deepEqual(tracesOf(asFound(), lastNight()), { 'opt3-measureA': ['3 damaged got in'] });
  const copies = boardDesign({ optical: 'legacy', heat: 'copy', window: 600 });
  assert.deepEqual(tracesOf(copies, tonight(), { heat: { got: 566, of: 596 } }).matchHeat, ['30 of 596 dims without heat']);
  assert.equal(tracesOf(copies, tonight(), { heat: { got: 596, of: 596 } }).matchHeat, undefined, 'nothing to say when every dim has heat');
  const tooLong = boardDesign({ optical: 'legacy', heat: 'copy', window: 3000 });
  assert.match(tracesOf(tooLong, lastNight()).report?.[0] ?? '', /^\d+ lines? late$/);
});

test('the store takes a writer per camera on the stage: its type has an input for each, and each pipe into it ends on its own', async () => {
  const { boardDesign, studioDesign, tonight, studioId } = await load();
  const design = boardDesign({ optical: 'legacy', heat: 'copy', laser: 'copy', join: 'store' });
  const model = studioDesign(design, { sources: ['camera', 'heat', 'laser'], measuredOn: tonight() });
  const store = model.instances.find(item => model.types.find(type => type.id === item.type)?.label === 'Shared store');
  assert.ok(store, 'a store on the stage');
  const type = model.types.find(item => item.id === store.type);
  assert.equal(type.inputs.length, 3);
  const into = model.connections.filter(link => link.to.startsWith(`${store.id}.`)).map(link => link.to);
  assert.equal(new Set(into).size, into.length, into.join(', '));
  assert.ok(into.length >= 2);
});

test('every pipe of every design says what it carries, so the stage’s bar can name it', async () => {
  const { boardDesign, asFound, studioDesign, studioPipeline, tonight } = await load();
  const designs = [[asFound(), ['camera']], ...Object.values(FAMILIES).map(choices => [boardDesign(choices), sourcesOf(choices)]),
    [boardDesign({ optical: 'legacy', heat: 'copy', laser: 'copy', join: 'store' }), ['camera', 'heat', 'laser']]];
  for (const [design, sources] of designs) {
    const { kinds } = studioPipeline(design, { sources, goal: 3 });
    const { connections } = studioDesign(design, { sources, measuredOn: tonight() });
    const unnamed = connections.filter(link => !kinds[link.id]).map(link => link.id);
    assert.deepEqual(unnamed, [], sources.join(', '));
  }
});

test('a store on the stage has the palette’s store type, so the Studio draws it as a data store, with its measured time', async () => {
  const { boardDesign, studioDesign, studioPipeline, filterOf, tonight } = await load();
  const design = boardDesign(FAMILIES.store);
  const palette = studioPipeline(design, { sources: sourcesOf(FAMILIES.store), goal: 3 }).palette;
  const storeEntry = palette.find(entry => entry.store);
  const model = studioDesign(design, { sources: sourcesOf(FAMILIES.store), measuredOn: tonight(), palette: palette.map(entry => filterOf(entry.type)) });
  const store = model.instances.find(item => item.id.startsWith('store'));
  assert.equal(store.type, storeEntry.type);
  assert.equal(model.types.filter(type => type.id === storeEntry.type).length, 1);
});

test('pedagogy 6: Design’s list opens with the two ways to give heat what optical has; the joining group comes when a branch ends open', async () => {
  const { studioPipeline, applyEdit } = await load();
  const { fixedChain } = await import('../../js/voidbound/exercises/new-instrument-board-understand.mjs');
  const groupsOf = design => studioPipeline(design, { sources: ['camera', 'heat'], goal: 1 }).groups.map(group => group.id);
  const start = fixedChain();
  assert.deepEqual(groupsOf(start), ['heat', 'any', 'chain'], 'nothing joins yet: no join group');
  const measured = applyEdit(start, { op: 'add', filter: 'measureB', after: 'heat' }).design;
  // It comes first in the list: below the general filters it sat under the fold, and the student never saw it
  // (play-through 4, item 1).
  assert.deepEqual(groupsOf(measured), ['join', 'heat', 'any', 'chain'], 'Measure B hands on to nothing: the join group comes, first');
  const joined = applyEdit(applyEdit(measured, { op: 'add', filter: 'match', after: 'detect' }).design, { op: 'connect', from: 'measureB-1', to: 'match-1' }).design;
  assert.deepEqual(groupsOf(joined), ['heat', 'any', 'join', 'chain'], 'joined: the list in its own order again');
  const laserOpen = applyEdit(joined, { op: 'add', filter: 'measureC', after: 'laser' }).design;
  const goalThree = design => studioPipeline(design, { sources: ['camera', 'heat', 'laser'], goal: 3 }).groups.map(group => group.id);
  assert.equal(goalThree(joined)[0], 'heat', 'the laser not yet begun');
  assert.equal(goalThree(laserOpen)[0], 'join', 'the laser’s branch ends open: the join group first');
  assert.ok(studioPipeline(measured, { sources: ['camera', 'heat'], goal: 1 }).palette.some(entry => entry.label === 'Match'));
  assert.ok(groupsOf(start).length < studioPipeline(start, { sources: ['camera', 'heat', 'laser'], goal: 3 }).groups.length, 'from goal two on, every group');
});

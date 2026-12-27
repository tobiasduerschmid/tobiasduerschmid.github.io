// Exercise 2 on one board: the phases' logic (new-instrument-board-understand.mjs, -requirements.mjs, -goals.mjs,
// -ending.mjs). Each test plays a few acts and checks what the student is told and offered next. Every phase is
// derived from the acts alone, so the same acts after a reload give the same board.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const ex = file => import(`../../js/voidbound/exercises/new-instrument-board-${file}.mjs`);
const ids = blocks => blocks.flatMap(block => block.lines.map(line => line.id));
const lastAct = blocks => blocks.at(-1).act;

const OPENED = [{ kind: 'line', line: 5 }, { kind: 'close' }, { kind: 'handover' }];

test('Understand: Sophia’s opening answers the line pressed (five, seven before and after five, eight, any other), then hands over', async () => {
  const { understandLinesAfter, understandState, understandOpening } = await ex('understand');
  assert.deepEqual(ids(understandOpening()), ['u-open-1', 'u-open-1b', 'u-open-2', 'u-open-3', 'u-open-3b']);
  assert.equal(lastAct(understandOpening()).kind, 'press-line');
  const reply = events => ids(understandLinesAfter(events));
  assert.deepEqual(reply([{ kind: 'line', line: 3 }]), ['u-line-other']);
  assert.deepEqual(reply([{ kind: 'line', line: 8 }]), ['u-line-8']);
  assert.deepEqual(reply([{ kind: 'line', line: 7 }]), ['u-line-7-first']);
  assert.equal(lastAct(understandLinesAfter([{ kind: 'line', line: 7 }])).kind, 'press-line', 'seven alone is not the one she means');
  assert.deepEqual(reply([{ kind: 'line', line: 5 }]), ['u-line-5', 'u-close-1', 'u-close-2']);
  assert.deepEqual(reply([{ kind: 'line', line: 5 }, { kind: 'line', line: 7 }]), ['u-line-7-after'], 'seven may still be pressed after five');
  assert.deepEqual(reply([{ kind: 'line', line: 5 }, { kind: 'ask', id: 'u-q-before' }]), ['u-q-before', 'u-a-before']);
  assert.deepEqual(reply([{ kind: 'line', line: 5 }, { kind: 'close' }]), ['u-close-3']);
  assert.equal(lastAct(understandLinesAfter([{ kind: 'line', line: 5 }, { kind: 'close' }])).kind, 'handover');
  assert.ok(understandState(OPENED).handedOver);
  assert.equal(understandState([{ kind: 'line', line: 7 }, { kind: 'close' }, { kind: 'handover' }]).handedOver, false, 'only once line five is found');
});

test('Understand: the search takes any pipe in any order; Kite asks about Calibrate once both pipes beside it are seen, in either order', async () => {
  const { understandLinesAfter, openPipes, predictionBefore } = await ex('understand');
  assert.deepEqual(openPipes(OPENED), [1, 2, 3, 4, 5, 6]);
  assert.equal(predictionBefore(OPENED, 2), null, 'no prediction before a pipe');
  const after = events => ids(understandLinesAfter([...OPENED, ...events]));
  assert.deepEqual(after([{ kind: 'pipe', pipe: 4 }]), ['u-see-4'], 'a pipe from the middle first');
  for (const order of [[1, 2], [2, 1]]) {
    const events = order.map(pipe => ({ kind: 'pipe', pipe }));
    assert.deepEqual(after(events), [`u-see-${order[1]}`, 'q-calibrate'], order.join(' then '));
    assert.equal(lastAct(understandLinesAfter([...OPENED, ...events])).kind, 'answer');
  }
  // Four pipes without both of the first two: the hint to compare them.
  assert.deepEqual(after([6, 5, 4, 3].map(pipe => ({ kind: 'pipe', pipe }))), ['u-see-3', 'u-hint-compare']);
  // A filter pressed says two sentences more about its job, once.
  assert.deepEqual(after([{ kind: 'box', filter: 'calibrateA' }]), ['u-more-calibrateA']);
  assert.deepEqual(after([{ kind: 'box', filter: 'calibrateA' }, { kind: 'box', filter: 'calibrateA' }]), []);
});

test('Understand: each answer about Calibrate, the two ways to change, the ports at the first move, and the Count lamp after the replay', async () => {
  const { understandLinesAfter, understandState } = await ex('understand');
  const seen = [...OPENED, { kind: 'pipe', pipe: 1 }, { kind: 'pipe', pipe: 2 }];
  const answered = answer => ids(understandLinesAfter([...seen, { kind: 'answer', answer }]));
  // A wrong answer gets its feedback and leaves the other answers to try, with the question; the explanation waits
  // for the right one (pedagogy review, finding 2).
  assert.deepEqual(answered('a-cal-repaired'), ['a-cal-repaired', 'u-cal-repaired']);
  const retry = lastAct(understandLinesAfter([...seen, { kind: 'answer', answer: 'a-cal-repaired' }]));
  assert.deepEqual([retry.kind, retry.prompt, retry.answers], ['answer', 'q-calibrate', ['a-cal-checksum', 'a-cal-count']]);
  const twice = [...seen, { kind: 'answer', answer: 'a-cal-repaired' }, { kind: 'answer', answer: 'a-cal-count' }];
  assert.deepEqual(ids(understandLinesAfter(twice)), ['a-cal-count', 'u-cal-count']);
  assert.deepEqual(lastAct(understandLinesAfter(twice)).answers, ['a-cal-checksum']);
  assert.deepEqual(ids(understandLinesAfter([...twice, { kind: 'answer', answer: 'a-cal-checksum' }])),
    ['a-cal-checksum', 'u-cal-checksum', 'u-cal-why', 'q-measure']);
  // Then what Measure makes of a black frame: asked, not said (pedagogy review, finding 8).
  const calibrated = [...twice, { kind: 'answer', answer: 'a-cal-checksum' }];
  assert.deepEqual(lastAct(understandLinesAfter(calibrated)).answers, ['a-measure-skip', 'a-measure-zero', 'a-measure-short']);
  assert.deepEqual(ids(understandLinesAfter([...calibrated, { kind: 'answer', question: 'measure', answer: 'a-measure-short' }])), ['a-measure-short', 'u-measure-short']);
  assert.deepEqual(ids(understandLinesAfter([...calibrated, { kind: 'answer', question: 'measure', answer: 'a-measure-zero' }])), ['a-measure-zero', 'u-measure-zero', 'u-change-q']);
  assert.deepEqual(ids(understandLinesAfter([...twice, { kind: 'answer', answer: 'a-cal-count' }])), [], 'an answer tried once is not answered again');
  const toChange = [...seen, { kind: 'answer', answer: 'a-cal-checksum' }, { kind: 'answer', question: 'measure', answer: 'a-measure-zero' }];
  assert.equal(lastAct(understandLinesAfter(toChange)).kind, 'change');
  assert.deepEqual(ids(understandLinesAfter([...toChange, { kind: 'change', choice: 'change' }])), ['a-change-change', 'u-change-change-1', 'u-change-change-2', 'u-change-change-3', 'u-change-move']);
  const ready = [...toChange, { kind: 'change', choice: 'move' }];
  assert.equal(lastAct(understandLinesAfter(ready)).kind, 'move');
  assert.equal(understandState(ready).controls.ports, false, 'no ports before the first move');
  // The first move is refused: the ports come on and are explained before the refusal names what a filter takes.
  const refused = [...ready, { kind: 'move', edit: { op: 'move', node: 'optical3-measureA', before: 'optical1-calibrateA' } }];
  const lines = understandLinesAfter(refused)[0].lines;
  assert.deepEqual(lines.map(line => line.id), ['u-ports', 'u-refused-1']);
  assert.equal(lines[1].text, 'That doesn’t fit: Calibrate can’t read one number per item. Each filter takes one kind of item.');
  assert.ok(understandState(refused).controls.ports && understandState(refused).concepts.includes('port'));
  const moved = [...refused, { kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }];
  assert.deepEqual(ids(understandLinesAfter(moved)), ['u-moved', 'q-fix']);
  const replayed = [...moved, { kind: 'fix-predicted', answer: [5] }, { kind: 'replay' }];
  assert.deepEqual(ids(understandLinesAfter(replayed)), ['u-fix-five-only', 'u-plausible', 'u-count-lamp']);
  // Kite asks why the order mattered (it was the student's question): three answers, tried until the right one.
  const shown = [...replayed, { kind: 'show-sophia' }];
  assert.deepEqual(ids(understandLinesAfter(shown)), ['u-sophia-fixed', 'u-cause', 'q-order']);
  const order = answer => ({ kind: 'answer', question: 'order', answer });
  assert.deepEqual(lastAct(understandLinesAfter(shown)).answers, ['a-order-broke', 'a-order-checksum', 'a-order-kind']);
  assert.deepEqual(ids(understandLinesAfter([...shown, order('a-order-kind')])), ['a-order-kind', 'u-order-kind']);
  assert.deepEqual(lastAct(understandLinesAfter([...shown, order('a-order-kind')])).answers, ['a-order-broke', 'a-order-checksum']);
  const done = [...shown, order('a-order-kind'), order('a-order-checksum')];
  assert.deepEqual(ids(understandLinesAfter(done)), ['a-order-checksum', 'u-order-checksum']);
  assert.equal(lastAct(understandLinesAfter(done)).kind, 'next-phase');
  assert.ok(understandState(done).done);
});

test('Requirements: a talk ends only after a question; Malik and Kite’s idea come once both talks are done, then the scenarios; a missing part is counted', async () => {
  const { requirementsLinesAfter, requirementsState } = await ex('requirements');
  // "Thank you" before any question is not offered, and does nothing.
  const silent = [{ kind: 'talk', who: 'sophia' }];
  assert.equal(requirementsLinesAfter(silent)[0].act.thanks, false);
  assert.deepEqual(ids(requirementsLinesAfter([...silent, { kind: 'thanks' }])), []);
  assert.equal(requirementsState([...silent, { kind: 'thanks' }]).open, 'sophia');
  const sophia = [{ kind: 'talk', who: 'sophia' }, { kind: 'ask', id: 's-q-every' }, { kind: 'thanks' }];
  assert.deepEqual(ids(requirementsLinesAfter(sophia)), ['s-close']);
  const both = [...sophia, { kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-format' }, { kind: 'ask', id: 'm-q-after' }, { kind: 'ask', id: 'm-q-time' }, { kind: 'thanks' }];
  // Malik's word and Kite's idea each come after an act of the student's, not after "Go on" (review C1).
  // Mara has said the heat camera writes its own format: as her talk ends, Kite names the formats.
  assert.deepEqual(ids(requirementsLinesAfter(both)), ['m-close', 'k-rename', 'k-rename-2']);
  assert.ok(requirementsState(both).renamed);
  const noFormat = [...sophia, { kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-time' }, { kind: 'thanks' }];
  assert.deepEqual(ids(requirementsLinesAfter(noFormat)), ['m-close']);
  assert.equal(requirementsState(noFormat).renamed, false);
  assert.deepEqual(ids(requirementsLinesAfter([...both, { kind: 'malik' }])), ['k-malik-0', 'k-malik-2']);
  const heard = [...both, { kind: 'malik' }, { kind: 'malik-done' }];
  // No card to sort (round 3): Kite's idea, then the scenarios.
  assert.deepEqual(ids(requirementsLinesAfter(heard)), ['k-idea']);
  assert.deepEqual(ids(requirementsLinesAfter([...heard, { kind: 'scenarios' }])), ['sc-intro-1', 'sc-intro-2']);
  const shown = [...heard, { kind: 'scenarios' }, { kind: 'card', scenario: 'changing', part: 'stimulus', card: 'next-instrument' }, { kind: 'show' }];
  assert.match(requirementsLinesAfter(shown)[0].lines[0].text, /^4 parts are still empty/);
  assert.equal(requirementsState(shown).read, false);
});

test('Pedagogy 4: the two performance measures are blank, filled from cards; a measure whose answer was not asked sends the student back to Sophia', async () => {
  const { requirementsLinesAfter, requirementsState } = await ex('requirements');
  const card = (scenario, part, id) => ({ kind: 'card', scenario, part, card: id });
  const talked = [{ kind: 'talk', who: 'sophia' }, { kind: 'ask', id: 's-q-see' }, { kind: 'thanks' },
    { kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-format' }, { kind: 'ask', id: 'm-q-after' }, { kind: 'ask', id: 'm-q-time' }, { kind: 'thanks' },
    { kind: 'malik' }, { kind: 'malik-done' }, { kind: 'scenarios' }, card('changing', 'stimulus', 'next-instrument')];
  // The changing scenario filled: the keeping-up measures need Sophia's answers, which the student did not ask.
  const changing = [...talked, card('changing', 'measure', 'minutes')];
  assert.deepEqual(ids(requirementsLinesAfter(changing)), ['sc-c-meas-ok', 'sc-p-parts', 'sc-p-ask']);
  assert.deepEqual(lastAct(requirementsLinesAfter(changing)), { kind: 'talk', choices: ['sophia'] });
  const back = [...changing, { kind: 'talk', who: 'sophia' }];
  assert.deepEqual(ids(requirementsLinesAfter(back)), ['sc-p-again'], 'opened again, without her greeting');
  assert.deepEqual(lastAct(requirementsLinesAfter(back)).ask, ['s-q-when', 's-q-every'], 'the questions left');
  const asked = [...back, { kind: 'ask', id: 's-q-every' }, { kind: 'ask', id: 's-q-when' }, { kind: 'thanks' }];
  assert.deepEqual(ids(requirementsLinesAfter(asked)), [], 'closed again without a second goodbye');
  assert.equal(lastAct(requirementsLinesAfter(asked)).kind, 'cards');
  // A wrong card gets its reply; the right ones fill the measures.
  assert.deepEqual(ids(requirementsLinesAfter([...asked, card('late-heat', 'measure', 'every-dim')])), ['sc-p-meas-every']);
  const filled = [...asked, card('late-heat', 'environment', 'buoy'), card('late-heat', 'measure', 'nine-in-ten'), card('no-heat', 'measure', 'next-burst'), { kind: 'show' }];
  assert.ok(requirementsState(filled).read);
  // Opened again only for a measure still needed.
  assert.equal(requirementsState([...talked, { kind: 'talk', who: 'mara' }]).open, null);
});

test('play-through 5, item 1: a talk left after one question offers no card built on a fact never heard; Kite sends the student back by name', async () => {
  const { requirementsLinesAfter, requirementsState } = await ex('requirements');
  const { SCENARIOS } = await ex('script');
  // Mara asked only about the format: what is coming and Kite's minutes were never said.
  const early = [{ kind: 'talk', who: 'sophia' }, { kind: 'ask', id: 's-q-see' }, { kind: 'thanks' },
    { kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-format' }, { kind: 'thanks' }, { kind: 'malik' }, { kind: 'malik-done' }, { kind: 'scenarios' }];
  const read = requirementsLinesAfter(early);
  assert.deepEqual(ids(read), ['sc-intro-1', 'sc-c-ask'], 'Kite names Mara for what the first scenario still needs');
  assert.match(read.at(-1).lines.at(-1).text, /needs two things from Mara: what else is coming/);
  assert.deepEqual(lastAct(read), { kind: 'talk', choices: ['mara'] }, 'no cards until she is asked');
  // A card picked anyway (an old save, a stale key) fills nothing.
  const forced = [...early, { kind: 'card', scenario: 'changing', part: 'stimulus', card: 'next-instrument' }];
  assert.equal(requirementsState(forced).filled['changing/stimulus'], undefined);
  // Opened again, Mara greets in her own words, and offers what is left.
  const back = [...early, { kind: 'talk', who: 'mara' }];
  assert.deepEqual(ids(requirementsLinesAfter(back)), ['sc-m-again']);
  assert.deepEqual(lastAct(requirementsLinesAfter(back)).ask, ['m-q-data', 'm-q-time', 'm-q-after', 'm-q-where']);
  // One of the two asked and the talk left again: Kite names what is still missing, and only that.
  const half = [...back, { kind: 'ask', id: 'm-q-after' }, { kind: 'thanks' }];
  assert.deepEqual(ids(requirementsLinesAfter(half)), ['sc-c-ask-time']);
  assert.deepEqual(lastAct(requirementsLinesAfter(half)), { kind: 'talk', choices: ['mara'] });
  const both = [...half, { kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-time' }, { kind: 'thanks' }];
  assert.equal(lastAct(requirementsLinesAfter(both)).kind, 'cards');
  // Every part the student fills names the question its cards rest on, so none is offered unheard.
  for (const part of [SCENARIOS.changing.parts.stimulus, SCENARIOS.changing.parts.measure]) assert.ok(part.asks, part.name);
});

test('play-through 5, items 1 and 31: Mara’s goodbye names nothing she has not said, and is no “Go on” beside the Go on key', async () => {
  const { lineOf } = await ex('script');
  assert.doesNotMatch(lineOf('m-close').text, /next instrument|^Go on/);
});

const HEAT_COPIES = [
  { kind: 'opened', what: 'heat' },
  { kind: 'edit', edit: { op: 'add', filter: 'measureB', after: 'heat' } }, { kind: 'edit', edit: { op: 'add', filter: 'calibrateB', after: 'heat' } },
  { kind: 'edit', edit: { op: 'add', filter: 'match', after: 'detect' } }, { kind: 'edit', edit: { op: 'connect', from: 'measureB-1', to: 'match-1' } }, { kind: 'edit', edit: { op: 'window', node: 'match-1', ms: 600 } },
];

test('Design: goal 1 met opens goal 2 with the same replay; copies within the changing-it measure are offered to build', async () => {
  const { designLinesAfter, designState } = await ex('goals');
  const met = [...HEAT_COPIES, { kind: 'replay' }];
  // The same replay's goal-two reaction follows at once: no "Read the table" (round 3).
  const reply = designLinesAfter(met);
  assert.equal(lastAct(reply).kind, 'build');
  assert.deepEqual(ids(reply), ['x-g1-done', 'd-g2-1', 'x-g2-copy-2', 'x-heat-nodrop', 'd-build-ask']);
  const replayed = met;
  const state = designState(replayed);
  assert.equal(state.goal, 2);
  assert.deepEqual([state.clock.designMinutes, state.clock.nextEstimate], [30, 23]);
  const built = designState([...replayed, { kind: 'build', how: 'build' }]);
  assert.deepEqual([built.spent, built.clock.minutesLeft], [30, 40]);
});

test('Design: three copies of heat make changing it red; built as it is, Mara says it goes in the record', async () => {
  const { designLinesAfter } = await ex('goals');
  const three = [...HEAT_COPIES.slice(0, 3), { kind: 'edit', edit: { op: 'add', filter: 'dropB', after: 'heat' } }, ...HEAT_COPIES.slice(3), { kind: 'replay' }, { kind: 'opened', what: 'table' }];
  const reply = designLinesAfter(three);
  assert.ok(ids(reply).includes('d-build-ask-red'));
  assert.equal(lastAct(reply).how, 'as-is');
  assert.deepEqual(ids(designLinesAfter([...three, { kind: 'build', how: 'as-is' }])), ['d-built', 'd-built-red-mara']);
});

test('Design: undo takes back the last edit; a replay after it is judged on the design as it stands', async () => {
  const { designState } = await ex('goals');
  const { sameDesign } = await ex('edits');
  const before = designState(HEAT_COPIES);
  const extra = designState([...HEAT_COPIES, { kind: 'edit', edit: { op: 'add', filter: 'dropA', after: 'optical1-dropA' } }, { kind: 'undo' }]);
  assert.equal(extra.canUndo, true);
  assert.ok(sameDesign(before.design, extra.design));
  assert.equal(designState([...HEAT_COPIES, { kind: 'replay' }, { kind: 'edit', edit: { op: 'window', node: 'match-1', ms: 0 } }]).changedSince, true);
});

test('Design: each third hint step that changes the design moves the student past the kind it was for', async () => {
  const { designState } = await ex('goals');
  const cases = [
    [{ kind: 'replay' }],
    [...HEAT_COPIES, { kind: 'edit', edit: { op: 'add', filter: 'dropA', after: 'optical1-dropA' } }, { kind: 'replay' }],
  ];
  for (const events of cases) {
    const before = designState(events).last;
    const after = designState([...events, { kind: 'hint', strength: 'change' }, { kind: 'replay' }]).last;
    // An open port may move on to the next box that needs a pipe; any other kind is gone.
    const moved = after.kind !== before.kind || after.values.node !== before.values.node;
    assert.ok(moved, `${before.kind} stayed after its change`);
  }
});

test('Pedagogy 7: the third step for Match’s window names what a shorter and a longer wait cost, and sets no number', async () => {
  const { designState, hintFor } = await ex('goals');
  for (const ms of [0, 200, 2000]) {
    const events = [...HEAT_COPIES.slice(0, -1), { kind: 'edit', edit: { op: 'window', node: 'match-1', ms } }, { kind: 'replay' }];
    const hint = hintFor(events, 'change');
    assert.equal(hint.changes, false, `${ms} ms: nothing set`);
    assert.doesNotMatch(hint.line.text, /\d+ ms|600/, `${ms} ms: no number given`);
    assert.match(hint.line.text, /long/i);
    const after = designState([...events, { kind: 'hint', strength: 'change' }]);
    assert.equal(after.design.nodes.find(node => node.id === 'match-1').params.window, ms, 'the window stays where the student set it');
  }
});

test('Design: the choices stay the student’s; not keeping up and changing it red get the costs, not a change', async () => {
  const { designState, hintFor } = await ex('goals');
  const three = [...HEAT_COPIES.slice(0, 3), { kind: 'edit', edit: { op: 'add', filter: 'dropB', after: 'heat' } }, ...HEAT_COPIES.slice(3), { kind: 'replay' }];
  const hint = hintFor(three, 'change');
  assert.equal(hint.line.id, 'h-change-3');
  assert.match(hint.line.text, /^With an Unpack per camera, .*heat costs \d+ and the next \d+\. Your call\.$/);
  assert.equal(hint.changes, false);
  const unchanged = designState([...three, { kind: 'hint', strength: 'change' }]);
  assert.equal(unchanged.changedSince, false);
});

test('Design: the laser past dawn is built late only by the student’s choice, and the Captain moves it to the next count', async () => {
  const { designLinesAfter, designState } = await ex('goals');
  const three = [...HEAT_COPIES.slice(0, 3), { kind: 'edit', edit: { op: 'add', filter: 'dropB', after: 'heat' } }, ...HEAT_COPIES.slice(3), { kind: 'replay' },
    { kind: 'opened', what: 'table' }, { kind: 'build', how: 'as-is' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    ...['measureC', 'calibrateC', 'dropC'].map(filter => ({ kind: 'edit', edit: { op: 'add', filter, after: 'laser' } })),
    { kind: 'edit', edit: { op: 'add', filter: 'match', after: 'match-1' } }, { kind: 'edit', edit: { op: 'window', node: 'match-2', ms: 0 } },
    { kind: 'edit', edit: { op: 'connect', from: 'measureC-1', to: 'match-2' } }, { kind: 'replay' }];
  const reply = designLinesAfter(three);
  assert.deepEqual(ids(reply), ['x-clock-other']);
  assert.match(reply[0].lines[0].text, /miss dawn by 5\./);
  assert.deepEqual(ids(designLinesAfter([...three, { kind: 'build', how: 'late' }])), ['x-clock-captain', 'x-clock-sophia']);
  const done = designState([...three, { kind: 'build', how: 'late' }]);
  assert.deepEqual([done.late, done.finished], [true, true]);
});

test('play-through 5, item 2: the third hint for the laser past dawn gives both prices in minutes; a hint never calls a holding cell red', async () => {
  const { designState, hintFor } = await ex('goals');
  const three = [...HEAT_COPIES.slice(0, 3), { kind: 'edit', edit: { op: 'add', filter: 'dropB', after: 'heat' } }, ...HEAT_COPIES.slice(3), { kind: 'replay' },
    { kind: 'opened', what: 'table' }, { kind: 'build', how: 'as-is' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    ...['measureC', 'calibrateC', 'dropC'].map(filter => ({ kind: 'edit', edit: { op: 'add', filter, after: 'laser' } })),
    { kind: 'edit', edit: { op: 'add', filter: 'match', after: 'match-1' } }, { kind: 'edit', edit: { op: 'window', node: 'match-2', ms: 0 } },
    { kind: 'edit', edit: { op: 'connect', from: 'measureC-1', to: 'match-2' } }, { kind: 'replay' }];
  const hint = hintFor(three, 'change');
  assert.equal(hint.changes, false, 'the choice stays the student’s');
  // As it is, 5 minutes late; without Calibrate C, what the clock says that design costs.
  const lighter = designState([...three, { kind: 'edit', edit: { op: 'remove', node: 'calibrateC-1' } }]).clock;
  assert.equal(lighter.lateMinutes, 0);
  assert.equal(hint.line.text, `Built as it is, the laser misses dawn by 5. Without its Calibrate it costs me ${lighter.designMinutes} minutes and makes dawn, uncalibrated. Your call.`);
  // Heat by copies that holds in time, "Not yet" said: the hints read the same changing-it cell as the table, which holds.
  const declined = [...HEAT_COPIES, { kind: 'replay' }, { kind: 'not-yet' }];
  const state = designState(declined);
  assert.ok(state.clock.designMinutes + state.clock.nextEstimate <= 70, 'the table’s changing-it cell holds');
  for (const strength of ['look', 'measure', 'change']) assert.doesNotMatch(hintFor(declined, strength).line.text, /doesn’t hold/, strength);
});

test('play-through 5, item 3: after “Not yet” the offer to build stands until the design changes', async () => {
  const { designState } = await ex('goals');
  const declined = designState([...HEAT_COPIES, { kind: 'replay' }, { kind: 'not-yet' }]);
  assert.ok(declined.buildOffered && declined.buildDeclined, 'Build it stays in the panel at once');
  const built = designState([...HEAT_COPIES, { kind: 'replay' }, { kind: 'not-yet' }, { kind: 'build', how: 'build' }]);
  assert.equal(built.goal, 'heat-built', 'and it builds');
  const changed = designState([...HEAT_COPIES, { kind: 'replay' }, { kind: 'not-yet' }, edit({ op: 'window', node: 'match-1', ms: 800 })]);
  assert.ok(changed.changedSince, 'a change hides it until the next replay');
});

test('play-through 5, item 4: Measure where each item is one number already is refused with what to do instead', async () => {
  const { designLinesAfter } = await ex('goals');
  const { DOES } = await ex('script');
  const laser = [...HEAT_COPIES, { kind: 'replay' }, { kind: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    edit({ op: 'add', filter: 'unpackC', after: 'laser' })];
  const refused = designLinesAfter([...laser, edit({ op: 'add', filter: 'measure', after: 'unpackC-1' })]);
  // True whether or not a box follows: the Measure may have been put at a branch's open end.
  assert.match(refused.at(-1).lines.at(-1).text, /one number already\. Leave Measure out and carry that pipe on\./);
  // The list says the same of Unpack C: it turns the laser's format into numbers, not frames.
  assert.doesNotMatch(DOES.unpackC, /frames/);
  assert.match(DOES.unpackC, /one number/);
});

test('Design: the first filter put on processor two brings Malik’s question', async () => {
  const { designLinesAfter } = await ex('goals');
  const events = [{ kind: 'edit', edit: { op: 'runs-on', node: 'detect', processor: 2 } }];
  assert.deepEqual(ids(designLinesAfter(events)), ['x-edit-runs-on', 'd-clock', 'd-clock-2', 'k-malik-call']);
  // Kite's card after Malik's answer has a sentence of its own, not keys alone (play-through 5, item 14).
  assert.deepEqual(ids(designLinesAfter([...events, { kind: 'ask', id: 'k-malik-a' }])), ['k-malik-a', 'k-malik-ok', 'd-after-malik']);
  assert.deepEqual(ids(designLinesAfter([...events, { kind: 'ask', id: 'k-malik-b' }])), ['k-malik-b', 'k-malik-ok-b', 'd-after-malik']);
});

test('The ending: the patch question answered from the student’s design; the record names what the design gave up and its costs', async () => {
  const { designResult } = await ex('goals');
  const { endingLinesAfter, draftRecord } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const events = [...HEAT_COPIES, { kind: 'replay' }, { kind: 'opened', what: 'table' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    ...['measureC', 'dropC'].map(filter => ({ kind: 'edit', edit: { op: 'add', filter, after: 'laser' } })),
    { kind: 'edit', edit: { op: 'add', filter: 'match', after: 'match-1' } }, { kind: 'edit', edit: { op: 'window', node: 'match-2', ms: 0 } },
    { kind: 'edit', edit: { op: 'connect', from: 'measureC-1', to: 'match-2' } }, { kind: 'replay' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }];
  const result = designResult(events);
  const start = fixedChain();
  assert.deepEqual(ids(endingLinesAfter([{ kind: 'answer', question: 'patch', answer: 'p-a-right' }], result, { start })), ['p-a-right', 'p-r-right-copies', 'p-name', 'p-decide']);
  const record = draftRecord(result, { start });
  const text = record.lines.map(line => line.text).join('\n');
  assert.match(text, /Cost of each change on this chain: heat 30 minutes, the laser 23, Mara’s new camera 38/);
  assert.match(text, /Given up: a wait of up to 600 ms on every dim, even when no heat comes; and calibrated laser distances/);
  assert.match(text, /Risk taken: the heat branch has no Drop damaged/);
  assert.match(record.model, /^We left the laser uncalibrated/);
  // A kept patch is in the record by name, with what it will cost (play-through 5, item 8).
  assert.match(text, /^Kite’s patch kept: .* costs 38 minutes/m);
});

// ---------------------------------------------------------------- The review's section C3: lines true for every design

const edit = op => ({ kind: 'edit', edit: op });
const LASER_COPIES_ON_SPARE = [
  ...HEAT_COPIES, { kind: 'replay' }, { kind: 'opened', what: 'table' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
  edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }),
  edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 0 }), edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }),
  edit({ op: 'runs-on', node: 'dropC-1', processor: 2 }),
];

test('C3: laser copies on the spare are named as on the spare; Malik hears the answer that is true; no "one processor couldn’t" in the debrief', async () => {
  const { designLinesAfter, designResult } = await ex('goals');
  const { endingLinesAfter } = await ex('ending');
  const { fixedChain } = await ex('understand');
  // The first box on processor two, with no overload seen: the student says the laser does not need it.
  const called = designLinesAfter(LASER_COPIES_ON_SPARE);
  assert.deepEqual(called.at(-1).act.ask, ['k-malik-b']);
  const events = [...LASER_COPIES_ON_SPARE, { kind: 'ask', id: 'k-malik-b' }, edit({ op: 'runs-on', node: 'measureC-1', processor: 2 }), { kind: 'replay' }];
  assert.deepEqual(ids(designLinesAfter(events)), ['x-hold-second']);
  const result = designResult([...events, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }]);
  const debrief = endingLinesAfter([{ kind: 'answer', question: 'patch', answer: 'p-a-right' }, { kind: 'call' },
    { kind: 'answer', question: 'power', answer: 'e2-a-right' }], result, { start: fixedChain() });
  assert.ok(!ids(debrief).includes('b-performance'));
});

test('C3: general heat filters beside the old optical ones: copies for the camera, the mixed decision in the record, and no wrap-up screens', async () => {
  const { designResult } = await ex('goals');
  const { endingLinesAfter } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const events = [edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'calibrate', after: 'unpackB-1' }),
    edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }), edit({ op: 'add', filter: 'match', after: 'detect' }), edit({ op: 'connect', from: 'measure-1', to: 'match-1' }), edit({ op: 'window', node: 'match-1', ms: 600 }),
    { kind: 'replay' }, { kind: 'opened', what: 'table' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }),
    edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 0 }), edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }),
    { kind: 'replay' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }];
  const result = designResult(events);
  const start = { start: fixedChain() };
  assert.deepEqual(ids(endingLinesAfter([{ kind: 'answer', question: 'patch', answer: 'p-a-right' }], result, start)), ['p-a-right', 'p-r-right-copies', 'p-name', 'p-decide']);
  const said = ids(endingLinesAfter([{ kind: 'answer', question: 'patch', answer: 'p-a-right' }, { kind: 'call' },
    { kind: 'answer', question: 'power', answer: 'e2-a-right' }, { kind: 'answer', question: 'alarm', answer: 'pipe-battery' }], result, start));
  // Round 3 cut the six wrap-up screens: the record says it.
  assert.deepEqual(said.filter(id => id.startsWith('b-')), []);
  assert.equal(said.at(-1), 'rec-intro');
  const { draftRecord } = await ex('ending');
  assert.ok(draftRecord(result, start).lines.some(line => line.id === 'rec-heat-mixed'));
});

test('C3: after Change to general, heat by copies does not say that nothing that works is touched', async () => {
  const { designLinesAfter } = await ex('goals');
  const events = [edit({ op: 'general' }), ...HEAT_COPIES, { kind: 'replay' }, { kind: 'opened', what: 'table' }];
  const said = ids(designLinesAfter(events));
  assert.ok(said.includes('x-g2-copy-2'));
  assert.ok(!said.includes('x-g2-copy-1'));
});

test('C3: a laser with Unpack C is never "two copies were enough"', async () => {
  const { designLinesAfter } = await ex('goals');
  const three = [...HEAT_COPIES.slice(0, 3), edit({ op: 'add', filter: 'dropB', after: 'heat' }), ...HEAT_COPIES.slice(3), { kind: 'replay' },
    { kind: 'opened', what: 'table' }, { kind: 'build', how: 'as-is' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    edit({ op: 'add', filter: 'unpackC', after: 'laser' }), edit({ op: 'add', filter: 'drop', after: 'unpackC-1' }),
    edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 0 }), edit({ op: 'connect', from: 'drop-1', to: 'match-2' }), { kind: 'replay' }];
  const said = ids(designLinesAfter(three));
  assert.ok(said.some(id => id.startsWith('x-')), 'the laser design was replayed in goal 3');
  assert.ok(!said.includes('x-estimate-fewer'));
});

test('C3: a refusal no Unpack mends names the kind in words, never a format letter alone', async () => {
  const { hintFor } = await ex('goals');
  const events = [edit({ op: 'add', filter: 'dropA', after: 'optical3-measureA' })];
  const hint = hintFor(events, 'change');
  assert.equal(hint.line.id, 'h-ref-3-other');
  assert.equal(hint.line.text, 'Nothing I can add makes that pipe fit. Put a filter there whose input port takes one number per item.');
});

test('Pedagogy 3: a heat branch without Drop damaged is warned of before "Build it", and the Scenarios page counts the damaged frames', async () => {
  const { designLinesAfter, designState } = await ex('goals');
  const met = [...HEAT_COPIES, { kind: 'replay' }];
  const said = designLinesAfter(met).flatMap(block => block.lines);
  const warning = said.find(line => line.id === 'x-heat-nodrop');
  const { damaged } = designState(met).last.deck.table;
  assert.ok(damaged.measured > 0 && !damaged.holds, 'damaged heat frames reach the report');
  assert.ok(warning, 'Kite warns in his reaction');
  assert.match(warning.text, new RegExp(`^One thing before you build: .* ${damaged.measured} damaged frames reached the report on the probe’s recording\\.$`));
  assert.ok(said.indexOf(warning) < said.findIndex(line => /^d-build-ask/.test(line.id)), 'before he asks to build');
  // With Drop damaged B on the branch, none get in and nothing is said.
  const dropped = [...HEAT_COPIES, edit({ op: 'add', filter: 'dropB', after: 'heat' }), { kind: 'replay' }];
  assert.equal(designState(dropped).last.deck.table.damaged.measured, 0);
  assert.ok(!designLinesAfter(dropped).flatMap(block => block.lines).some(line => line.id === 'x-heat-nodrop'));
});

test('Play-through 3, 7: swapping the copies for general filters is refused in front of a copy, and the hints name the way out, which works', async () => {
  const { designState, hintFor } = await ex('goals');
  const copies = [...HEAT_COPIES, edit({ op: 'add', filter: 'dropB', after: 'heat' }), { kind: 'replay' }];
  const refused = [...copies, edit({ op: 'add', filter: 'unpackB', after: 'heat' })];
  assert.ok(designState(refused).lastRefusal, 'Unpack B in front of Drop damaged B is refused');
  const hints = ['look', 'measure', 'change'].map(strength => hintFor(refused, strength).line);
  assert.deepEqual(hints.map(line => line.id), ['h-swap-1', 'h-swap-2', 'h-swap-3']);
  assert.match(hints[0].text, /copies .*raw format B/);
  assert.match(hints[2].text, /delete the copies first/i);
  assert.match(hints[2].text, /Unpack B after the heat camera/);
  assert.equal(hintFor(refused, 'change').changes, false, 'the swap stays the student’s');
  // The way the hints name: each copy deleted, then Unpack B and the general filters, joined to Match.
  const out = [...refused, ...['dropB-1', 'calibrateB-1', 'measureB-1'].map(node => edit({ op: 'remove', node })),
    edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'drop', after: 'unpackB-1' }),
    edit({ op: 'add', filter: 'calibrate', after: 'drop-1' }), edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }),
    edit({ op: 'connect', from: 'measure-1', to: 'match-1' })];
  for (let at = refused.length + 1; at <= out.length; at++) assert.equal(designState(out.slice(0, at)).lastRefusal, null, `step ${at - refused.length} goes through`);
});

test('Kite’s follow-ups carry exercise 2’s pictures, each opening only once the student has found what it shows, and offer only terms said by now', async () => {
  const yaml = require('js-yaml');
  const fs = require('node:fs');
  const path = require('node:path');
  const { pictures } = yaml.load(fs.readFileSync(path.join(__dirname, '../../_data/stargazer_concepts.yml'), 'utf8'));
  const { newInstrumentBoard } = await import('../../js/voidbound/exercises/new-instrument-board.mjs');
  const { followUps } = newInstrumentBoard.kite;
  const shown = Object.values(followUps).filter(item => item.picture).map(item => item.picture);
  assert.deepEqual([...new Set(shown.map(picture => picture.id))].sort(), ['copies-general', 'filter-order', 'filter-pipe', 'match-wait', 'runs-on']);
  for (const { id } of shown) assert.ok(pictures.some(picture => picture.id === id), `${id} is in the pictures' data`);
  const opens = (id, state) => shown.find(picture => picture.id === id).when?.(state) ?? true;
  const start = { done: [], ni: { understand: [], design: [] } };
  // The whole chain by name waits for the search to end: it names the boxes the walk names one by one, in the order
  // the student mends (play-through 4, item 5).
  for (const id of ['filter-pipe', 'filter-order', 'match-wait', 'copies-general', 'runs-on']) assert.equal(opens(id, start), false, `${id} waits`);
  for (const id of ['filter-pipe', 'filter-order']) assert.equal(opens(id, { ...start, done: ['chain/twelve'] }), true, id);
  assert.equal(opens('match-wait', { ...start, ni: { design: [{ kind: 'edit' }] } }), true);
  const built = n => ({ ...start, ni: { design: Array.from({ length: n }, () => ({ kind: 'build' })) } });
  assert.deepEqual([opens('copies-general', built(1)), opens('runs-on', built(1)), opens('runs-on', built(2))], [true, false, true]);
  // The list: a question waits until its term has been said.
  const offered = state => Object.keys(followUps).filter(id => followUps[id].when?.(state) ?? true);
  assert.deepEqual(offered({ done: ['chain/opening'], ni: { understand: [], requirements: [], design: [] } }), [], 'the walk’s first step names no term yet');
  const walkedTo = n => ({ done: ['chain/opening', ...Array.from({ length: n }, (_, i) => `chain/walk-${i + 1}`)], ni: { understand: [], requirements: [], design: [] } });
  assert.deepEqual(offered(walkedTo(4)), ['checksum', 'dark-level'], 'the walk at its fifth step: the glow and the checksum');
  assert.deepEqual(offered(walkedTo(8)), ['filter', 'pipe', 'checksum', 'dark-level'], 'the walk’s last step names filters and pipes');
  assert.ok(!offered(walkedTo(9)).includes('wait'), 'no Match before Design');
  assert.ok(offered({ ...walkedTo(9), ni: { understand: [], requirements: [], design: [{ kind: 'opened', what: 'match' }] } }).includes('wait'));
});

// ---------------------------------------------------------------- Round 3: what the independent play-through found

/** From heat built to the laser built: Sophia shown, Mara's call, the laser copies on processor one, built. */
const FINISH_LASER = [{ kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
  edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }),
  edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 0 }), edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }),
  { kind: 'replay' }, { kind: 'build' }, { kind: 'show-sophia' }];
const FINISHED = [...HEAT_COPIES, { kind: 'replay' }, { kind: 'build' }, ...FINISH_LASER];

test('Understand: the report shows the chain as last replayed, so a move is seen only after its replay; a pipe before the hand-over is no part of the search', async () => {
  const { understandState, understandLinesAfter, wholeCountReport } = await ex('understand');
  const moved = [{ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }];
  assert.equal(wholeCountReport(understandState(moved).replayed)[4], 12, 'before the replay, line five still says twelve');
  assert.equal(wholeCountReport(understandState([...moved, { kind: 'replay' }]).replayed)[4], 11);
  // A pipe pressed before Sophia has handed over is no part of the search yet.
  assert.deepEqual(ids(understandLinesAfter([{ kind: 'pipe', pipe: 3 }])), []);
});

test('Design: every accepted edit is answered with what changed, "Change it first" too, and a first touch is explained even when refused', async () => {
  const { designLinesAfter } = await ex('goals');
  const lines = events => designLinesAfter(events).flatMap(block => block.lines);
  const added = [edit({ op: 'add', filter: 'measureB', after: 'heat' })];
  // A copy touched for the first time is explained, then what changed is said.
  assert.deepEqual(lines(added).slice(0, 4).map(line => line.id), ['d-palette-1', 'd-palette-1b', 'd-palette-2', 'x-edit-added']);
  // Match tried where it cannot go: Match explained first, then the true reason.
  const tried = [...added, edit({ op: 'add', filter: 'match', after: 'measureB-1' })];
  assert.deepEqual(lines(tried).map(line => line.id), ['d-match', 'd-match-2', 'x-refused-fixed']);
  assert.match(lines(tried)[2].text, /first port/);
  // Explained once: the next Match edit says only what changed.
  const placed = [...tried, edit({ op: 'add', filter: 'match', after: 'detect' })];
  assert.deepEqual(lines(placed).map(line => line.id), ['x-edit-added']);
  assert.deepEqual(lines([...placed, edit({ op: 'connect', from: 'measureB-1', to: 'match-1' })]).map(line => line.id), ['x-edit-connected', 'd-report-change']);
  assert.deepEqual(lines([...HEAT_COPIES, { kind: 'replay' }, { kind: 'not-yet' }]).map(line => line.id), ['d-change-first']);
  // The first hint says how hints work.
  assert.equal(lines([{ kind: 'hint', strength: 'look' }])[0].id, 'h-intro');
  assert.notEqual(lines([{ kind: 'hint', strength: 'look' }, { kind: 'hint', strength: 'look' }])[0].id, 'h-intro');
});

test('Design: the store says it takes Count bursts’ place', async () => {
  const { designLinesAfter } = await ex('goals');
  const said = designLinesAfter([edit({ op: 'add', filter: 'store', after: 'detect' })]).flatMap(block => block.lines.map(line => line.id));
  assert.ok(said.includes('d-store') && said.includes('x-store-replaces'), said.join(', '));
});

test('Design: the student generalises a branch by hand; then, and only then, Kite offers to switch the rest', async () => {
  const { designLinesAfter, designState } = await ex('goals');
  const byHand = [edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'measure', after: 'unpackB-1' })];
  assert.equal(designState(byHand.slice(0, 1)).offers.general, false);
  const offered = designLinesAfter(byHand);
  assert.equal(offered.at(-1).act.kind, 'general-offer');
  assert.ok(offered.at(-1).lines.some(line => line.id === 'd-general-offer'));
  assert.ok(designState([...byHand, edit({ op: 'general' })]).design.nodes.some(node => node.filter === 'unpackA'));
  const declined = [...byHand, { kind: 'general-declined' }];
  assert.deepEqual(ids(designLinesAfter(declined)), ['d-change-first']);
  assert.equal(designState(declined).offers.general, false);
});

test('Design: after the store’s doubled counts the student may build or change the design first', async () => {
  const { designLinesAfter } = await ex('goals');
  const { fixedChain } = await ex('understand');
  const { boardDesign } = await ex('design');
  const start = fixedChain();
  const events = [edit({ op: 'add', filter: 'store', after: 'detect' }), edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'connect', from: 'measureB-1', to: 'store-1' }),
    { kind: 'replay' }, { kind: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'connect', from: 'measureC-1', to: 'store-1' }), { kind: 'replay' },
    { kind: 'store-offer', accept: true }, { kind: 'store-predicted', answer: 'same' }];
  const reply = designLinesAfter(events, { start });
  assert.ok(boardDesign);
  assert.deepEqual(reply.at(-1).act.labels, ['Build it', 'Change it first']);
});

test('Design: the order fault of Understand on the heat branch is named when it holds, and the record keeps it', async () => {
  const { designLinesAfter, designResult, hasHeatOrderRisk } = await ex('goals');
  const { draftRecord } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const faulty = [edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'add', filter: 'dropB', after: 'heat' }), edit({ op: 'add', filter: 'calibrateB', after: 'heat' }),
    edit({ op: 'add', filter: 'match', after: 'detect' }), edit({ op: 'connect', from: 'measureB-1', to: 'match-1' }), edit({ op: 'window', node: 'match-1', ms: 600 }), { kind: 'replay' }];
  assert.equal(hasHeatOrderRisk(designResult(faulty).state.design), true);
  assert.ok(designLinesAfter(faulty).flatMap(block => block.lines.map(line => line.id)).includes('x-heat-order-risk'));
  // Built with that heat branch, and the laser after it: the record keeps the risk.
  const finished = designResult([...faulty, { kind: 'build' }, ...FINISH_LASER]);
  assert.ok(finished.finished);
  assert.ok(draftRecord(finished, { start: fixedChain() }).lines.some(line => line.id === 'rec-risk-heat-order'));
});

test('The review: the student decides whether Kite’s patch stays, and the new camera’s replay shows what it costs; the record follows the decision', async () => {
  const { designResult } = await ex('goals');
  const { endingLinesAfter, draftRecord, newCameraReplay } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const result = designResult(FINISHED);
  assert.ok(result.finished);
  const start = { start: fixedChain() };
  const asked = [{ kind: 'patch' }, { kind: 'answer', question: 'patch', answer: 'p-a-right' }];
  // The patch's hidden dependency named, the student decides at once (round 9: the question about Unpack was cut).
  assert.equal(endingLinesAfter(asked, result, start).at(-1).act.kind, 'patch-decision');
  // Each question of the review is answered until its right answer: a wrong one gets its reply and the rest stay.
  const wrong = endingLinesAfter([{ kind: 'patch' }, { kind: 'answer', question: 'patch', answer: 'p-a-nothing' }], result, start);
  assert.deepEqual(ids(wrong), ['p-a-nothing', 'p-r-nothing']);
  assert.deepEqual(wrong.at(-1).act.answers, ['p-a-right', 'p-a-refuse']);
  // Mara's alarm: after the right answer she asks where it should read; a pipe pressed is answered by her alone.
  const called = [...asked, { kind: 'patch-decision', keep: true }, { kind: 'call' }];
  const power = endingLinesAfter([...called, { kind: 'answer', question: 'power', answer: 'e2-a-right' }], result, start);
  assert.deepEqual(ids(power), ['e2-a-right', 'e2-r-right']);
  assert.deepEqual([power.at(-1).act.question, power.at(-1).act.answers], ['alarm', ['pipe-battery', 'pipe-panels', 'pipe-after']]);
  const alarm = answer => ({ kind: 'answer', question: 'alarm', answer });
  assert.deepEqual(ids(endingLinesAfter([...called, { kind: 'answer', question: 'power', answer: 'e2-a-right' }, alarm('pipe-after')], result, start)), ['e2-p-after']);
  assert.deepEqual(ids(endingLinesAfter([...called, { kind: 'answer', question: 'power', answer: 'e2-a-right' }, alarm('pipe-after'), alarm('pipe-battery')], result, start)),
    ['e2-p-battery', 'rec-intro']);
  assert.ok(!ids(endingLinesAfter(asked, result, start)).includes('p-stays'));
  assert.deepEqual(ids(endingLinesAfter([...asked, { kind: 'patch-decision', keep: true }], result, start)), ['p-kept']);
  assert.deepEqual(ids(endingLinesAfter([...asked, { kind: 'patch-decision', keep: false }], result, start)), ['p-removed']);
  assert.ok(newCameraReplay(result.design, true).lines.every(line => line.exposure === 'unreadable'));
  assert.ok(newCameraReplay(result.design, false).lines.every(line => line.exposure === null));
  const ids2 = keep => draftRecord(result, { ...start, patchKept: keep }).lines.map(line => line.id);
  assert.ok(ids2(true).includes('rec-risk-patch') && !ids2(true).includes('rec-patch-out'));
  assert.ok(ids2(false).includes('rec-patch-out') && !ids2(false).includes('rec-risk-patch'));
});

test('The record asks again on blank input and accepts a concise, editable trade-off', async () => {
  const { endingLinesAfter, endingState } = await ex('ending');
  const { designResult } = await ex('goals');
  const { fixedChain } = await ex('understand');
  const result = designResult(FINISHED);
  assert.deepEqual(ids(endingLinesAfter([{ kind: 'record', sentence: '  ' }], result, { start: fixedChain() })), ['rec-short']);
  assert.equal(endingState([{ kind: 'record', sentence: '' }]).saved, null);
  const first = 'Skipping calibration frees Malik’s spare.';
  assert.equal(endingState([{ kind: 'record', sentence: first }]).saved, first);
  const second = 'We gave up the exposure time: the report breaks less quietly when the camera changes.';
  assert.equal(endingState([{ kind: 'record', sentence: first }, { kind: 'record', sentence: second }]).saved, second);
  assert.equal(endingState([{ kind: 'record', sentence: first }, { kind: 'finish' }, { kind: 'record', sentence: second }]).saved, first);
});

test('The review: Kite’s patch taken out costs his seven minutes on the clock and in the record', async () => {
  const { designResult } = await ex('goals');
  const { draftRecord, spentWith, REMOVE_PATCH_MINUTES } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const result = designResult(FINISHED);
  assert.equal(REMOVE_PATCH_MINUTES, 7);
  assert.equal(spentWith(result, false), result.spent + 7);
  assert.equal(spentWith(result, true), result.spent);
  const evidence = keep => draftRecord(result, { start: fixedChain(), patchKept: keep }).lines.find(line => line.id === 'rec-evidence').text;
  assert.match(evidence(false), new RegExp(`Kite’s minutes ${result.spent + 7} of 70`));
  assert.match(evidence(true), new RegExp(`Kite’s minutes ${result.spent} of 70`));
});

test('a refused edit is answered from the edit the student made: what they placed, took out or joined, and which box cannot read', async () => {
  const { designState, designLinesAfter } = await import('../../js/voidbound/exercises/new-instrument-board-goals.mjs');
  const { boardDesign } = await import('../../js/voidbound/exercises/new-instrument-board-design.mjs');
  const start = boardDesign({ optical: 'legacy', heat: 'copy' });
  const said = (edit, from = start) => designLinesAfter([{ kind: 'edit', edit }], { start: from }).flatMap(block => block.lines).map(line => line.id).filter(id => id.startsWith('x-refused'));
  const cases = [
    // Placed, and the box after it cannot read what it now sends (Unpack B before Drop damaged B).
    [{ op: 'add', filter: 'unpackB', into: { from: 'heat', to: 'heat1-dropB' } }, ['x-refused-next']],
    // Placed, and it cannot read its own input: a raw-format copy where one number per item flows.
    [{ op: 'add', filter: 'dropA', after: 'optical3-measureA' }, ['x-refused-sample']],
    [{ op: 'add', filter: 'drop', into: { from: 'camera', to: 'optical1-dropA' } }, ['x-refused-raw-1', 'x-refused-raw-2']],
    [{ op: 'add', filter: 'dropB', into: { from: 'camera', to: 'optical1-dropA' } }, ['x-refused-copy']],
    // Moved: Measure A first, and Drop damaged A after it cannot read its numbers.
    [{ op: 'move', node: 'optical3-measureA', into: { from: 'camera', to: 'optical1-dropA' } }, ['x-refused-next']],
    // Taken out where what was after it could not read what reaches it: it goes all the same, and that input with it.
    [{ op: 'remove', node: 'heat3-measureB' }, []],
    // A pipe joined to a port already fed.
    [{ op: 'connect', from: 'heat', to: 'matchHeat', port: 0 }, ['x-refused-port']],
  ];
  for (const [edit, expected] of cases) assert.deepEqual(said(edit), expected, JSON.stringify(edit));
  // A pipe joined where the kinds disagree: the heat camera's raw frames straight into Match's second port.
  const withMatch = boardDesign({ optical: 'legacy' });
  withMatch.nodes.find(node => node.id === 'count').in = ['m'];
  withMatch.nodes.splice(withMatch.nodes.findIndex(node => node.id === 'count'), 0, { id: 'm', filter: 'match', in: ['detect'], params: { window: 600 } });
  assert.deepEqual(said({ op: 'connect', from: 'heat', to: 'm', port: 1 }, withMatch), ['x-refused-connect']);
  assert.ok(designState([{ kind: 'edit', edit: cases[0][0] }], { start }).lastRefusal);
});

test('a branch that ends open is led to the join: the refusal, the replay and the first two hints name a filter with two input ports', async () => {
  const { designLinesAfter, designState } = await import('../../js/voidbound/exercises/new-instrument-board-goals.mjs');
  const said = events => designLinesAfter(events).flatMap(block => block.lines).map(line => line.id);
  const open = HEAT_COPIES.slice(0, 3);
  // A pipe from Measure B into Report, Detect dims or Count bursts: each has one input, taken (play-through 4, item 1).
  for (const to of ['report', 'detect', 'count']) {
    const refused = [...open, edit({ op: 'connect', from: 'measureB-1', to })];
    assert.deepEqual(said(refused).filter(id => id.startsWith('x-')), ['x-refused-port', 'x-two-ports'], to);
    assert.deepEqual(['look', 'measure'].map(strength => said([...refused, { kind: 'hint', strength }]).filter(id => id.startsWith('h-') && id !== 'h-intro')), [['h-port-1'], ['h-port-2']], to);
  }
  // Connect pressed on Measure B when no box can take its pipe (the stage refuses before a box is chosen): the same.
  const none = [...open, { kind: 'connect-none', from: 'measureB-1' }];
  assert.deepEqual(said(none).filter(id => id.startsWith('x-')), ['x-two-ports']);
  assert.deepEqual(['look', 'measure', 'change'].map(strength => said([...none, { kind: 'hint', strength }]).filter(id => id.startsWith('h-') && id !== 'h-intro')), [['h-port-1'], ['h-port-2'], ['h-port-3']]);
  // Replayed with the branch open: what the readings need, not "connect it to whatever needs them".
  const replayed = [...open, { kind: 'replay' }];
  assert.deepEqual(said(replayed).filter(id => id.startsWith('x-')), ['x-open-join', 'x-two-ports']);
  assert.deepEqual(['look', 'measure', 'change'].map(strength => said([...replayed, { kind: 'hint', strength }]).filter(id => id.startsWith('h-') && id !== 'h-intro')), [['h-port-1'], ['h-port-2'], ['h-port-3']]);
  const changed = designState([...replayed, { kind: 'hint', strength: 'change' }]).design;
  assert.ok(changed.nodes.some(node => node.filter === 'match' && node.in.includes('measureB-1')), 'the third hint is still Kite doing it');
  // The general filters' branch, and the laser's in goal three (there only the first line at the replay; the second is
  // the first hint, as for every goal-three reaction).
  const general = [{ kind: 'opened', what: 'heat' }, edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'measure', after: 'unpackB-1' }), { kind: 'replay' }];
  assert.deepEqual(said(general).filter(id => id.startsWith('x-open') || id === 'x-two-ports'), ['x-open-join', 'x-two-ports']);
  const laser = [...LASER_COPIES_ON_SPARE.slice(0, LASER_COPIES_ON_SPARE.findIndex(event => event.kind === 'ask') + 1), edit({ op: 'add', filter: 'measureC', after: 'laser' }), { kind: 'replay' }];
  assert.deepEqual(said(laser).filter(id => id.startsWith('x-')), ['x-open-join']);
  assert.deepEqual(said([...laser, { kind: 'hint', strength: 'look' }]).filter(id => id.startsWith('x-') || (id.startsWith('h-') && id !== 'h-intro')), ['x-two-ports']);
  // A Match with a free second port already on the stage: the open end is named, not the list.
  const withMatch = [...open, edit({ op: 'add', filter: 'match', after: 'detect' }), { kind: 'replay' }];
  assert.ok(!said(withMatch).includes('x-two-ports'));
});

test('the crew’s facts are pinned as the student hears them, each with who said it, and all of them after a skipped Requirements', async () => {
  const { factsHeard } = await import('../../js/voidbound/exercises/new-instrument-board-play.mjs');
  const ni = requirements => ({ ni: { understand: [], requirements, design: [], ending: [] } });
  // Requirements opens with nothing pinned: the student's questions fill the list (play-through 4, item 2).
  assert.deepEqual(factsHeard(ni([]), { phase: 'requirements' }), [], 'before the first interview');
  // Mara's opening names the probe's four bursts, which the first performance scenario needs (play-through 4, item 8).
  assert.deepEqual(factsHeard(ni([{ kind: 'talk', who: 'mara' }])).map(fact => fact.text),
    ['Tonight the chain runs on the probe and reads its optical and heat cameras.', 'The probe caught the count’s last four bursts on both cameras.']);
  const afterData = factsHeard(ni([{ kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-data' }])).slice(2);
  assert.deepEqual(afterData.map(fact => fact.who), ['Mara', 'Mara']);
  assert.match(afterData[0].text, /10 a second, each about 0\.3 s late/);
  // The seventy minutes and the newer camera, which Changing it needs, are pinned with the answers that said them.
  const rest = factsHeard(ni([{ kind: 'talk', who: 'mara' }, { kind: 'ask', id: 'm-q-time' }, { kind: 'ask', id: 'm-q-after' }])).map(fact => fact.text).join(' ');
  assert.match(rest, /70 of his minutes/);
  assert.match(rest, /newer optical camera/);
  const skipped = factsHeard({ ni: { understand: [], requirements: [], design: [{ kind: 'opened', what: 'heat' }], ending: [] } }, { phase: 'design' });
  assert.ok(skipped.length >= 7 && skipped.every(fact => fact.who && fact.text));
  assert.ok(!skipped.some(fact => /laser/.test(fact.text)), 'the laser is told in goal three');
});

test('play-through 5, item 17: a fact is pinned as the line that says it starts, not on the press', async () => {
  const { factsHeard } = await import('../../js/voidbound/exercises/new-instrument-board-play.mjs');
  const asked = { ni: { understand: [], requirements: [{ kind: 'talk', who: 'sophia' }, { kind: 'ask', id: 's-q-see' }], design: [], ending: [] } };
  const pinned = started => factsHeard(asked, { phase: 'requirements', started: new Set(started), since: 1 }).map(fact => fact.text);
  assert.deepEqual(pinned([]), [], 'pressed, nothing said yet');
  assert.deepEqual(pinned(['s-a-see-1']).length, 1, 'her first line: what she wants to see');
  assert.match(pinned(['s-a-see-1', 's-a-see-2']).join(' '), /side by side/);
  // A game opened again pins what was asked before, its lines said in an earlier visit.
  assert.equal(factsHeard(asked, { phase: 'requirements', started: new Set(), since: 2 }).length, 2);
});

test('Match’s wait is a decision: at its default no dim gets heat, 500 to 1500 ms hold both scenarios, 2000 ms makes a line late', async () => {
  const { designState } = await import('../../js/voidbound/exercises/new-instrument-board-goals.mjs');
  const { DEFAULT_WINDOW } = await import('../../js/voidbound/exercises/new-instrument-board-script.mjs');
  const heat = [edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'add', filter: 'calibrateB', after: 'heat' }),
    edit({ op: 'add', filter: 'match', after: 'detect' }), edit({ op: 'connect', from: 'measureB-1', to: 'match-1' })];
  const table = ms => designState([...heat, ...(ms === undefined ? [] : [edit({ op: 'window', node: 'match-1', ms })]), { kind: 'replay' }]).last.deck.table;
  assert.equal(DEFAULT_WINDOW, 0);
  assert.equal(table().share.holds, false, 'the default wait');
  assert.equal(table().share.measured, 0);
  for (const ms of [500, 600, 1000, 1500]) assert.ok(table(ms).share.holds && table(ms).onTime.holds, `${ms} ms`);
  assert.equal(table(2000).onTime.holds, false, 'a wait longer than the gap between bursts');
});

test('Design: once the student said "Not yet" to building, a later replay reads the table without asking again; Build it stays offered', async () => {
  const { designLinesAfter, designState } = await ex('goals');
  const asked = events => designLinesAfter(events).flatMap(block => block.lines).map(line => line.id).filter(id => id.startsWith('d-build-ask'));
  const once = [...HEAT_COPIES, { kind: 'replay' }];
  assert.ok(asked(once).length, 'the first replay that holds asks');
  const again = [...once, { kind: 'not-yet' }, edit({ op: 'window', node: 'match-1', ms: 800 }), { kind: 'replay' }];
  assert.deepEqual(asked(again), []);
  assert.equal(designLinesAfter(again).at(-1).act.kind, 'edit');
  const state = designState(again);
  assert.ok(state.buildOffered && state.buildDeclined, 'the panel offers Build it');
});

test('Design: a pipe deleted on the stage is answered like any edit: what no longer feeds what, or why it cannot go', async () => {
  const { designLinesAfter } = await ex('goals');
  const lines = events => designLinesAfter(events).flatMap(block => block.lines);
  const joined = HEAT_COPIES.slice(0, -1);
  const taken = lines([...joined, edit({ op: 'disconnect', from: 'measureB-1', to: 'match-1' })]);
  assert.deepEqual(taken.map(line => line.id), ['x-edit-disconnected']);
  assert.equal(taken[0].text, 'Measure B no longer feeds Match.');
  const none = lines([...joined, edit({ op: 'disconnect', from: 'heat', to: 'match-1' })]);
  assert.deepEqual(none.map(line => line.id), ['x-refused-fixed']);
});

test('the Stream page’s readout of one burst, from the recording: burst five through the chain as found, and burst one', async () => {
  const { burstReadout, AS_FOUND_PIPES } = await ex('understand');
  const { asFound } = await import('../../js/voidbound/exercises/new-instrument-board-design.mjs');
  const five = pipe => burstReadout(asFound(), AS_FOUND_PIPES[pipe - 1], 5);
  assert.deepEqual([five(1).frames, five(1).failing, five(1).black.length], [186, 1, 1], 'straight from the camera');
  assert.deepEqual([five(2).frames, five(2).failing, five(2).black.length], [186, 0, 1], 'after Calibrate');
  assert.deepEqual([five(3).frames, five(3).failing, five(3).black.length], [186, 0, 1], 'after Drop damaged: none thrown away');
  assert.equal(five(4).numbers.length, 186);
  assert.equal(Math.min(...five(4).numbers), 0, 'the black frame is one number: zero');
  const dims = five(5).dims;
  assert.equal(dims.length, 12);
  assert.equal(dims.filter(seconds => seconds < 0.1).length, 1, 'one dim lasts a single frame');
  assert.ok(dims.filter(seconds => seconds >= 0.3 && seconds <= 0.5).length === 11, 'eleven about four tenths');
  assert.equal(five(6).count, 12);
  const one = pipe => burstReadout(asFound(), AS_FOUND_PIPES[pipe - 1], 1);
  assert.equal(one(5).dims.length, 2);
  assert.equal(one(6).count, 2);
});

test('Design: from copies to general filters is reachable: a copy deleted goes, and what it fed loses that input', async () => {
  const { designState } = await ex('goals');
  // Measure B feeds Match; deleting it would join Calibrate B's raw frames to Match, which takes numbers.
  const removed = designState([...HEAT_COPIES, edit({ op: 'remove', node: 'measureB-1' })]);
  assert.equal(removed.lastRefusal, null, 'deleting Measure B goes through');
  assert.ok(!removed.design.nodes.some(node => node.id === 'measureB-1'));
  const match = removed.design.nodes.find(node => node.id === 'match-1');
  assert.ok(!match.in.includes('calibrateB-1'), 'Match does not take raw frames in Measure B’s place');
  // Then the heat branch is rebuilt general: Calibrate B out, Unpack B after the camera, the general filters after it.
  const general = designState([...HEAT_COPIES, edit({ op: 'remove', node: 'measureB-1' }), edit({ op: 'remove', node: 'calibrateB-1' }),
    edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'measure', after: 'unpackB-1' }), edit({ op: 'connect', from: 'measure-1', to: 'match-1' })]);
  assert.equal(general.lastRefusal, null);
  assert.ok(general.design.nodes.some(node => node.filter === 'unpackB') && general.design.nodes.some(node => node.filter === 'measure'));
});

test('Usability 13: every refusal code the stage sends has Kite’s own phrase for it, never “no such place” beside the stage’s sentence', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { STUDIO_REFUSALS, studioRefusalPhrase, REFUSAL_PHRASES } = await ex('edits');
  const dir = path.join(__dirname, '../../js/architecture-studio');
  const codes = new Set(fs.readdirSync(dir).filter(file => file.endsWith('.mjs'))
    .flatMap(file => [...fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/code: '([a-z-]+)'/g)].map(match => match[1])));
  codes.delete('guard'); // the game's own guard: its edit is refused by the phase logic, with its own words
  for (const code of codes) assert.ok(STUDIO_REFUSALS[code], `the stage's code ${code} has a phrase`);
  assert.equal(studioRefusalPhrase('no-port'), 'every input port of that box has a pipe already');
  assert.notEqual(studioRefusalPhrase('no-port'), REFUSAL_PHRASES.noPlace);
});

test('Play-through 3, 6: an empty part of a scenario says what belongs there and that it is still to pick, not a bare name in brackets', async () => {
  const { scenarioSentences, requirementsState } = await ex('requirements');
  const { changing, keeping } = scenarioSentences(requirementsState([]));
  assert.match(changing, /^When \(source and stimulus: still to pick\), tonight, once the heat camera is built,/);
  assert.match(changing, /\(response measure: still to pick\)\.$/);
  for (const sentence of keeping) assert.doesNotMatch(sentence, /\[/);
});

test('play-through 4, item 14: the Laser lamp reads the last replay in goal three, as Heat does, not "Off" until the build', async () => {
  const { signalsAtRest } = await import('../../js/voidbound/exercises/new-instrument-board-signals.mjs');
  // Understand ended with the chain mended: Drop damaged A moved before Calibrate A.
  const mended = [...OPENED, { kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }];
  const board = design => ({ ni: { understand: mended, requirements: [], design, ending: [] } });
  assert.equal(signalsAtRest(board(LASER_COPIES_ON_SPARE)).laser.words, 'Off', 'no replay with the laser in yet');
  assert.match(signalsAtRest(board([...LASER_COPIES_ON_SPARE, { kind: 'replay' }])).laser.words, /^\d+ %$/);
});

test('play-through 4, item 19: the Captain’s closing follows the run: both cameras at dawn, the patch taken out after the count, or the laser late', async () => {
  const { designResult } = await ex('goals');
  const { endingLinesAfter } = await ex('ending');
  const { fixedChain } = await ex('understand');
  const start = fixedChain();
  const laser = [...HEAT_COPIES, { kind: 'replay' }, { kind: 'opened', what: 'table' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' },
    ...['measureC', 'dropC'].map(filter => edit({ op: 'add', filter, after: 'laser' })), edit({ op: 'add', filter: 'calibrateC', after: 'dropC-1' }), edit({ op: 'add', filter: 'match', after: 'match-1' }),
    edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }), { kind: 'replay' }, { kind: 'build', how: 'build' }, { kind: 'show-sophia' }];
  const result = designResult(laser);
  const closing = keep => ids(endingLinesAfter([{ kind: 'patch' }, { kind: 'answer', question: 'patch', answer: 'p-a-right' }, { kind: 'patch-decision', keep }, { kind: 'call' },
    { kind: 'answer', question: 'power', answer: 'e2-a-right' }, { kind: 'answer', question: 'alarm', answer: 'pipe-battery' },
    { kind: 'record', sentence: 'We copied the filters, so the next camera costs Kite more minutes.' }], result, { start })).filter(id => id.startsWith('rec-captain'));
  const left = 70 - result.spent;
  assert.ok(left > 0 && left < 7, `this run leaves ${left} minutes, fewer than taking the patch out costs`);
  assert.deepEqual(closing(true), ['rec-captain']);
  assert.deepEqual(closing(false), ['rec-captain-patch-late'], 'the laser was in at dawn: only the patch waits');
});

test('“Where are we?” uses “chain” and “pipes” only once Kite’s walk has named both (wording review)', async () => {
  const { newInstrumentBoard } = await import('../../js/voidbound/exercises/new-instrument-board.mjs');
  // As board-kite.mjs reads it: the last variant of each slot whose `when` holds.
  const read = state => newInstrumentBoard.kite.problem.map(slot => [...slot.variants].reverse().find(item => !item.when || item.when(state)).text).join(' ');
  const walkStops = n => Array.from({ length: n }, (_, i) => `chain/walk-${i + 1}`);
  for (const done of [[], ['chain/opening'], ['chain/opening', ...walkStops(7)]]) {
    assert.doesNotMatch(read({ done }), /\bpipes?\b|\bchain\b/i, `before the last walk stop (${done.at(-1) ?? 'opening'})`);
  }
  assert.match(read({ done: ['chain/opening', ...walkStops(8)] }), /read the chain as it is, by looking into its pipes/);
});

test('the walk’s burst-one samples under the pipes stand only during the walk, not beside the deck’s burst five in the search (play-through 4, item 13)', async () => {
  const { walkSamples } = await ex('understand');
  const walk = n => Array.from({ length: n }, (_, i) => `chain/walk-${i + 1}`);
  assert.deepEqual(Object.keys(walkSamples(['chain/opening'])), [], 'before the first sample step');
  assert.deepEqual(Object.values(walkSamples(['chain/opening', ...walk(6)])).map(sample => sample.text).slice(-1), ['dim · dim'], 'the walk at Detect dims shows the dims of burst one');
  assert.equal(Object.keys(walkSamples(['chain/opening', ...walk(8)])).length, 4, 'all four samples at the walk’s last stop');
  assert.deepEqual(walkSamples(['chain/opening', ...walk(9)]), {}, 'none once the search has begun');
});

test('play-through 5, items 6 and 7: “Where are we?” follows the phase on screen, and never calls a passed-over count fixed', async () => {
  const { newInstrumentBoard } = await import('../../js/voidbound/exercises/new-instrument-board.mjs');
  const read = state => newInstrumentBoard.kite.problem.map(slot => [...slot.variants].reverse().find(item => !item.when || item.when(state)).text).join(' ');
  const at = phase => ({ done: [], place: { phase, stops: { [phase]: null } }, ni: {} });
  // Design's first step, before any act in it: Design, not Requirements.
  assert.match(read(at('design')), /Now you design/);
  // Requirements reached by the phase key with Understand unfinished: the count is still wrong.
  const skipped = read(at('requirements'));
  assert.match(skipped, /Now we ask what the crew needs/);
  assert.doesNotMatch(skipped, /count is right/);
  // The phase key asks before it passes over an unfinished phase.
  assert.equal(newInstrumentBoard.askBeforeSkip, true);
});

test('play-through 5, item 26: a first filter taken from the general ones is not answered with “I’d copy”', async () => {
  const { designLinesAfter } = await ex('goals');
  const general = designLinesAfter([{ kind: 'opened', what: 'heat' }, { kind: 'edit', edit: { op: 'add', filter: 'unpackB', after: 'heat' } }]);
  assert.ok(ids(general).includes('d-palette-1'));
  assert.ok(!ids(general).includes('d-palette-2'));
  const copy = designLinesAfter([{ kind: 'opened', what: 'heat' }, { kind: 'edit', edit: { op: 'add', filter: 'measureB', after: 'heat' } }]);
  assert.ok(ids(copy).includes('d-palette-2'));
});

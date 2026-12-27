/**
 * Keep Watching the Star's entry: its content with the architecture, the stream measurement, the stream instrument,
 * Guard's words, the ship log and the two views the shared steps do not build (the type-and-compare card and the
 * plan that marks each connection). What each member supplies is the contract in
 * docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as built").
 */
import { keepWatching, keepWatchingScenario } from './keep-watching.mjs';
import {
  STALL, claimedStyle, feeds, kitePatch, normalize, options, recognise, startingDesign, withStyleClaim,
} from './keep-watching-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure, queueFullAtMs } from '../measure-stream.mjs';
import { streamReadout } from '../stream-readout.mjs';
import { mountStreamInstrument } from '../stream-instrument.mjs';
import { cardView, planView } from './keep-watching-views.mjs';
import { withReview } from '../decision-record.mjs';

const ms = value => value.toLocaleString('en-US') + ' ms';
const PASSING = ['publish-subscribe', 'dispatcher-queues'];
// The sheet once printed these default capacities even for connections edited in Studio.
const legacyLabels = {
  'publish-subscribe': 'Publish–subscribe, each consumer with its own queue of 64',
  'dispatcher-queues': 'The dispatcher with a queue of 64 for each consumer',
};

/** Each consumer's connection as the plan marks it: whether the sender waits, what it holds, what a full one does. */
function marksOf(design) {
  return Object.fromEntries(Object.entries(feeds(design)).map(([consumer, feed]) => {
    if (feed.kind === 'call') return [consumer, { waits: 'yes', holds: 0, whenFull: 'wait' }];
    if (feed.kind === 'publish-subscribe') return [consumer, { waits: 'no', holds: feed.consumerQueue, whenFull: 'drop-newest' }];
    if (feed.kind === 'message-queue') return [consumer, { waits: 'no', holds: feed.capacity, whenFull: feed.whenFull === 'block' ? 'wait' : feed.whenFull }];
    return [consumer, null];
  }));
}

/** Read both capacities and overflow policies from the same connections the instrument measures. */
function describeOption(option, model) {
  if (!PASSING.includes(option.id)) return option;
  const { archive, guidance } = marksOf(model);
  const kind = option.id === 'publish-subscribe' ? 'Publish–subscribe' : 'Dispatcher';
  const policy = mark => ({
    wait: 'the sender waits', 'drop-newest': 'the new reading is dropped', 'drop-oldest': 'the oldest reading is dropped',
  })[mark.whenFull];
  const label = `${kind} with ${archive.holds} archive places and ${guidance.holds} guidance places`;
  const full = archive.whenFull === guidance.whenFull
    ? `When either queue fills, ${policy(archive)}.`
    : `When the archive queue fills, ${policy(archive)}. When the guidance queue fills, ${policy(guidance)}.`;
  return { label, legacyLabel: legacyLabels[option.id], decision: `Use ${label} in separate queues. ${full}` };
}

/** What the design says each coach control is: the claimed style, and whether the Studio's style check passes it. */
function controlValues(design) {
  const style = claimedStyle(design);
  return { style: style?.profile ?? null, styleCheck: !style ? 'none' : style.problems ? 'fails' : 'passes' };
}

/** Every design that can reach Guard: a named option that meets both cards, with and without the style it claims. */
function guardedDesigns() {
  return options.filter(option => PASSING.includes(option.id)).flatMap(option => {
    const built = option.build(startingDesign());
    const claimed = withStyleClaim(built, option.id === 'publish-subscribe' ? 'publish-subscribe' : 'asynchronous-messaging');
    return [built, claimed].map(design => ({ design, controls: controlValues(design) }));
  });
}

/** The words every Guard text is built from, for the student's design and Kite's patch of it. */
function guardWords(design) {
  const { design: patched, consumers } = kitePatch(design);
  const full = queueFullAtMs(patched);
  return {
    consumers,
    fullAfter: String(Math.round((full - STALL.atMs) / 100) / 10),
    worstAge: ms(measure(patched, { stimulusId: 'stall' }).worstAgeMs),
    freshAge: ms(measure(design, { stimulusId: 'stall' }).worstAgeMs),
  };
}

/** The ship log's entry: the reviewed design, each Guard check run in order, and the instrument's sentences. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  const { model } = products.design;
  if (!model) {
    const option = keepWatching.options.find(item => item.id === keepWatching.calledIn[0].referenceOptionId);
    const reference = options.find(item => item.id === option.id).build(startingDesign());
    const record = { ...products.decide.record, decision: 'Reference design · ' + describeOption(option, reference).label,
      alternatives: [], revisitIf: [], mechanism: 'The original connections are missing from this save.' };
    return { design: withReview(reference, { exercise: keepWatching, record, quotes, notes }), verification: [], trace: [] };
  }
  // Earlier records drafted the default sizes even when a student edited them in Studio.
  const option = keepWatching.options.find(item => item.id === recognise(model).optionId);
  const record = { alternatives: [], revisitIf: [], ...products.decide.record, decision: describeOption(option, model).decision };
  const labels = new Map(keepWatching.guard.checks(guardWords(model)).map(check => [check.id, check.label]));
  const verification = products.guard.checks.map(({ checkId, passed }) => labels.get(checkId) + ': ' +
    (passed ? 'passed' : 'failed') + (checkId === 'stall' && passed ? ' after Kite’s repair' : ' on Kite’s patch'));
  const trace = keepWatching.stimuli.filter(stimulus => !stimulus.further)
    .map(({ id }) => streamReadout(measure(model, { stimulusId: id }), model).sentence);
  return {
    design: withReview(model, { exercise: keepWatching, record, quotes, notes, measurements: trace }),
    verification,
    trace,
  };
}

export const entry = Object.freeze({
  content: keepWatching,
  describeOption,
  scenario: keepWatchingScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, guardedDesigns, marksOf, controlValues,
    kitePatch: design => kitePatch(design),
    // The coach's style control: the claim is applied to the design, which then holds it.
    applyControl: (design, controlId, value) => (controlId === 'style' ? withStyleClaim(design, value) : design),
    // The simple control: how readings reach the consumers, each choice the named design the Studio would build.
    simpleValues: design => ({ delivery: recognise(design).optionId }),
    applySimple: (design, controlId, value) => (controlId === 'delivery'
      ? options.find(option => option.id === value)?.build(design) ?? design : design),
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Stream instrument', readout: streamReadout, mount: mountStreamInstrument }),
  guardWords,
  logEntry,
  views: Object.freeze({ card: cardView, plan: planView }),
  loadLedger: () => import('./keep-watching-ledger.mjs').then(module => module.ledger),
});

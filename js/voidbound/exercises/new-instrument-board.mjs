/**
 * A New Instrument Before Dawn on one board (board-model.mjs has the shape): its three phases, each one beat whose
 * single stop is played by the phase's own act (new-instrument-board-play.mjs), which shows the script's lines as the
 * phase logic chooses them. Kite's "Where are we?" and his follow-ups are here: each term the exercise uses has a
 * follow-up, so a student who jumps ahead can look up any word they meet before its phase introduces it.
 *
 * Pure data, light: no replay, no Studio. The stage is Architecture Studio drawing the pipeline (new-instrument-board-studio-stage.mjs).
 */
import { CONCEPTS, LINES, WALK } from './new-instrument-board-script.mjs';
import { understandState } from './new-instrument-board-understand.mjs';
import { requirementsState } from './new-instrument-board-requirements.mjs';
import { shownPosition } from '../board-navigation.mjs';

/** A stop's words from recorded lines: shown joined, spoken line by line. */
const lines = ids => ({ say: ids.map(id => LINES[id].text).join(' '), spoken: ids.map(id => LINES[id].text) });

const conceptAnswer = id => CONCEPTS[id].lines.map(line => LINES[line].text);
const followUp = (question, answer, keys, picture, when) => ({ question, answer, keys, ...(picture && { picture }), ...(when && { when }) });

/**
 * When each follow-up is offered: once the term it asks about has been said (the script's ledger order), so the list
 * holds no word the student has not met (play-through 4, item 5). A later phase reached counts as met: a student who
 * skipped a phase may look up any word it would have taught.
 */
const done = state => state.done ?? [];
const pastUnderstand = state => done(state).includes('chain/twelve') || (state.ni?.requirements ?? []).length > 0 || (state.ni?.design ?? []).length > 0;
// A walk step is reached when every stop before it is done ("I know this" marks the skipped ones done).
const walked = id => state => {
  const at = WALK.findIndex(step => step.id === id);
  return pastUnderstand(state) || done(state).includes(`chain/${at > 0 ? WALK[at - 1].id : 'opening'}`);
};
const understood = test => state => pastUnderstand(state) || test(understandState(state.ni?.understand ?? []));
const pastRequirements = state => (state.ni?.design ?? []).length > 0;
const asked = (...ids) => state => pastRequirements(state) || ids.some(id => requirementsState(state.ni?.requirements ?? []).asked.has(id));
const designed = test => state => (state.ni?.design ?? []).some(test);
const addsMatch = event => (event.kind === 'opened' && event.what === 'match') || [event.edit, ...(event.edits ?? [])].some(edit => edit?.filter === 'match');
const MET = Object.freeze({
  filter: walked('walk-9'), pipe: walked('walk-9'), checksum: walked('walk-5'), glow: walked('walk-4'),
  stream: understood(u => u.looked.size > 0), port: understood(u => u.movedOnce),
  format: asked('m-q-format'), processor: state => asked('m-q-where')(state) || requirementsState(state.ni?.requirements ?? []).malik,
  scenario: state => pastRequirements(state) || requirementsState(state.ni?.requirements ?? []).read,
  sources: designed(event => event.kind === 'opened' && event.what === 'heat'),
  clock: designed(event => event.kind === 'edit'), common: designed(event => event.kind === 'edit'), wait: designed(addsMatch),
});

/**
 * Kite's concept pictures for the follow-ups (_data/stargazer_concepts.yml, the five of exercise 2). A picture that
 * shows what the student is about to find out opens only once they have (`when`, on the board's state): the order of
 * the filters once Understand is done, Match once the design has begun, the cost of copies once heat is built, and the
 * processors once the laser is.
 */
const designEvents = state => state.ni?.design ?? [];
const builds = state => designEvents(state).filter(event => event.kind === 'build').length;
const PICTURES = Object.freeze({
  // The whole chain by name, in its fixed order: only once the walk has named every box and the order is mended.
  'filter-pipe': { id: 'filter-pipe', name: 'Pipes and filters', when: state => (state.done ?? []).includes('chain/twelve') },
  'filter-order': { id: 'filter-order', name: 'Order of filters', when: state => (state.done ?? []).includes('chain/twelve') },
  'match-wait': { id: 'match-wait', name: 'Two streams meet', when: state => designEvents(state).length > 0 },
  'copies-general': { id: 'copies-general', name: 'Copies or general filters', when: state => builds(state) >= 1 },
  'runs-on': { id: 'runs-on', name: 'Where a filter runs', when: state => builds(state) >= 2 },
});

/**
 * The follow-ups: the five concepts of the script's Ask, in Kite's two lines each, and the other terms a student who
 * skipped a phase may meet first in a later one. The second group is new text, written for the script's review.
 */
const followUps = {
  filter: followUp('What is a filter?', conceptAnswer('filter'), ['filter'], PICTURES['filter-pipe'], MET.filter),
  pipe: followUp('What is a pipe?', conceptAnswer('pipe'), ['pipe'], PICTURES['filter-pipe'], MET.pipe),
  stream: followUp('What is a stream?', conceptAnswer('stream'), ['stream'], PICTURES['filter-pipe'], MET.stream),
  port: followUp('What is a port?', conceptAnswer('port'), ['port', 'kind'], PICTURES['filter-order'], MET.port),
  wait: followUp('Why does Match wait?', conceptAnswer('wait'), ['wait', 'window', 'match'], PICTURES['match-wait'], MET.wait),
  'source-sink': followUp('What are the source and the sink?', ['The source is where data starts: a camera. The sink is where it ends: Report, the lines Sophia reads.'], ['source', 'sink'], undefined, MET.sources),
  checksum: followUp('What is a checksum?', ['A number the camera writes from a frame’s pixels. A frame damaged on the way no longer matches it, so a filter can tell it is damaged.'], ['checksum', 'damaged'], undefined, MET.checksum),
  'dark-level': followUp('What is the camera’s own glow?', ['The faint glow of the camera’s sensor itself, with no light on it. It creeps up during a count, so Calibrate subtracts it.'], ['glow', 'dark level', 'calibrate'], undefined, MET.glow),
  format: followUp('What is a raw format?', ['How a camera writes its frames: the optical camera format A, the heat camera B, the laser C. A filter that reads a raw format reads one camera only.'], ['format', 'raw'], undefined, MET.format),
  'common-reading': followUp('What is the common reading?', ['Time, picture and a damage mark, the same for every camera. Unpack turns a raw format into it, so the general filters serve every branch.'], ['common', 'unpack', 'general'], PICTURES['copies-general'], MET.common),
  processor: followUp('What are the probe’s processors?', ['The probe has two. The chain runs on the first; the second is its spare, which Malik steers with if the first fails.'], ['processor', 'spare', 'runs on'], PICTURES['runs-on'], MET.processor),
  scenario: followUp('What are the three scenarios?', ['Changing it is modifiability: once heat is built, the next instrument within what is left of Kite’s seventy minutes. Keeping up is performance, in two: nine in ten dims with heat, and every line before the next burst ends.'], ['scenario', 'modifiability', 'performance'], undefined, MET.scenario),
  clock: followUp('What does Kite’s clock count?', ['Kite’s minutes to build a design from what is built: ten to write a filter, five to change one, one to rewire. Replays are free.'], ['clock', 'minutes'], undefined, MET.clock),
};

const ALL_FOLLOW_UPS = Object.keys(followUps);
/** What each phase offers: the terms met by then (the play-through: a list of later words, cut off at the fold). */
const UNDERSTAND_FOLLOW_UPS = ['filter', 'pipe', 'stream', 'port', 'source-sink', 'checksum', 'dark-level'];
const REQUIREMENTS_FOLLOW_UPS = [...UNDERSTAND_FOLLOW_UPS, 'format', 'processor', 'scenario', 'clock'];

/** "Where are we?": the problem in a few plain lines, with what is known so far. */
// "Where are we?" follows the phase (play-through 4, item 11): the last variant whose `when` holds is read.
// A phase is begun once the student has acted in it, or has it on screen (play-through 5, item 7: Design's first step
// still read as Requirements).
const phaseShown = state => shownPosition(newInstrumentBoard, state).phase;
const designBegun = state => (state.ni?.design ?? []).length > 0 || phaseShown(state) === 'design';
const requirementsBegun = state => (state.done ?? []).includes('chain/twelve') || (state.ni?.requirements ?? []).length > 0 || phaseShown(state) === 'requirements' || designBegun(state);
// Kite's walk names the pipes at its last stop (w-9a), shown once the stop before it is done.
const walkNamedPipes = state => (state.done ?? []).includes('chain/walk-8');
const orderFixed = state => (state.ni?.understand ?? []).some(event => event.kind === 'answer' && event.question === 'order' && event.answer === 'a-order-checksum');
const problem = [
  { id: 'tonight', variants: [{ text: 'Your job tonight is to get both cameras, optical and heat, into Sophia’s report before dawn.' }] },
  { id: 'first', variants: [
    { text: 'First we look at the software as it is. Sophia has found a mistake in what it wrote.' },
    { text: 'Now we ask what the crew needs. Their answers decide what the chain is judged by.', when: requirementsBegun },
    { text: 'Now you design. Each change is replayed and judged by your scenarios and my minutes.', when: designBegun },
  ] },
  { id: 'known', variants: [
    // Before Kite's walk has named the chain and its pipes (the report scene and the walk itself), the plain words.
    { text: 'I’ll show you how it works, step by step.' },
    { text: 'First we read the chain as it is, by looking into its pipes.', when: walkNamedPipes },
    { text: 'You know now that Drop damaged has to come before Calibrate, and the count gives the primes again. Next comes what the crew needs.', when: orderFixed },
    { text: 'So far, the count is right again. Next come the crew’s facts and the scenarios they judge by.', when: state => requirementsBegun(state) && !designBegun(state) },
    // Understand passed over by the phase key: the count is not spoken of as fixed (play-through 5, item 6).
    { text: 'You went ahead before the count was fixed. Next come the crew’s facts and the scenarios they judge by.', when: state => requirementsBegun(state) && !designBegun(state) && !orderFixed(state) },
    { text: 'You have the crew’s facts and your scenarios, on the Facts and Scenarios pages of the panel below.', when: designBegun },
  ] },
];

export const newInstrumentBoard = Object.freeze({
  // A phase key that would pass over an unfinished phase asks first (board-view.mjs).
  askBeforeSkip: true,
  phases: [
    { id: 'understand', label: 'Understand', now: 'find where the burst of twelve came from' },
    { id: 'requirements', label: 'Requirements', now: 'find out from the crew what the chain is judged by' },
    // The laser is Mara's news in goal three: the bridge does not name it before (play-through 4, item 4).
    { id: 'design', label: 'Design', now: 'bring the heat camera into the chain before dawn', holding: 'A New Instrument Before Dawn is done. Both cameras are in the chain.' },
  ],
  // Nothing is run by the Studio: the stage is the board's own drawing, and the replay is the game's (judge).
  stimuli: {},
  studio: { mission: { given: [], show: { views: ['pipeline'] }, steps: {} } },
  kite: { setting: 'full', concepts: {}, followUps, problem },
  beats: [
    { id: 'chain', phase: 'understand', view: 'pipeline', followUps: UNDERSTAND_FOLLOW_UPS,
      why: 'A wrong count has a cause somewhere in the chain, so we find it before we add anything to it.',
      // Sophia's opening (her report on the stage, her task under her words), then the search.
      stops: [
        { id: 'opening', say: 'Sophia shows the star’s last whole count. Read down the list with her.', act: { kind: 'ni-opening' } },
        // Kite's walk, as exercise 1's tour: Next, "I know this" (to the next `part`), Back, Hear again.
        // Each stop says its recorded lines one after the other (board-model.mjs spokenOf `spoken`).
        ...WALK.map(step => ({ id: step.id, ...lines(step.lines), ...(step.part && { part: true }) })),
        // Once the search has begun, Back no longer goes into the walk: its words describe the chain before the student
        // looked into it (play-through 3, item 14; usability review, 17). Undo on the stage takes back a move.
        { id: 'twelve', ...lines(['u-task-1', 'u-task-2']), act: { kind: 'ni-understand' }, holdsBack: state => understandState(state.ni?.understand ?? []).looked.size > 0 },
      ] },
    { id: 'judged', phase: 'requirements', view: 'pipeline', followUps: REQUIREMENTS_FOLLOW_UPS,
      why: 'A design is judged by what the crew needs from it, so we ask them before anyone changes the chain.',
      stops: [{ id: 'talks', say: 'The chain has to take the survey probe’s heat camera before dawn.', act: { kind: 'ni-requirements' } }] },
    { id: 'build', phase: 'design', view: 'pipeline', followUps: ALL_FOLLOW_UPS,
      why: 'Every change is replayed on two recordings and judged by your scenarios, and by my minutes until dawn.',
      // The laser is Mara's news in goal three: the stop's words (also the page's hidden text) do not name it (play-through 5, item 34).
      stops: [{ id: 'goals', say: 'Bring the heat camera into the chain; your scenarios judge the design.', act: { kind: 'ni-design' } }] },
  ],
});

/**
 * A New Instrument Before Dawn's entry: its content with the architecture, the change count, the change instrument,
 * Guard's words, the ship log and its own card and plan views, as the shared modules reach them through
 * exercise-registry.mjs. What each member supplies is the contract in
 * docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md ("Contract as built").
 */
import { newInstrument, newInstrumentScenario } from './new-instrument.mjs';
import {
  heatJoined, kitePatch, normalize, options, recognise, startingDesign, styleOf, withStyle,
} from './new-instrument-design.mjs';
import { measure, measureAll, meetsCard, meetsMeasure, replayLines } from '../measure-change.mjs';
import { changeReadout } from '../change-readout.mjs';
import { mountChangeInstrument } from '../change-instrument.mjs';
import { withReview } from '../decision-record.mjs';
import { renderCard, renderPlan } from './new-instrument-views.mjs';
import { acts as boardActs, onPhase as boardOnPhase, stage as boardStage, designStart, niOf } from './new-instrument-board-play.mjs';
import { designResult } from './new-instrument-board-goals.mjs';
import { cameraPrediction, draftRecord, endingState, newCameraReplay, spentWith, withPatch } from './new-instrument-board-ending.mjs';
import { minutesForNewCamera } from './new-instrument-board-design.mjs';
import { studioDesign } from './new-instrument-board-studio.mjs';
import { tonight } from './new-instrument-board-recordings.mjs';
import { NEW_INSTRUMENT_SIGNALS, finished as boardFinished, revealedSignals, signalsAtRest } from './new-instrument-board-signals.mjs';
import { fixedChain, understandState } from './new-instrument-board-understand.mjs';
import { requirementsState } from './new-instrument-board-requirements.mjs';
import { SCENARIOS, SCENARIO_MEASURES, TASKS, lineOf } from './new-instrument-board-script.mjs';
import { shownPosition } from '../board-navigation.mjs';
import { newInstrumentBoard } from './new-instrument-board.mjs';

/**
 * The board (board-model.mjs, `entry.board`): no run of the Studio's (the replay is the game's own, judge), the
 * pipeline drawn by the board itself, the phases' acts, the ship's signals. A student in Design who skipped
 * Requirements reads the crew's values as a note.
 */
const board = Object.freeze({
  design: () => fixedChain(), prepare: design => design, read: () => ({}),
  consequence: cameraConsequence,
  strip: false, deck: 'paged', stage: boardStage, acts: boardActs, onPhase: boardOnPhase,
  signals: Object.freeze({ list: NEW_INSTRUMENT_SIGNALS, revealed: revealedSignals, atRest: signalsAtRest, at: () => ({}), airflow: () => 1, finished: boardFinished }),
  phaseNote: state => {
    const phase = shownPosition(newInstrumentBoard, state).phase;
    // From Sophia's hand-over to the fix the task stays in view, over Kite's words (the walk's "I know this" included).
    const understood = understandState(niOf(state).understand);
    if (phase === 'understand' && understood.handedOver && !understood.fixShown) return TASKS.findCause;
    return phase === 'design' && !requirementsState(niOf(state).requirements).read ? lineOf('note-skipped').text : null;
  },
});

/** Every design that can reach Guard: a named option that meets the card, with the style its control reads. */
function guardedDesigns() {
  return options.map(option => option.build(startingDesign()))
    .filter(design => meetsCard(measureAll(design)))
    .map(design => ({ design, controls: { style: styleOf(design) } }));
}

const styleValue = design => ({ style: heatJoined(design) ? styleOf(design) : null });
const applyStyle = (design, controlId, value) => (controlId === 'style' ? withStyle(design, value) : design);

/** The words every Guard text is built from: the student's style, the matcher Kite patches and what it skips. */
function guardWords(design) {
  const { design: patched, ...named } = kitePatch(design);
  return { ...named, style: styleOf(design), replayLines: replayLines(design), patchedReplayLines: replayLines(patched) };
}

/** Each Guard check run in order, with what it ran against, for the ship log. */
function verification(products) {
  const labels = new Map(newInstrument.guard.checks().map(check => [check.id, check.label]));
  return (products.guard?.checks ?? []).map(({ checkId, passed }) => {
    const repaired = checkId === 'rules' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

/** Read the same saved chain and patch decision for the log and the later camera change. */
function boardOutcome(products) {
  if (!products?.board?.ni?.design?.length) return null;
  const ni = niOf(products.board);
  const start = designStart(products.board);
  const result = designResult(ni.design, { start });
  const ending = endingState(ni.ending);
  if (!result.finished || ending.patchKept === null) return null;
  const design = ending.patchKept ? withPatch(result.design) : result.design;
  return { start, result, ending, design };
}

/** The later exercise can offer a labelled example when an old voyage has no board decision to recover. */
export function cameraConsequence(products) {
  const outcome = boardOutcome(products);
  if (!outcome) return null;
  const { result, ending, design } = outcome;
  const { decision, prediction } = cameraPrediction(result.design, ending.patchKept);
  const measurement = newCameraReplay(result.design, ending.patchKept);
  const { written, changed } = minutesForNewCamera(design);
  const work = (written.length === 1 ? 'one new Unpack' : 'three new optical filters') + (changed.length ? ' and a change to Report' : '');
  const value = `${work}, ${measurement.cameraMinutes} minutes estimated`;
  const exposure = ending.patchKept ? 'Until Report changes, its exposure time reads “unreadable”.' : 'Report still leaves out the exposure time.';
  return {
    sentence: `Kite estimates ${measurement.cameraMinutes} minutes for ${work}. ${exposure}`,
    entry: { exercise: newInstrument.title, optionId: result.style, decision, quality: 'Modifiability', scenario: 'Replacing the optical camera', value, evidence: 'comes due' },
    readout: null, instrument: null, measurement, design, prediction,
  };
}

/** The Studio review uses the board's scenario and replay evidence, including the cost of taking out the patch. */
function boardLogEntry({ start, result, ending, design }, { quotes, notes }) {
  const { lines } = draftRecord(result, { start, patchKept: ending.patchKept });
  const texts = select => lines.filter(select).map(item => item.text);
  const trace = texts(({ id }) => ['rec-evidence', 'rec-evidence-late', 'rec-costs'].includes(id));
  const scenarios = texts(({ id }) => id.startsWith('rec-sc-'));
  const decisions = texts(({ text, id }) => text.startsWith('Decision') || ['rec-patch-out', 'rec-risk-patch'].includes(id));
  const record = { decision: decisions.join(' '), mechanism: scenarios.join(' '), cost: ending.saved ?? '',
    alternatives: texts(({ text }) => !decisions.includes(text)), revisitIf: [], fields: {} };
  const given = Object.entries(SCENARIOS.changing.parts).map(([id, part]) => ({ id, text: part.given ?? part.cards.find(card => card.ok).text }));
  given.push({ id: 'source', text: 'Mara' }, { id: 'quality', text: SCENARIOS.changing.quality });
  const exercise = { ...newInstrument, card: { given, statement: scenarios.join('\n\n') } };
  const model = studioDesign(design, { sources: result.state.sources, measuredOn: tonight(), palette: [] });
  const { decision } = cameraPrediction(result.design, ending.patchKept);
  return {
    design: withReview(model, { exercise, record, quotes, notes, measurements: trace }), verification: lines.map(item => item.text), trace,
    sheetEntries: [{
      exercise: newInstrument.title, optionId: result.style, decision, quality: 'Modifiability',
      scenario: 'Adding heat and laser, including the decision on Report', evidence: 'counted',
      value: `${spentWith(result, ending.patchKept)} of ${SCENARIO_MEASURES.minutesToDawn} minutes`,
    }],
  };
}

/** Earlier saves may hold the student's words but lack the chain, the patch decision or both. */
function referenceLog(products, { quotes, notes }) {
  const model = options.find(option => option.id === newInstrument.calledIn[0].referenceOptionId).build(startingDesign());
  const notice = 'Reference design. The saved chain or patch decision is missing. This example uses a pipeline with heat.';
  model.title = 'Reference design · ' + model.title;
  const answer = endingState(niOf(products.board).ending).saved;
  const written = products.decide?.record ?? products.decide?.draft;
  const cost = [answer, written?.decision, written?.cost, ...Object.values(written?.fields ?? {})].filter(Boolean).join('\n');
  const record = { decision: notice, mechanism: newInstrument.record.mechanism, alternatives: [], revisitIf: [], cost };
  const trace = [notice];
  return {
    design: withReview(model, { exercise: newInstrument, record, quotes, notes, measurements: trace }),
    verification: [notice, ...[cost].filter(Boolean)], trace,
  };
}

/** The ship log's entry for a finished exercise: the design with its review, Kite's checks and the counts. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  const outcome = boardOutcome(products);
  if (outcome) return boardLogEntry(outcome, { quotes, notes });
  const model = products.design?.model;
  if (!model?.instances?.length) return referenceLog(products, { quotes, notes });
  const record = products.decide?.record ?? { decision: 'The saved design has no decision record.', alternatives: [], revisitIf: [], cost: products.decide?.draft?.cost };
  const trace = newInstrument.stimuli.map(({ id }) => changeReadout(measure(model, { stimulusId: id })).sentence);
  return {
    design: withReview(model, { exercise: newInstrument, record, quotes, notes, measurements: trace }),
    verification: verification(products),
    trace,
  };
}

export const entry = Object.freeze({
  content: newInstrument,
  scenario: newInstrumentScenario,
  design: Object.freeze({
    startingDesign, options, recognise, normalize, kitePatch, guardedDesigns,
    // The coach's style control: the design's module list says which style it follows.
    controlValues: styleValue,
    applyControl: applyStyle,
    // Simple controls: the same style choice, as one radio group.
    simpleValues: styleValue,
    applySimple: applyStyle,
  }),
  measuring: Object.freeze({ measure, measureAll, meetsCard, meetsMeasure }),
  instrument: Object.freeze({ label: 'Change count', readout: changeReadout, mount: mountChangeInstrument }),
  guardWords,
  logEntry,
  // The student's ledger (design section 23), loaded only by the tests and the walk script.
  loadLedger: () => import('./new-instrument-ledger.mjs').then(module => module.ledger),
  views: Object.freeze({ card: renderCard, plan: renderPlan }),
  board,
});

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
import { acts as boardActs, onPhase as boardOnPhase, stage as boardStage, niOf } from './new-instrument-board-play.mjs';
import { NEW_INSTRUMENT_SIGNALS, finished as boardFinished, revealedSignals, signalsAtRest } from './new-instrument-board-signals.mjs';
import { fixedChain, understandState } from './new-instrument-board-understand.mjs';
import { requirementsState } from './new-instrument-board-requirements.mjs';
import { TASKS, lineOf } from './new-instrument-board-script.mjs';
import { shownPosition } from '../board-navigation.mjs';
import { newInstrumentBoard } from './new-instrument-board.mjs';

/**
 * The board (board-model.mjs, `entry.board`): no run of the Studio's (the replay is the game's own, judge), the
 * pipeline drawn by the board itself, the phases' acts, the ship's signals. A student in Design who skipped
 * Requirements reads the crew's values as a note.
 */
const board = Object.freeze({
  design: () => fixedChain(), prepare: design => design, read: () => ({}),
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
  return products.guard.checks.map(({ checkId, passed }) => {
    const repaired = checkId === 'rules' && passed;
    return labels.get(checkId) + ': ' + (passed ? 'passed' : 'failed') + (repaired ? ' after Kite’s repair' : ' on Kite’s patch');
  });
}

/**
 * The ship log's entry for the exercise finished on the board: the pipeline's Studio model with the student's decision
 * record as its review, the record's lines as Kite's checks, and its evidence as the simulation's results.
 */
async function boardLogEntry(products, { quotes, notes }) {
  const [{ designResult }, { draftRecord }, { designStart }, { endingState }] = await Promise.all([import('./new-instrument-board-goals.mjs'),
    import('./new-instrument-board-ending.mjs'), import('./new-instrument-board-play.mjs'), import('./new-instrument-board-ending.mjs')]);
  const ni = niOf(products.board);
  const start = designStart(products.board);
  const drafted = draftRecord(designResult(ni.design, { start }), { start });
  const lines = drafted.lines.map(item => item.text);
  const decisions = lines.filter(text => text.startsWith('Decision'));
  const record = { decision: decisions.join(' '), mechanism: lines.find(text => text.startsWith('Scenario')) ?? '', cost: endingState(ni.ending).saved ?? '',
    alternatives: lines.filter(text => !text.startsWith('Decision')), revisitIf: [], fields: {} };
  const trace = lines.filter(text => text.startsWith('Evidence') || text.startsWith('Cost'));
  return { design: withReview(startingDesign(), { exercise: newInstrument, record, quotes, notes, measurements: trace }), verification: lines, trace };
}

/** The ship log's entry for a finished exercise: the design with its review, Kite's checks and the counts. */
function logEntry(products, { quotes = [], notes = '' } = {}) {
  if (products.board?.ni?.ending?.some(event => event.kind === 'record')) return boardLogEntry(products, { quotes, notes });
  const { model } = products.design;
  const trace = newInstrument.stimuli.map(({ id }) => changeReadout(measure(model, { stimulusId: id })).sentence);
  return {
    design: withReview(model, { exercise: newInstrument, record: products.decide.record, quotes, notes, measurements: trace }),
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

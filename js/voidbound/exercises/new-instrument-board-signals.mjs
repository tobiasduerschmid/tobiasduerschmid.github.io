// Exercise 2's ship signals on the console's top rail (board-signals.mjs draws them): the whole count's state, the
// heat camera and the laser in the report or not, Kite's minutes to dawn, and each processor's load from the last
// replay as a small meter with its number (and "late" when it is over: the words carry it, never the meter alone). Names and words are short, so the rail
// holds all four with the room's keys on one line from 1280 px wide. Pure; each state carries its words, the
// tone only colours the lamp.
import { SCENARIO_MEASURES } from './new-instrument-board-script.mjs';
import { requirementsState } from './new-instrument-board-requirements.mjs';
import { niOf, designStart } from './new-instrument-board-play.mjs';
import { understandState } from './new-instrument-board-understand.mjs';
import { designState } from './new-instrument-board-goals.mjs';
import { reviewClock } from './new-instrument-board-ending.mjs';

export const NEW_INSTRUMENT_SIGNALS = Object.freeze([
  { id: 'count', label: 'Count' },
  { id: 'heat', label: 'Heat', quiet: 'ok' },
  { id: 'laser', label: 'Laser', quiet: 'ok' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'load1', label: 'Processor 1', short: 'Proc. 1', gauge: true },
  { id: 'load2', label: 'Processor 2', short: 'Proc. 2', gauge: true },
].map(Object.freeze));

/** A processor's load as a signal: its share busy, in words and on the meter; over 100 % its items queue: late. */
export function loadSignal(busy) {
  if (busy === undefined) return { tone: 'off', words: 'no reading', level: 0 };
  return { tone: busy > 100 ? 'warn' : 'ok', words: busy > 100 ? `${busy} %, late` : `${busy} %`, level: busy / 100 };
}

const designOf = state => designState(niOf(state).design, { start: designStart(state) });
const BUILT = ['laser-intro', 3, 'laser-built', 'done'];

/** The Heat lamp after a replay: the share of dims that got a heat reading, against nine in ten; "Off" before any. */
function heatOf(last) {
  const got = last?.values?.heatDims, of = last?.values?.tailDims;
  if (!Number.isFinite(got) || !Number.isFinite(of) || !of) return { tone: 'off', words: 'Off' };
  return { tone: got >= SCENARIO_MEASURES.heatShare * of ? 'ok' : 'warn', words: `${Math.round(got / of * 100)} %` };
}

/**
 * The Laser lamp after a replay in goal three: the share of the probe's report lines that carry its reading, as Heat's;
 * "Off" before a replay with the laser's branch in (play-through 4, item 14: it said "Off" until the build).
 */
function laserOf(design) {
  const got = design?.last?.values?.laserLines, of = design?.last?.values?.tailLines;
  if (design?.goal !== 3 || !got || !of) return { tone: 'off', words: design?.late ? 'Next count' : 'Off' };
  return { tone: got === of ? 'ok' : 'warn', words: `${Math.round(got / of * 100)} %` };
}

/** The ship as the board state has it now. */
export function signalsAtRest(state) {
  const ni = niOf(state);
  const fixed = understandState(ni.understand).fixShown || ni.design.length > 0 && designOf(state).last?.goals.heat;
  const design = ni.design.length ? designOf(state) : null;
  const heatIn = design && (BUILT.includes(design.goal) || design.goal === 'heat-built');
  const laserIn = design && ['laser-built', 'done'].includes(design.goal) && !design.late;
  const left = design ? Math.max(0, reviewClock(design, ni).minutesLeft) : SCENARIO_MEASURES.minutesToDawn;
  return {
    count: fixed ? { tone: 'ok', words: 'Primes' } : { tone: 'warn', words: 'Twelve' },
    // A lit lamp says "in the report" to a screen reader only (`quiet`); a dark one says "Off".
    // Heat says how many dims of the probe's recording got a reading in the last replay, as Kite names it; built, it
    // is in the report.
    heat: heatIn ? { tone: 'ok', words: 'In the report' } : heatOf(design?.last),
    laser: laserIn ? { tone: 'ok', words: 'In the report' } : laserOf(design),
    dawn: { tone: left < 15 ? 'warn' : 'ok', words: `${left} min` },
    load1: loadSignal(design?.last?.values.load1),
    load2: loadSignal(design?.last?.values.load2),
  };
}

/** Which signals show: the count from the start, the cameras and the clock from Requirements and Design on, the
 *  processors' load from Design on, with no reading until the first replay. */
export function revealedSignals(state) {
  const ni = niOf(state);
  // The processors' places are kept from Design's start ("no reading" until a replay), so a replay moves nothing.
  // Dawn and the processors from the moment Design opens: Kite's first line there points to Dawn.
  const designing = ni.design.length > 0 || state?.place?.phase === 'design';
  // Count lights only after the first replay of the fix, when Kite says what it is; nothing is lit before.
  const counted = understandState(ni.understand).fixShown || ni.requirements.length > 0 || designing;
  // Heat and Dawn come with Design's first replay, when Kite names them; the processors' bars once he speaks of
  // processors (goal three's Runs on, or a design that overloads one).
  const design = ni.design.length ? designOf(state) : null;
  // A student who skipped to Design (Requirements not read) sees every lamp at once.
  const skipped = state?.place?.phase === 'design' && !requirementsState(ni.requirements).read;
  const replayed = Boolean(design?.last) || skipped;
  const processors = skipped || (Boolean(design) && (BUILT.slice(1).includes(design.goal) || design.sawOverload));
  return [...(counted ? ['count'] : []), ...(replayed ? ['heat', 'dawn'] : []), ...(processors ? ['load1', 'load2'] : []),
    ...(design && BUILT.slice(1).includes(design.goal) ? ['laser'] : [])];
}

export const finished = state => designOf(state).finished && niOf(state).ending.some(event => event.kind === 'record');

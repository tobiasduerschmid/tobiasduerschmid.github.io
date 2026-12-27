/**
 * Exercise 2's spoken values: every `{name}` in a line Kite says (a crew line carries none: it is one recording with its
 * own mouth timing and face track, so it cannot be joined), with its kind and its whole domain, so
 * that the recordings hold a piece for every value a student's own design can produce and the line is joined at
 * runtime (as for exercise 1, where numbers are recorded as pieces). A spoken line names at most two values and never
 * reads a list aloud: lists stay on the instruments, and Kite says where to look.
 *
 * SPOKEN_VALUES: { [name]: domain }, a domain being one of
 *   { kind: 'integer', min, max, unit? }          a whole number in [min, max]
 *   { kind: 'decimal', places, min, max, unit? }  a number written with at most `places` decimals, in [min, max]
 *   { kind: 'set', values: [...] }                one of the words or phrases listed
 * SPOKEN_TEMPLATES: { [lineId]: [name, ...] }, every spoken template with a value, and the values it names.
 * inDomain(name, value) → whether the filled text of `value` belongs to the domain of `name`.
 *
 * scripts/tests/stargazer-new-instrument-spoken-values.test.js sweeps the design space (scripts/stargazer-exercise-2-sweep.mjs)
 * and fails if a spoken line names a value outside its domain, or if a template here is reached by no design.
 */
import { LINES, WHY_ADDED, WINDOWS } from './new-instrument-board-script.mjs';
import { isSpoken } from './new-instrument-board-lines.mjs';
import { FILTERS } from './new-instrument-board-filters.mjs';
import { KIND_WORDS, REFUSAL_PHRASES, SOURCE_WORDS } from './new-instrument-board-edits.mjs';
import { PRIMES } from './new-instrument-board-recordings.mjs';

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const integer = (min, max, unit) => Object.freeze({ kind: 'integer', min, max, ...(unit && { unit }) });
const decimal = (places, min, max, unit) => Object.freeze({ kind: 'decimal', places, min, max, ...(unit && { unit }) });
const set = values => Object.freeze({ kind: 'set', values: Object.freeze([...new Set(values)]) });

/** Every box's name on the stage: the filters by their jobs, and the cameras as a line begins with them. */
// Understand names the optical filters without their "A" (Calibrate, Drop damaged, Measure): those names too.
const BOXES = [...Object.values(FILTERS).map(filter => filter.job), ...Object.values(FILTERS).map(filter => filter.job.replace(/ A$/, '')), ...Object.values(SOURCE_WORDS).map(capital)];
/** Kite's minutes: a design, a change or what is left of the seventy until dawn; at most two dawns' worth of work. */
const MINUTES = integer(0, 140, 'minutes');
const DIMS = integer(0, 596, 'dims of the probe’s recording');

export const SPOKEN_VALUES = Object.freeze({
  // Names on the stage
  filter: set(BOXES),
  uses: set(BOXES),
  from: set([...BOXES, ...Object.values(SOURCE_WORDS), 'the branch']),
  unpack: set(Object.values(FILTERS).filter(filter => filter.stage === 'unpack').map(filter => filter.job)),
  source: set(Object.values(SOURCE_WORDS)),
  branch: set(['optical', 'heat', 'laser']),
  port: set(['input', 'second input', 'output']),
  processor: set(['one', 'two']),
  format: set(['A', 'A2', 'B', 'C']),
  carries: set([...Object.values(KIND_WORDS), 'nothing it can read']),
  kind: set([...Object.values(KIND_WORDS), 'what that pipe carries']),
  reason: set(Object.values(REFUSAL_PHRASES)),
  why: set(Object.values(WHY_ADDED)),
  // The scenario cards still empty
  count: integer(1, 5, 'parts'),
  // Kite's clock
  designMinutes: MINUTES, nextEstimate: MINUTES, spentMinutes: MINUTES, otherMinutes: MINUTES, otherNext: MINUTES,
  heatMinutes: MINUTES, laserMinutes: MINUTES, otherHeat: MINUTES, otherLaser: MINUTES, cameraMinutes: MINUTES, otherCamera: MINUTES,
  // Taking Kite's patch out costs a fixed change and the whole count again (ending.mjs REMOVE_PATCH_MINUTES).
  removeMinutes: integer(7, 7, 'minutes'),
  minutesLeft: integer(0, 70, 'minutes'), leftAfter: integer(0, 70, 'minutes'), lateMinutes: integer(1, 70, 'minutes'), lighterMinutes: MINUTES,
  // The report and the replays
  wrongLine: integer(1, 37, 'line of the whole count'),
  wrongCount: integer(0, 400, 'dims in a burst'),
  doubledFirst: integer(0, 400, 'dims in a burst'),
  lateBurst: set(PRIMES.map(String)),
  lateBy: integer(1, 10000, 'ms'),
  window: set(WINDOWS.map(String)),
  laserWindow: set(WINDOWS.filter(ms => ms > 0).map(String)),
  heatDims: DIMS,
  damagedIn: integer(0, 1000, 'damaged frames'),
  behind: decimal(1, 0, 600, 'seconds'),
  held: integer(0, 20000, 'laser readings'),
  load1: integer(0, 100, '%'), loadMax: integer(0, 100, '%'),
  msLaser: decimal(2, 0, 50, 'ms'), msGeneral: decimal(2, 0, 50, 'ms'), msLegacy: decimal(2, 0, 50, 'ms'),
});

/** Every spoken template with a value in it, and the values it names, in the order they are said. */
export const SPOKEN_TEMPLATES = Object.freeze(Object.fromEntries(Object.values(LINES)
  .filter(line => isSpoken(line) && /\{\w+\}/.test(line.text))
  .map(line => [line.id, Object.freeze([...new Set([...line.text.matchAll(/\{(\w+)\}/g)].map(match => match[1]))])])));

/** Whether `value`, as it is filled into a line, belongs to the domain of `name`. */
export function inDomain(name, value) {
  const domain = SPOKEN_VALUES[name];
  if (!domain) return false;
  const text = String(value);
  if (domain.kind === 'set') return domain.values.includes(text);
  const pattern = domain.kind === 'integer' ? /^-?\d+$/ : new RegExp(`^-?\\d+(\\.\\d{1,${domain.places}})?$`);
  return pattern.test(text) && Number(text) >= domain.min && Number(text) <= domain.max;
}

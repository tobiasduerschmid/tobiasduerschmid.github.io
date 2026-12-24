// Dead Air's ship signals (design section 26): the five lamps in the console's top rail, what each says at rest
// and during a replay, and when each first appears. Pure data and functions; js/voidbound/board-signals.mjs draws them.
//
// A state is { tone: 'ok' | 'warn' | 'off', words }: the words carry it, the tone only colours the lamp.
import { COAST_TICKS } from './dead-air-board-measure.mjs';

/**
 * The signals in the order of the strip. The cabin air and the fans always show their state in words; a power lamp
 * shows "Off" when dark, and keeps "On" for a screen reader while lit (`quiet`, board-signals.mjs). Names and words are
 * short so that the top rail holds all five, each in its longest state, on one line from 1280 px wide.
 */
export const DEAD_AIR_SIGNALS = Object.freeze([
  { id: 'cabin-air', label: 'Cabin air' },
  { id: 'fans', label: 'Fans' },
  { id: 'rail-a', label: 'Rail A', quiet: 'ok' },
  { id: 'rail-b', label: 'Rail B', quiet: 'ok' },
  { id: 'reserve', label: 'Battery', quiet: 'ok' },
].map(Object.freeze));

// Each computer's signal, by the Studio's host id in a run's facts.
const COMPUTERS = Object.freeze({ 'rail-a': 'RailA', 'rail-b': 'RailB', reserve: 'Reserve' });

const POWER = { tone: 'ok', words: 'On' };
const NO_POWER = { tone: 'off', words: 'Off' };
const FANS = { driven: { tone: 'ok', words: 'Driven' }, coasting: { tone: 'warn', words: 'Coasting' }, stopped: { tone: 'off', words: 'Stopped' } };

/**
 * The ship as it is now. The crew breathes reserve air until `finished`: the student's final design passes every
 * drill and both of Mara's pins.
 */
export function signalsAtRest({ finished = false } = {}) {
  const states = {
    'cabin-air': finished ? { tone: 'ok', words: 'Moving' } : { tone: 'warn', words: 'Reserve air' },
    fans: { ...FANS.driven },
  };
  for (const id of Object.keys(COMPUTERS)) states[id] = { ...POWER };
  return states;
}

/**
 * The signals at `tick` of a replay, from a run's facts as dead-air-board-runs.mjs `read()` returns them. A computer
 * is without power from an outage's `fromTick` up to, not including, its `toTick`. Facts saved before `outages`
 * existed name the computers among `down`.
 */
export function signalsAt(facts, tick) {
  const air = facts.cells[tick]?.air ?? 'driven';
  const outages = facts.outages ?? (facts.down ?? []).filter(item => Object.values(COMPUTERS).includes(item.id));
  const powered = host => !outages.some(item => item.id === host && item.fromTick <= tick && tick < item.toTick);
  const states = {
    'cabin-air': air === 'stopped' ? { tone: 'off', words: 'Stopped' } : { tone: 'ok', words: 'Moving' },
    fans: { ...FANS[air] },
  };
  for (const [id, host] of Object.entries(COMPUTERS)) states[id] = { ...(powered(host) ? POWER : NO_POWER) };
  return states;
}

/**
 * The airflow at `tick` of a run, from 1 (the fans are driven) to 0 (the air has stopped), for the console's gauge: it
 * falls evenly through the ticks the fans coast. A reading of the strip's own squares, no new measurement.
 */
export function airflowAt(facts, tick) {
  const air = facts.cells[tick]?.air ?? 'driven';
  if (air !== 'coasting') return air === 'driven' ? 1 : 0;
  let coasted = 0;
  for (let at = tick; facts.cells[at]?.air === 'coasting'; at -= 1) coasted += 1;
  return Math.max(0.03, 1 - coasted / (COAST_TICKS + 1));
}

// Each signal appears with the stop whose words first name its thing: a stop is on screen once the stop before it is
// done. The fans: after the first run. The rails: Kite's "one of the ship's two power rails, rail A, failed" is the say
// of 'jump/run-jump', shown once 'survive/drill-seen' is done. The reserve battery: the Deployment stop 'where/others'
// names it, shown once 'where/computers' is done.
const FIRST_NAMED = Object.freeze({
  fans: 'watch/run-normal',
  'rail-a': 'survive/drill-seen',
  'rail-b': 'survive/drill-seen',
  reserve: 'where/computers',
});
// From the end of phase 1 on, every signal shows, whatever a resumed record holds of the stops before.
const LATER_BEATS = ['talk', 'criterion', 'design'];
const LAST_STOP_OF_PHASE_1 = 'where/named';

/**
 * The ids of the signals shown, in the strip's order, from the board state's done stops ('beat/stop') and the phases the
 * student has opened by themself (`visited`): Criteria and Design use all five.
 */
export function revealedSignals(done = [], visited = []) {
  const later = visited.some(phase => phase !== 'understand') || done.includes(LAST_STOP_OF_PHASE_1) || done.some(key => LATER_BEATS.includes(key.split('/')[0]));
  return DEAD_AIR_SIGNALS.map(signal => signal.id)
    .filter(id => later || !FIRST_NAMED[id] || done.includes(FIRST_NAMED[id]));
}

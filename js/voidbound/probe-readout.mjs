// The probe instrument's words: what a measurement of The Builders' Machine shows, as one sentence, one cell per
// probe or plate, a table and what it assumes. Pure. A probe measurement comes from the fixed trace
// (measure-trace.mjs), and every text that shows one of its numbers says so; the shell's comes from a Studio run.
import { TRACE } from './measure-trace.mjs';

const FIXED = 'Calculated on a fixed trace, not simulated';

/** What the probe test assumes, in the instrument's disclosure. */
export const TRACE_ASSUMPTIONS = Object.freeze([
  'These numbers are calculated on one fixed trace, not simulated: Architecture Studio has no clocks, so it cannot show a probe timing its own shutter.',
  'Times are on the ship’s clock, with the dim at 0 ms. A shutter opens on time when it opens within 20 ms of the dim.',
  'The link takes 100 ms each way. A probe sends a report as its shutter opens. If the link is down, the ship gets no report during this test.',
  'Each probe’s clock is within 10 ms of the ship’s clock, from 9 ms behind (probe 1) to 10 ms ahead (probe 12).',
  'This count’s plan is plan 7, sent a minute before the dim: open at 0 ms. Plan 7’s expiry, where plans have one, is 1,000 ms after the dim.',
  'Plan 6 was for the previous count, 19 minutes ago. A plan with no expiry repeats each count. Sophia’s old forecast put this dim 300 ms later than her revised forecast.',
  'A central command leaves the ship 100 ms before the dim, so that it arrives at the dim.',
]);

/** What the shell's run assumes, in the instrument's disclosure. */
export const SHELL_ASSUMPTIONS = Object.freeze([
  'Simulated in Architecture Studio: the shell as the crew reconstructed it from Sophia’s scans, eight plates in two rings of four.',
  'Each plate senses its position every 10 ms, so in the 400 ms run each plate has 40 chances to turn its mirrors.',
  'Ring B’s computers lose power from 100 ms to 300 ms. Work that arrives while a computer is down is lost.',
]);

const shipTime = ms => (ms > 0 ? '+' : ms < 0 ? '−' : '') + Math.abs(ms) + ' ms';
// How close to the dim the on-time shutters opened: a central command opens every shutter at the dim itself.
const nearDim = spreadMs => spreadMs ? `within ${spreadMs} ms of the dim` : 'at the dim';
const stimulusWords = {
  'link-fails': 'the link goes down 250 ms before the dim',
  'late-command': 'last count’s command reaches every probe 500 ms before the dim',
  'cut-off-probe': `probe ${TRACE.cutOffProbe} is cut off before this count’s command or plan reaches it`,
};

/** How each probe's outcome reads in a cell and in the table; the letter shows it without colour. */
const OUTCOMES = Object.freeze({
  'on-time': { letter: 'O', word: 'Open on time' },
  'wrong-moment': { letter: 'W', word: 'Open at a wrong moment' },
  rests: { letter: 'R', word: 'Closed: plan expired, reports why later' },
  'no-command': { letter: 'C', word: 'Closed: no command arrived' },
});
export const PROBE_LEGEND = Object.freeze(Object.values(OUTCOMES));

function linkFails(run) {
  if (run.flags.authority === 'central') {
    return 'The ship’s commands cannot cross the link, so all twelve shutters stay closed and the dim is missed. No acknowledgement comes back.';
  }
  return `Every probe already holds plan 7 and opens its shutter by its own clock: ${run.onTime} of 12 open ${nearDim(run.spreadMs)}. No report reaches the ship while the link is down.`;
}

function lateCommand(run) {
  if (run.flags.authority === 'central') {
    if (run.wrongMoment) return `All ${run.wrongMoment} shutters open on it, 500 ms early: at a wrong moment.`;
    return 'Each probe sees the version of a command it has already obeyed and ignores it. This count’s command opens all twelve at the dim.';
  }
  return `Each probe already holds plan 7, which is newer, and ignores plan 6: ${run.onTime} of 12 open ${nearDim(run.spreadMs)}.`;
}

function cutOff(run) {
  const others = `The other ${run.onTime} open ${nearDim(run.spreadMs)}.`;
  const probe = TRACE.cutOffProbe;
  if (run.flags.authority === 'central') return `Probe ${probe} never hears the command and stays closed; no acknowledgement comes back from it. ${others}`;
  const outcome = run.outcomes.find(item => item.probe === probe);
  if (outcome.outcome === 'rests') {
    return `Probe ${probe} still holds plan 6, whose expiry has passed. It keeps its shutter closed and will report why when its link returns. ${others}`;
  }
  return `Probe ${probe} still holds plan 6, which has no expiry time, and opens ${outcome.atMs} ms after the dim, on a plan that had been replaced. ${others}`;
}

const consequence = { 'link-fails': linkFails, 'late-command': lateCommand, 'cut-off-probe': cutOff };

function traceReadout(run) {
  const cells = run.outcomes.map(item => ({
    label: 'Probe ' + item.probe, ...OUTCOMES[item.outcome], outcome: item.outcome,
    when: item.atMs === undefined ? 'Stays closed' : shipTime(item.atMs),
    report: item.heard ? shipTime(item.reportAtMs) : 'No report while the link is down',
  }));
  return {
    kind: 'trace',
    title: 'Probe instrument',
    sentence: `${FIXED}: ${stimulusWords[run.stimulusId]}. ${consequence[run.stimulusId](run)}`,
    numbers: [
      { label: 'Shutters open on time (fixed trace)', value: run.onTime + ' of 12' },
      { label: 'Shutters open at a wrong moment (fixed trace)', value: String(run.wrongMoment) },
    ],
    caption: 'One cell per probe, 1 to 12, on the fixed trace.',
    cells,
    legend: PROBE_LEGEND,
    table: {
      caption: 'Opening and report times on the fixed trace, by the ship’s clock. The dim is at 0 ms.',
      head: ['Probe', 'Shutter', 'Shutter opens', 'Report reaches ship'],
      rows: cells.map(cell => [cell.label, cell.word, cell.when, cell.report]),
    },
    assumes: TRACE_ASSUMPTIONS,
  };
}

function shellReadout(run) {
  const [ringA, ringB] = run.rings;
  const turns = ring => ring.plates.every(plate => plate.turned === ring.plates[0].turned) ? ring.plates[0] : null;
  const a = turns(ringA);
  const b = turns(ringB);
  const cells = run.rings.flatMap(ring => ring.plates.map(plate => ({
    label: 'Plate ' + plate.plate, letter: ring.down ? 'B' : 'A', word: `${plate.turned} of ${plate.chances}`,
    outcome: plate.turned === plate.chances ? 'turned' : 'missed', ring: ring.ring,
  })));
  return {
    kind: 'shell',
    title: 'Shell instrument',
    sentence: `Simulated in Architecture Studio: ring B’s computers lose power from ${run.downFromMs} ms to ${run.downToMs} ms of a ${run.horizonMs} ms run. ` +
      `Every plate of ring A turns its mirrors ${a.turned} times of ${a.chances}; every plate of ring B turns ${b.turned} of ${b.chances}, none while its power is off.`,
    numbers: run.rings.map(ring => ({
      label: `Ring ${ring.ring}: turns per plate`, value: `${turns(ring).turned} of ${turns(ring).chances}`,
    })),
    caption: 'One cell per plate: how many of its 40 chances it turned its mirrors.',
    cells,
    legend: [],
    table: {
      caption: 'Each plate in the shell’s run: its ring, and how often it turned its mirrors',
      head: ['Plate', 'Ring', 'Power cut from 100 to 300 ms', 'Turns'],
      rows: run.rings.flatMap(ring => ring.plates.map(plate => ['Plate ' + plate.plate, 'Ring ' + ring.ring, ring.down ? 'Yes' : 'No', `${plate.turned} of ${plate.chances}`])),
    },
    assumes: SHELL_ASSUMPTIONS,
  };
}

/** What the instrument shows for one measurement of The Builders' Machine: a probe run, or the shell's run. */
export function probeReadout(measurement) {
  return measurement.kind === 'shell' ? shellReadout(measurement) : traceReadout(measurement);
}

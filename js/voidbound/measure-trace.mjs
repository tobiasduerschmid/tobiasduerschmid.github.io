// The Builders' Machine's probe test: plain arithmetic over one fixed trace. It is not a Studio simulation, because
// Architecture Studio has no clocks, no clock uncertainty and (on master) no link that fails at a set time. Every
// text that shows one of its numbers says that it was calculated on a fixed trace (probe-readout.mjs).
//
// A design is read as three flags, `{ authority: 'central' | 'delegated', versions, expiry }`
// (exercises/builders-machine-design.mjs `flagsOf`). Times are in milliseconds of the ship's clock, with the dim at 0.

/** The fixed trace: the dim, the link, the probes' clocks and the two plans. */
export const TRACE = Object.freeze({
  dimMs: 0,
  // The link takes a tenth of a second each way (Malik).
  linkMs: 100,
  // The card: every shutter opens within 20 ms of the dim.
  onTimeMs: 20,
  // How far each probe's clock reads from the ship's, probe 1 to 12 (Mara: within ten milliseconds).
  offsetsMs: Object.freeze([-9, -7, -5, -3, -1, 0, 1, 2, 4, 6, 8, 10]),
  // This count's plan, authorised a minute before the dim.
  current: Object.freeze({ version: 7, sentAtMs: -60_000, opensAtMs: 0, expiresAtMs: 1_000 }),
  // Last count's plan, nineteen minutes earlier. Without an expiry it would repeat every count, and it predicted the
  // next dim 300 ms later than Sophia's revision does.
  previous: Object.freeze({ version: 6, opensAtMs: -1_140_000, expiresAtMs: -1_139_000, repeatsEveryMs: 1_140_300 }),
  // Stimuli: the link drops from 250 ms before the dim; last count's command reaches every probe 500 ms before the
  // dim; probe 7 is cut off before this count's plan reaches it.
  linkDownFromMs: -250,
  lateArrivalMs: -500,
  cutOffProbe: 7,
});

/** The card's three stimuli, in the instrument's order. */
export const TRACE_STIMULI = Object.freeze(['link-fails', 'late-command', 'cut-off-probe']);

const probes = () => TRACE.offsetsMs.map((offsetMs, index) => ({ probe: index + 1, offsetMs }));

// A probe's clock reads the ship's time plus its offset, so its own moment `localMs` comes at ship time localMs − offset.
const shipTime = (localMs, offsetMs) => localMs - offsetMs;

/** The first moment after `afterMs` at which a plan without expiry opens again. */
function nextRepeat(plan, afterMs) {
  const counts = Math.ceil((afterMs - plan.opensAtMs) / plan.repeatsEveryMs);
  return plan.opensAtMs + Math.max(0, counts) * plan.repeatsEveryMs;
}

/**
 * One probe under central control: it opens when a live command reaches it. Last count's command, delivered late,
 * is a command the probe has already acted on; with versions it knows that and ignores it.
 */
function centralProbe({ probe }, stimulusId, { versions }) {
  if (stimulusId === 'late-command' && !versions) return { probe, atMs: TRACE.lateArrivalMs };
  const cut = stimulusId === 'link-fails' || (stimulusId === 'cut-off-probe' && probe === TRACE.cutOffProbe);
  // The ship sends the command one link time before the dim; a link that is down loses it.
  if (cut) return { probe, outcome: 'no-command' };
  const sentAtMs = TRACE.current.opensAtMs - TRACE.linkMs;
  return { probe, atMs: sentAtMs + TRACE.linkMs };
}

/**
 * One probe under delegated control: it holds the newest plan it has received and opens by its own clock. A plan
 * that has expired keeps the shutter closed, and the probe reports why when it can.
 */
function delegatedProbe({ probe, offsetMs }, stimulusId, { versions, expiry }) {
  const reached = !(stimulusId === 'cut-off-probe' && probe === TRACE.cutOffProbe);
  let held = reached ? TRACE.current : TRACE.previous;
  // Last count's plan arrives again: with versions it is older than the plan held; without, the latest arrival wins.
  if (stimulusId === 'late-command' && !(versions && held.version > TRACE.previous.version)) held = TRACE.previous;
  if (held === TRACE.current) return { probe, atMs: shipTime(held.opensAtMs, offsetMs), version: held.version };
  if (expiry) return { probe, outcome: 'rests', version: held.version };
  return { probe, atMs: shipTime(nextRepeat(held, TRACE.current.sentAtMs), offsetMs), version: held.version };
}

/** A probe reports as it opens. On this trace, a disconnected probe cannot send a report until after the run. */
function reportArrival({ probe, atMs }, stimulusId) {
  if (atMs === undefined || stimulusId === 'link-fails') return null;
  if (stimulusId === 'cut-off-probe' && probe === TRACE.cutOffProbe) return null;
  return atMs + TRACE.linkMs;
}

/**
 * The fixed trace run against one design: each probe's outcome (`on-time`, `wrong-moment`, `rests` with its plan
 * expired, or `no-command`), the first opening of each shutter that opened, and the counts the card reads.
 * `onTime` counts shutters open within 20 ms of the dim; `wrongMoment` counts shutters open at any other moment.
 */
export function traceRun(flags, stimulusId) {
  if (!TRACE_STIMULI.includes(stimulusId)) throw new Error('The fixed trace has no stimulus ' + stimulusId + '.');
  const probe = flags.authority === 'delegated' ? delegatedProbe : centralProbe;
  const onTimeAt = atMs => Math.abs(atMs - TRACE.dimMs) <= TRACE.onTimeMs;
  const outcomes = probes().map(item => {
    const result = probe(item, stimulusId, flags);
    const outcome = result.outcome ?? (onTimeAt(result.atMs) ? 'on-time' : 'wrong-moment');
    const reportAtMs = reportArrival(result, stimulusId);
    return { ...result, outcome, reportAtMs, heard: reportAtMs !== null };
  });
  const opened = outcomes.filter(item => item.atMs !== undefined).map(({ probe: id, atMs }) => ({ probe: id, atMs }));
  const onTime = opened.filter(item => onTimeAt(item.atMs)).length;
  return {
    kind: 'trace',
    stimulusId,
    flags: { ...flags },
    outcomes,
    opened,
    onTime,
    wrongMoment: opened.length - onTime,
    restingAndSaidWhy: outcomes.filter(item => item.outcome === 'rests').map(item => item.probe),
    noCommand: outcomes.filter(item => item.outcome === 'no-command').map(item => item.probe),
    // How far from the dim the furthest on-time shutter opened, for the sentence.
    spreadMs: onTime ? Math.max(...opened.filter(item => onTimeAt(item.atMs)).map(item => Math.abs(item.atMs - TRACE.dimMs))) : null,
  };
}

/** Whether one stimulus's run meets the card: all twelve on time when the link fails; never a wrong moment. */
export function meetsTraceMeasure(run) {
  if (run.stimulusId === 'link-fails') return run.onTime === TRACE.offsetsMs.length && run.wrongMoment === 0;
  return run.wrongMoment === 0;
}

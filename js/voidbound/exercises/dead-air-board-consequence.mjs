/** Replay the rail B outage before docking with the design the crew actually accepted. */
import { airSentence, dutySummary } from '../board-model.mjs';
import { deadAir } from './dead-air.mjs';
import { boardDesign, RAILS } from './dead-air-board-design.mjs';
import { READINESS, TIMEOUTS, runDrill, steadyPowerW } from './dead-air-board-measure.mjs';
import { saidOf } from './dead-air-board-parts.mjs';
import { finishedChoices } from './dead-air-board-phases.mjs';
import { boardRuns } from './dead-air-board-runs.mjs';

/** A finished board can predate saved controls. Never fill missing controls with the as-found design. */
export function acceptedAirDesign(products) {
  const saved = products?.board?.design;
  if (!saved?.finished) return null;
  const chosen = Array.isArray(saved.history?.events) ? finishedChoices(saved.history) : null;
  const controls = chosen ?? saved.choices;
  if (!controls) return null;
  const { primary, spare, readiness, timeoutTicks } = controls;
  const detector = controls.watchdog ?? controls.detector;
  if (![primary, spare, detector].every(host => RAILS.includes(host)) || primary === spare
      || !READINESS.includes(readiness) || (readiness === 'passive' && detector !== spare)
      || !TIMEOUTS.includes(timeoutTicks)) return null;
  return { readiness, design: boardDesign({ primary, spare, detector, readiness, timeoutTicks }) };
}

function outcome(active, run) {
  if (active) return 'Rail B took one active controller down. The controller on rail A kept sending commands to the fans.';
  if (run.takeover) return 'Rail B took the primary down. The watchdog on rail A woke the warm spare.';
  return 'Rail B took the warm spare down. The primary on rail A kept sending commands to the fans.';
}

// The older instrument assumes a different coast time and treats the second active controller as a spare.
const instrument = {
  label: 'Air instrument',
  mount(container) {
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    container.append(status);
    const show = readout => { status.textContent = readout.sentence; };
    return { show, replay: show };
  },
};

/** A single fault at the time it happened, distinct from the board's worst wait across all scenarios. */
export function airConsequence(products) {
  const accepted = acceptedAirDesign(products);
  if (!accepted) return null;
  const { readiness, design } = accepted;
  const active = readiness === 'active';
  const option = deadAir.options.find(item => item.separateRails && item.readiness === readiness);
  const prepared = boardRuns.prepare(design, 'rail-b');
  const run = boardRuns.read(runDrill(design, 'rail-b'), prepared, 'rail-b');
  const gap = `${run.longestSilenceTicks} ticks`;
  const power = `${steadyPowerW(design)} W`;
  const names = id => active && id === 'spare' ? 'the second controller' : saidOf(id);
  const trace = airSentence(run, { title: 'Rail B failed', parts: true, names });
  const duty = dutySummary(run, active ? { spare: 'second controller' } : {});
  return {
    sentence: `${outcome(active, run)} The longest wait was ${gap}. Before the outage the rail computers drew ${power}.`,
    entry: deadAir.calledIn[0].entry(run, design, { design: { optionId: option.id } }),
    readout: { gap, power, sentence: `${trace} ${duty}.` },
    instrument, measurement: run, design,
  };
}

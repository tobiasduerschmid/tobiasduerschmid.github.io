// The air instrument: what the crew would feel when a fault strikes the cabin air loop. `airReadout` turns a
// measurement into numbers, one period of cells and one sentence; `mountAirInstrument` renders it. The sentence
// is the text alternative of the strip and is announced at most once per change. Nothing animates.

import { controllerHosts } from './exercises/dead-air-design.mjs';

const AIR_LETTERS = { driven: 'D', coasting: 'C', stopped: 'S' };

// Each stimulus: what fails, and what ends the fault.
const faults = {
  'rail-a': { what: 'Rail A fails', until: 'rail A returns', rail: 'RailA' },
  'rail-b': { what: 'Rail B fails', until: 'rail B returns', rail: 'RailB' },
  'both-rails': { what: 'Both rails fail', until: 'the rails return' },
  'program-stop': { what: 'The primary’s program stops', until: 'the program restarts' },
};

const railName = host => `rail ${host.replace('Rail', '')}`;

function consequence(measurement, design, fault) {
  const { commandDelayTicks, servingAfterFault, faultTick, recoverTick, resumeTick, timeline } = measurement;
  const hosts = controllerHosts(design);
  if (fault.rail && !Object.values(hosts).includes(fault.rail)) {
    return `No controller runs on ${railName(fault.rail)}, so the fans keep their commands.`;
  }
  if (commandDelayTicks === null) {
    const firstStopped = timeline.find(entry => entry.air === 'stopped').tick;
    // The controllers need their startup time after the rail returns, so the air can stay still a little longer.
    const until = resumeTick > recoverTick ? `tick ${resumeTick}, after ${fault.until} at tick ${recoverTick}` : `${fault.until} at tick ${recoverTick}`;
    return `No controller has power. The fans coast until tick ${firstStopped - 1}, and the air stops from tick ${firstStopped} until ${until}.`;
  }
  const never = timeline.some(entry => entry.air === 'stopped') ? '' : ' The air never stops.';
  if (commandDelayTicks > 0) {
    // The card counts from the last command, which is what the fans feel; the cut is when the story starts.
    const commandAt = faultTick + commandDelayTicks;
    const lastBefore = [...timeline].reverse().find(entry => entry.commanded && entry.tick < faultTick).tick;
    return `The spare on ${railName(hosts.spare)} takes over and commands the fans at tick ${commandAt}, ${commandDelayTicks} ticks after the cut and ${commandAt - lastBefore} after the last command.${never}`;
  }
  const server = servingAfterFault === 'both' ? 'primary' : servingAfterFault;
  return `The controller on ${railName(hosts[server])} keeps commanding the fans.${never}`;
}

const powerText = watts => `${Math.round(watts * 10) / 10} W`;
const gapText = ({ longestSilenceTicks }) => `${longestSilenceTicks} ticks`;

/** What the instrument shows for one measurement of a recognised Dead Air design. */
export function airReadout(measurement, design) {
  const fault = faults[measurement.stimulusId];
  return {
    sentence: `${fault.what} at tick ${measurement.faultTick}. ${consequence(measurement, design, fault)}`,
    gap: gapText(measurement),
    power: powerText(measurement.controllerPowerW),
    share: `${Math.round(measurement.airShare * 1000) / 10}%`,
    cells: measurement.timeline.map(({ tick, air, commanded, railA, railB }) => ({ tick, air, commanded, railA, railB })),
  };
}

/** What the instrument assumes, shown in its disclosure. */
export const ASSUMPTIONS = [
  'One tick is one simulated millisecond. The oxygen controller sends the fans a command every 2 ticks.',
  'Without a command the fans coast for 10 ticks from the last one, then the air stops moving.',
  'A rail feeds one controller computer, which idles at 1 W and draws 4 W more while it works on a reading. The power is that of both rails with both up.',
  // The timeout is the student's to set on the controller rack's dial, so the sentence names it rather than a number.
  'The primary sends the watchdog a heartbeat every tick. When none has come for the heartbeat timeout, four ticks until you set it, the warm spare starts, and two ticks later it serves. The timer runs from the last heartbeat, not from the fault.',
  'The rail fails at tick 10 and returns at tick 30. Each period of 40 ticks starts with both rails up, and the instrument measures three periods.',
  'Still air is not an emergency within seconds. With the scrubbers idle and 20 m³ of cabin air per person, carbon dioxide rises about 0.9 mmHg an hour and passes NASA’s 3 mmHg limit after about an hour.',
];

const TEMPLATE = `
  <h4 class="air-instrument-title">Air instrument</h4>
  <dl class="air-numbers">
    <div><dt>Longest wait for a fan command</dt><dd data-air-gap></dd></div>
    <div data-air-row="power"><dt>Power for the controllers</dt><dd data-air-power></dd></div>
    <div><dt>Air moving over 120 ticks</dt><dd data-air-share></dd></div>
  </dl>
  <p class="air-strip-caption" aria-hidden="true">One cell per tick, ticks 0 to 39 of a period, in two rows.</p>
  <ol class="air-strip" aria-hidden="true" data-air-strip></ol>
  <ul class="air-legend" aria-hidden="true">
    <li><span class="air-key air-cell--driven">D</span> Driven by a command</li>
    <li><span class="air-key air-cell--coasting">C</span> Coasting</li>
    <li><span class="air-key air-cell--stopped">S</span> Stopped</li>
    <li><span class="air-key air-cell--driven is-commanded">D</span> A line on top: a command reached the fans</li>
  </ul>
  <p class="air-sentence" role="status"></p>
  <details class="air-table">
    <summary>The period tick by tick</summary>
    <table>
      <caption>Each tick of one period: the rails, whether a command reached the fans, and the air</caption>
      <thead><tr><th scope="col">Tick</th><th scope="col">Rail A</th><th scope="col">Rail B</th><th scope="col">Command</th><th scope="col">Air</th></tr></thead>
      <tbody data-air-table></tbody>
    </table>
  </details>
  <details class="air-assumptions">
    <summary>What this assumes</summary>
    ${ASSUMPTIONS.map(sentence => `<p>${sentence}</p>`).join('')}
  </details>`;

const AIR_WORDS = { driven: 'Driven', coasting: 'Coasting', stopped: 'Stopped' };
const upDown = up => up ? 'Up' : 'Down';
const rowMarkup = ({ tick, air, commanded, railA, railB }) =>
  `<tr><th scope="row">${tick}</th><td>${upDown(railA)}</td><td>${upDown(railB)}</td><td>${commanded ? 'Yes' : 'No'}</td><td>${AIR_WORDS[air]}</td></tr>`;

const cellMarkup = ({ air, commanded }) =>
  `<li class="air-cell air-cell--${air}${commanded ? ' is-commanded' : ''}">${AIR_LETTERS[air]}</li>`;

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` announces it again. */
export function mountAirInstrument(container) {
  container.innerHTML = TEMPLATE;
  const gap = container.querySelector('[data-air-gap]');
  const power = container.querySelector('[data-air-power]');
  const share = container.querySelector('[data-air-share]');
  const strip = container.querySelector('[data-air-strip]');
  const table = container.querySelector('[data-air-table]');
  const status = container.querySelector('[role="status"]');
  let announced = null;

  function draw(readout) {
    gap.textContent = readout.gap;
    power.textContent = readout.power;
    share.textContent = readout.share;
    strip.innerHTML = readout.cells.map(cellMarkup).join('');
    table.innerHTML = readout.cells.map(rowMarkup).join('');
  }

  return {
    show(readout) {
      draw(readout);
      if (readout.sentence === announced) return;
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
    replay(readout) {
      draw(readout);
      // Emptying the region first lets a screen reader announce an unchanged sentence again.
      status.textContent = '';
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
  };
}

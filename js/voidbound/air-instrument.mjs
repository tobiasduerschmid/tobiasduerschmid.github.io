// The air instrument: what the crew would feel when a fault strikes the cabin air loop. `airReadout` turns a
// measurement into numbers, one period of cells and one sentence; `mountAirInstrument` renders it. The sentence
// is the text alternative of the strip and is announced at most once per change. Nothing animates.

const AIR_LETTERS = { driven: 'D', coasting: 'C', stopped: 'S' };

// Each stimulus: what fails, and what ends the fault.
const faults = {
  'rail-a': { what: 'Rail A fails', until: 'rail A returns', rail: 'RailA' },
  'rail-b': { what: 'Rail B fails', until: 'rail B returns', rail: 'RailB' },
  'both-rails': { what: 'Both rails fail', until: 'the rails return' },
  'program-stop': { what: 'The primary’s program stops', until: 'the program restarts' },
};

const railName = host => `rail ${host.replace('Rail', '')}`;
const hostOf = (design, id) => design.instances.find(item => item.id === id).host;

function consequence(measurement, design, fault) {
  const { commandDelayTicks, servingAfterFault, faultTick, recoverTick, timeline } = measurement;
  const controllers = ['primary', 'spare'];
  if (fault.rail && !controllers.some(id => hostOf(design, id) === fault.rail)) {
    return `No controller runs on ${railName(fault.rail)}, so the fans keep their commands.`;
  }
  if (commandDelayTicks === null) {
    const firstStopped = timeline.find(entry => entry.air === 'stopped').tick;
    return `No controller has power. The fans coast until tick ${firstStopped - 1}, and the air stops from tick ${firstStopped} until ${fault.until} at tick ${recoverTick}.`;
  }
  const never = timeline.some(entry => entry.air === 'stopped') ? '' : ' The air never stops.';
  if (commandDelayTicks > 0) {
    return `The spare on ${railName(hostOf(design, 'spare'))} takes over at tick ${faultTick + commandDelayTicks}, ${commandDelayTicks} ticks later.${never}`;
  }
  const server = servingAfterFault === 'both' ? 'primary' : servingAfterFault;
  return `The controller on ${railName(hostOf(design, server))} keeps commanding the fans.${never}`;
}

function powerText(units) {
  if (Number.isInteger(units)) return `${units} ${units === 1 ? 'unit' : 'units'}`;
  if (Math.abs(units - 4 / 3) < 1e-9) return 'About 1⅓ units';
  return `About ${units.toFixed(1)} units`;
}

function gapText({ commandDelayTicks, recoverTick }) {
  if (commandDelayTicks === null) return `No command until tick ${recoverTick}`;
  return commandDelayTicks === 0 ? 'None' : `${commandDelayTicks} ticks`;
}

/** What the instrument shows for one measurement of a recognised Dead Air design. */
export function airReadout(measurement, design) {
  const fault = faults[measurement.stimulusId];
  return {
    sentence: `${fault.what} at tick ${measurement.faultTick}. ${consequence(measurement, design, fault)}`,
    gap: gapText(measurement),
    power: powerText(measurement.powerUnits),
    share: `${Math.round(measurement.airShare * 1000) / 10}%`,
    cells: measurement.timeline.map(({ tick, air, commanded }) => ({ tick, air, commanded })),
  };
}

const ASSUMPTIONS = [
  'One tick is one simulated millisecond. The oxygen controller sends the fans a command every 2 ticks.',
  'Without a command the fans coast for 10 ticks, then the air stops moving.',
  'A warm spare notices the primary’s heartbeat is missing after 4 ticks and takes over in 2 more.',
  'The rail fails at tick 10 and returns at tick 30. Each period of 40 ticks starts with both rails up, and the instrument measures three periods.',
  'Still air is not an emergency within seconds. With the scrubbers idle and 20 m³ of cabin air per person, carbon dioxide rises about 0.9 mmHg an hour and passes NASA’s 3 mmHg limit after about an hour.',
];

const TEMPLATE = `
  <h4 class="air-instrument-title">Air instrument</h4>
  <dl class="air-numbers">
    <div><dt>Air gap after the failure</dt><dd data-air-gap></dd></div>
    <div data-air-row="power"><dt>Power for life support</dt><dd data-air-power></dd></div>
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
  <details class="air-assumptions">
    <summary>What this assumes</summary>
    ${ASSUMPTIONS.map(sentence => `<p>${sentence}</p>`).join('')}
  </details>`;

const cellMarkup = ({ air, commanded }) =>
  `<li class="air-cell air-cell--${air}${commanded ? ' is-commanded' : ''}">${AIR_LETTERS[air]}</li>`;

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` announces it again. */
export function mountAirInstrument(container) {
  container.innerHTML = TEMPLATE;
  const gap = container.querySelector('[data-air-gap]');
  const power = container.querySelector('[data-air-power]');
  const share = container.querySelector('[data-air-share]');
  const strip = container.querySelector('[data-air-strip]');
  const status = container.querySelector('[role="status"]');
  let announced = null;

  function draw(readout) {
    gap.textContent = readout.gap;
    power.textContent = readout.power;
    share.textContent = readout.share;
    strip.innerHTML = readout.cells.map(cellMarkup).join('');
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

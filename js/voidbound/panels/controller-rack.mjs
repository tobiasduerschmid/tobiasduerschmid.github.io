/**
 * The controller rack: a plug per oxygen controller with a socket on each rail, a switch for how ready the second
 * controller is kept, and, with a warm spare, the heartbeat timeout dial. Each setting builds the next design with
 * the exercise's own builders (`entry.design.applySimple` for a plug, `applyControl` for readiness and timeout) and
 * hands it to `ctx.applyDesign(model)`, which applies it to the Studio and assesses it.
 *
 * The status line shows only what the Studio's run of that design measures: the longest wait for a fan command over
 * the card's cuts and the controllers' power. Nothing is shown for what the measuring cannot see. Under the controls
 * the room's air instrument (`ctx.mountInstrument`) runs the design on each of the card's cuts, so a setting and the
 * run it gives are in view together.
 *
 * `panel` is the exercise's rack table (exercises/dead-air-panels.mjs `rackPanel`). ctx: getState(), change(mutate),
 * entry, applyDesign(model), mountInstrument?(container).
 */
import { btn, drawing, el, panelFrame, radioGroup, stepper, svgEl } from './panel-parts.mjs';

// One unit's plug and its two sockets. A click on a socket, or a drag of the plug onto one, chooses it, as the
// unit's radio group does by keyboard.
function plugDrawing(onSocket) {
  const sockets = ['RailA', 'RailB'].map((rail, index) => {
    const socket = svgEl('g', { 'data-socket': rail }, 'rack-socket');
    const x = 18 + index * 44;
    socket.append(svgEl('rect', { x, y: 34, width: 28, height: 22, rx: 4 }), svgEl('circle', { cx: x + 9, cy: 45, r: 2 }),
      svgEl('circle', { cx: x + 19, cy: 45, r: 2 }));
    socket.addEventListener('click', () => onSocket(rail));
    return socket;
  });
  const plug = svgEl('g', {}, 'rack-plug');
  plug.append(svgEl('path', { d: 'M32 4v20' }, 'rack-cable'), svgEl('rect', { x: 22, y: 22, width: 20, height: 16, rx: 3 }, 'rack-plug-body'));
  const svg = drawing('0 0 108 62', 'rack-plug-drawing', ...sockets, plug);
  plug.addEventListener('pointerdown', event => {
    plug.setPointerCapture(event.pointerId);
    plug.dataset.dragging = 'true';
  });
  plug.addEventListener('pointerup', event => {
    delete plug.dataset.dragging;
    const box = svg.getBoundingClientRect();
    onSocket((event.clientX - box.left) / box.width < 0.5 ? 'RailA' : 'RailB');
  });
  return { svg, show: rail => { svg.dataset.plugged = rail; } };
}

// The dial's face; its needle turns with `--needle`, the timeout's place on the dial from 0 to 1.
const dialDrawing = () => drawing('0 0 80 48', 'rack-dial',
  svgEl('path', { d: 'M8 44a32 32 0 0 1 64 0' }, 'rack-dial-arc'),
  ...Array.from({ length: 7 }, (_, index) => {
    const angle = Math.PI * (1 - index / 6);
    const [x, y] = [40 + 32 * Math.cos(angle), 44 - 32 * Math.sin(angle)];
    const [x2, y2] = [40 + 26 * Math.cos(angle), 44 - 26 * Math.sin(angle)];
    return svgEl('path', { d: `M${x.toFixed(2)} ${y.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}` }, 'rack-dial-tick');
  }),
  svgEl('path', { d: 'M40 44V16' }, 'rack-dial-needle'),
  svgEl('circle', { cx: 40, cy: 44, r: 3.5 }, 'rack-dial-hub'));

const round = watts => Math.round(watts * 10) / 10;

export function mountControllerRack(container, ctx, panel) {
  const { entry } = ctx;
  const { root, body, status, id } = panelFrame(container, { title: panel.title, kind: 'controller-rack' });
  const savedModel = () => ctx.getState().products.design.model ?? entry.design.startingDesign();
  let model = savedModel();
  const { range } = panel.timeout;

  /** What the Studio measures for `design`: the longest wait over the card's cuts and the controllers' power. */
  function measured(design) {
    const all = entry.measuring.measureAll(design);
    const values = Object.values(all);
    return { wait: Math.max(...values.map(item => item.longestSilenceTicks)), watts: round(values[0].controllerPowerW) };
  }

  function use(next, controlId) {
    model = next;
    ctx.applyDesign(next);
    // What changed, and the run under it, come into view; focus stays on the control.
    queueMicrotask(() => status.element.scrollIntoView({ block: 'nearest' }));
    if (controlId) {
      ctx.change(all => {
        if (!all.design.controlsChosen.includes(controlId)) all.design.controlsChosen = [...all.design.controlsChosen, controlId];
      });
    }
  }

  const units = panel.units.map(unit => {
    const plug = plugDrawing(rail => choose(rail));
    const group = radioGroup({
      name: `${id}-${unit.id}`, legend: panel.socketLegend(unit.label), options: panel.sockets,
      value: entry.design.simpleValues(model)[unit.id], onChange: rail => choose(rail), className: 'rack-sockets',
    });
    const box = el('div', '', 'rack-unit');
    box.dataset.unit = unit.id;
    box.append(el('p', unit.label, 'rack-unit-name'), plug.svg, group.element);
    function choose(rail) {
      group.set(rail);
      plug.show(rail);
      if (entry.design.simpleValues(model)[unit.id] === rail) return;
      use(entry.design.applySimple(model, unit.id, rail));
      status.say(panel.moved(unit.label, panel.sockets.find(socket => socket.id === rail)));
    }
    return { unit, group, plug, box };
  });
  const unitRow = el('div', '', 'rack-units');
  unitRow.append(...units.map(item => item.box));

  // How ready the second controller is kept is the student's decision: nothing is chosen until they choose, even though
  // the design as found already keeps a warm spare, and the dial comes with a warm spare they chose.
  const chosen = () => ctx.getState().products.design.controlsChosen.includes('readiness');
  const readinessShown = () => (chosen() ? entry.design.controlValues(model).readiness : null);
  const readiness = radioGroup({
    name: id + '-readiness', legend: panel.readiness.legend, options: panel.readiness.options,
    value: readinessShown(), className: 'rack-readiness',
    onChange: value => {
      use(entry.design.applyControl(model, 'readiness', value), 'readiness');
      const { wait, watts } = measured(model);
      status.say(panel.readiness.kept(panel.readiness.options.find(option => option.id === value), wait, watts));
      showDial();
    },
  });

  const clamp = n => Math.min(range.max, Math.max(range.min, n));
  const dial = dialDrawing();
  const timeout = stepper({
    id: id + '-timeout', label: panel.timeout.label, min: range.min, max: range.max,
    value: clamp(entry.design.controlValues(model).timeout), format: panel.timeout.value,
    less: panel.timeout.less, more: panel.timeout.more, className: 'rack-timeout',
    onChange: ticks => {
      use(entry.design.applyControl(model, 'timeout', ticks), 'timeout');
      turnNeedle(ticks);
      const { wait, watts } = measured(model);
      const over = wait > panel.limitTicks ? ' ' + panel.timeout.overLimit(wait, panel.limitTicks) : '';
      status.say(panel.timeout.set(ticks, wait, watts) + over, over ? 'refused' : null);
    },
  });
  const dialBox = el('div', '', 'rack-dial-box');
  dialBox.append(dial, timeout.element);

  function turnNeedle(ticks) {
    // A runtime value: where the timeout sits on the dial.
    dial.style.setProperty('--needle', String((ticks - range.min) / (range.max - range.min)));
  }
  function showDial() {
    dialBox.hidden = !chosen() || entry.design.controlValues(model).readiness !== 'passive';
  }

  body.append(unitRow, readiness.element, dialBox);
  const instrumentArea = el('section', '', 'rack-instrument');
  instrumentArea.setAttribute('aria-label', entry.instrument.label);
  // After the status line, so what changed is read before the run it gives.
  root.append(instrumentArea);
  const instrument = ctx.mountInstrument?.(instrumentArea) ?? null;
  if (!instrument) instrumentArea.remove();

  // The Studio may move a controller too (its field, once revealed): the rack follows the saved design. The
  // design the rack itself applied comes back as an equal one, which changes nothing on the rack.
  const settingsOf = design => JSON.stringify([entry.design.simpleValues(design), entry.design.controlValues(design)]);
  function update() {
    instrument?.update?.();
    const saved = ctx.getState().products.design.model;
    if (!saved || saved === model) return;
    const moved = settingsOf(saved) !== settingsOf(model);
    model = saved;
    if (moved) sync();
  }
  function sync() {
    const hosts = entry.design.simpleValues(model);
    for (const { unit, group, plug } of units) {
      group.set(hosts[unit.id]);
      plug.show(hosts[unit.id]);
    }
    const values = entry.design.controlValues(model);
    readiness.set(readinessShown());
    if (values.timeout !== undefined) {
      timeout.set(clamp(values.timeout));
      turnNeedle(clamp(values.timeout));
    }
    showDial();
  }
  sync();
  return {
    update,
    focus: () => units[0].group.focus(),
    dispose() {
      instrument?.dispose?.();
      root.remove();
    },
  };
}

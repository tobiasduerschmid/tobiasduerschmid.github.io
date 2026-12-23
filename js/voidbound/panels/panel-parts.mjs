/**
 * The parts every ship panel is built from: a framed section with its title over a decorative faceplate, one status
 * line, radio groups, and a range with one-step buttons and its value in words. Panels are native controls; the
 * faceplate and any drawing beside a control are `aria-hidden` SVG whose look is css/voidbound-panels.css. No text is
 * typed here: every label comes from the exercise's panel table.
 */
const SVG = 'http://www.w3.org/2000/svg';
let panelCount = 0;

export function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function btn(label, onClick, className) {
  const control = el('button', label, className);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

export function svgEl(tag, attributes = {}, className) {
  const item = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, String(value));
  if (className) item.setAttribute('class', className);
  return item;
}

/** A decorative drawing: hidden from assistive technology and never focusable. */
export function drawing(viewBox, className, ...children) {
  const svg = svgEl('svg', { viewBox, 'aria-hidden': 'true', focusable: 'false' }, className);
  svg.append(...children);
  return svg;
}

// The faceplate: a bezel stretched behind the panel, and a screw at each corner drawn at its own size.
function faceplate() {
  const plate = drawing('0 0 100 100', 'ship-panel-plate',
    svgEl('rect', { x: .5, y: .5, width: 99, height: 99 }, 'plate-bezel'),
    svgEl('path', { d: 'M0 100l6-6h88l6 6' }, 'plate-kick'));
  // The plate stretches to whatever size the panel's controls give it.
  plate.setAttribute('preserveAspectRatio', 'none');
  const screws = ['top-start', 'top-end', 'bottom-start', 'bottom-end'].map(corner => {
    const screw = drawing('0 0 10 10', 'ship-panel-screw', svgEl('circle', { cx: 5, cy: 5, r: 4 }), svgEl('path', { d: 'M2.6 5h4.8' }));
    screw.dataset.corner = corner;
    return screw;
  });
  return [plate, ...screws];
}

/**
 * A panel inside `container`: `{ root, body, status, id }`. `status.say(text)` writes the one status line, and
 * says nothing when the text is unchanged, so each change is announced once.
 */
export function panelFrame(container, { title, kind }) {
  const id = 'ship-panel-' + ++panelCount;
  const root = el('section', '', 'ship-panel');
  root.dataset.panel = kind;
  root.setAttribute('aria-labelledby', id + '-title');
  const heading = el('h3', title, 'ship-panel-title');
  heading.id = id + '-title';
  const body = el('div', '', 'ship-panel-body');
  const line = el('p', '', 'ship-panel-status');
  line.setAttribute('role', 'status');
  root.append(...faceplate(), heading, body, line);
  container.append(root);
  const status = {
    say(text, tone) {
      if (line.textContent !== text) line.textContent = text;
      if (tone) line.dataset.tone = tone;
      else delete line.dataset.tone;
    },
    get text() { return line.textContent; },
    element: line,
  };
  return { root, body, status, id };
}

/** A radio group: `{ element, value(), set(id), focus() }`; `onChange(id)` hears each choice. */
export function radioGroup({ name, legend, options, value = null, onChange, className = '' }) {
  const set = el('fieldset', '', ('ship-panel-group ' + className).trim());
  set.append(el('legend', legend));
  const inputs = options.map(option => {
    const label = el('label', '', 'ship-panel-option');
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.value = option.id;
    input.checked = option.id === value;
    input.addEventListener('change', () => onChange?.(option.id));
    label.append(input, el('span', option.label));
    set.append(label);
    return input;
  });
  return {
    element: set,
    value: () => inputs.find(input => input.checked)?.value ?? null,
    set(id) { for (const input of inputs) input.checked = input.value === id; },
    focus() { (inputs.find(input => input.checked) ?? inputs[0]).focus(); },
  };
}

/**
 * A range with − and + buttons and its value in words beside it (`format(n)`, with the unit): `{ element, value(),
 * set(n), focus() }`. `onChange(n)` hears each change, from the slider, the arrow keys or the buttons.
 */
export function stepper({ id, label, min, max, value, format, less, more, onChange, className = '' }) {
  const wrap = el('div', '', ('ship-panel-stepper ' + className).trim());
  const name = el('label', label, 'ship-panel-stepper-label');
  name.htmlFor = id;
  const range = el('input');
  range.type = 'range';
  range.id = id;
  Object.assign(range, { min: String(min), max: String(max), step: '1', value: String(value) });
  // Not an <output>: its implicit status role would announce each step a second time beside the panel's status line.
  const shown = el('span', '', 'ship-panel-value');
  shown.setAttribute('aria-hidden', 'true');
  const minus = btn('−', () => nudge(-1), 'ship-panel-nudge');
  minus.setAttribute('aria-label', less);
  minus.setAttribute('aria-controls', id);
  const plus = btn('+', () => nudge(1), 'ship-panel-nudge');
  plus.setAttribute('aria-label', more);
  plus.setAttribute('aria-controls', id);
  const row = el('div', '', 'ship-panel-stepper-row');
  row.append(minus, range, plus, shown);
  wrap.append(name, row);

  const current = () => Number(range.value);
  function show() {
    const words = format(current());
    shown.textContent = words;
    range.setAttribute('aria-valuetext', words);
    // aria-disabled, not disabled: a button that disables itself under the keyboard would drop focus.
    minus.setAttribute('aria-disabled', String(current() <= min));
    plus.setAttribute('aria-disabled', String(current() >= max));
  }
  function nudge(step) {
    const next = Math.min(max, Math.max(min, current() + step));
    if (next === current()) return;
    range.value = String(next);
    show();
    onChange?.(next);
  }
  range.addEventListener('input', () => { show(); onChange?.(current()); });
  show();
  return {
    element: wrap,
    value: current,
    set(n) { range.value = String(n); show(); },
    focus: () => range.focus(),
  };
}

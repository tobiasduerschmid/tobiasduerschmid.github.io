const elapsedFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 6 });
const messageTypes = {
  arrival: { arrow: '->>', label: 'Workload arrival' },
  async: { arrow: '->>', label: 'Asynchronous message' },
  call: { arrow: '->', label: 'Call' },
  nonblockingCall: { arrow: '->>', label: 'Nonblocking call' },
  return: { arrow: '-->', label: 'Return' },
  output: { label: 'Unbound output' },
};
const usageId = '«workload»';
let rendererLoad;
let sequenceCount = 0;

function create(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function milliseconds(duration) {
  const value = duration !== 0 && Math.abs(duration) < 0.000001 ? duration.toExponential(3) : elapsedFormat.format(duration);
  return `${value} ms`;
}

function diagramLabel(value) {
  return value.replace(/\s+/g, ' ').replace(/"/g, '”');
}

/** Build the ArchUML source and text equivalent from the same tape in recorded order. */
export function projectExecutionSequence(sample, participants) {
  const devices = new Map();
  const lifelines = new Map();

  function endpoint(address) {
    if (address === null) return null;
    const separator = address.lastIndexOf('.');
    const instance = address.slice(0, separator);
    const port = address.slice(separator + 1);
    const participant = participants[instance];
    const { reference, type, host } = participant;
    if (!lifelines.has(instance)) {
      // Authored and qualified references contain identifier characters and path separators only.
      const id = reference.replace(/[^\w/.\-]/g, '·');
      const lifeline = { id, reference, type };
      if (!devices.has(host)) devices.set(host, []);
      devices.get(host).push(lifeline);
      lifelines.set(instance, lifeline);
    }
    return { id: lifelines.get(instance).id, address: `${reference}.${port}` };
  }

  const interactions = [];
  const rows = sample.messages.map(message => {
    const from = endpoint(message.from);
    const to = endpoint(message.to);
    const nonblockingCall = message.kind === 'call' && message.blocking === false;
    const { arrow, label } = messageTypes[nonblockingCall ? 'nonblockingCall' : message.kind];
    const elapsed = `+${milliseconds(message.timeMs - sample.startedAtMs)}`;
    const leg = Number.isFinite(message.sentAtMs) ? milliseconds(message.timeMs - message.sentAtMs) : null;
    const connection = message.connection?.replace(/^connector-instance:/, '');
    const description = [diagramLabel(message.event)];
    if (nonblockingCall) description.unshift(label);
    if (connection) description.push(`via ${diagramLabel(connection)}`);
    description.push(elapsed);
    if (leg !== null) description.push(`leg ${leg}`);
    const caption = description.join(' · ');
    interactions.push(to ? `${from?.id ?? usageId} ${arrow} ${to.id} : ${caption}` : `note over ${from.id}: ${label} · ${caption}`);
    return { event: message.event, label, from: from?.address ?? null, to: to?.address ?? null, elapsed, leg, connection };
  });

  const declarations = [];
  if (sample.messages.some(message => message.from === null)) declarations.push(`actor ${usageId}`);
  for (const [host, members] of devices) {
    declarations.push(`box "${diagramLabel(host)}" <<device>>`,
      ...members.map(({ id, type }) => `participant ${id}: ${diagramLabel(type)}`), 'end box');
  }
  return { source: ['@startuml', 'layout compact', 'layout wrap 220', 'layout shadows off',
    ...declarations, ...interactions, '@enduml'].join('\n'), rows, devices };
}

function sequenceRenderer() {
  if (window.UMLSequenceDiagram) return Promise.resolve(window.UMLSequenceDiagram);
  if (!rendererLoad) {
    const script = create('script');
    script.src = new URL('../ArchUML/uml-bundle.js', import.meta.url).href;
    rendererLoad = new Promise((resolve, reject) => {
      script.addEventListener('load', () => resolve(window.UMLSequenceDiagram), { once: true });
      script.addEventListener('error', reject, { once: true });
      document.head.append(script);
    }).catch(error => {
      script.remove();
      rendererLoad = undefined;
      throw error;
    });
  }
  return rendererLoad;
}

function sampleNavigator(samples, id, show) {
  const form = create('div', null, 'studio-sequence-navigation');
  const field = create('div', null, 'studio-sequence-picker');
  const label = create('label', 'Execution sample');
  const select = create('select');
  select.id = `${id}-sample`;
  label.htmlFor = select.id;
  for (const [index, sample] of samples.entries()) {
    const outcome = sample.failedAssertions?.length ? ' · Failed output check' : '';
    select.add(new Option(`${index + 1}. ${sample.request} (replication ${sample.replication})${outcome}`, index));
  }
  field.append(label, select);

  function button(label, step) {
    const control = create('button', step < 0 ? 'Previous' : 'Next');
    control.type = 'button';
    control.setAttribute('aria-label', label);
    control.addEventListener('click', () => {
      const index = select.selectedIndex + step;
      if (index >= 0 && index < samples.length) {
        select.selectedIndex = index;
        update();
      }
    });
    return control;
  }

  function update() {
    const index = select.selectedIndex;
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === samples.length - 1));
    show(index);
  }

  const previous = button('Previous execution', -1);
  const next = button('Next execution', 1);
  const actions = create('div', null, 'studio-sequence-actions');
  actions.append(previous, next);
  form.append(field, actions);
  select.addEventListener('change', update);
  update();
  return {
    form,
    select(index) {
      select.selectedIndex = index;
      update();
    },
  };
}

function messageTimeline(projected, messages, id, { messageLocation, showDiagramLocation }) {
  const { rows, devices } = projected;
  const timeline = create('div', null, 'studio-sequence-timeline');
  const heading = create('h4', 'Message timeline');
  heading.id = `${id}-timeline`;
  timeline.append(heading);
  if (devices.size) {
    const allocations = Array.from(devices, ([device, members]) =>
      `${device} — ${members.map(({ reference, type }) => `${reference}: ${type}`).join(', ')}`);
    timeline.append(create('p', `Device lanes — ${allocations.join(' · ')}`, 'studio-sequence-note'));
  }
  if (!rows.length) {
    timeline.append(create('p', 'This execution has no retained messages.'));
    return timeline;
  }

  const list = create('ol');
  list.setAttribute('aria-labelledby', heading.id);
  for (const [index, { event, label, from, to, elapsed, leg, connection }] of rows.entries()) {
    const item = create('li');
    const summary = create('p');
    summary.append(create('strong', elapsed), ` · ${label} · ${event}`);
    const path = [to ? `${from ?? 'External workload'} → ${to}` : `${from} emitted the event without a modeled receiver.`];
    if (leg !== null) path.push(`leg ${leg}`);
    if (connection) path.push(`via ${connection}`);
    item.append(summary, create('p', path.join(' · ')));
    const location = showDiagramLocation && messageLocation?.(messages[index]);
    if (location) {
      const action = create('button', 'Show on diagram');
      action.type = 'button';
      action.setAttribute('aria-label', `Show on diagram for ${from ?? 'External workload'} to ${to}`);
      action.addEventListener('click', () => showDiagramLocation(location, { returnTo: action }));
      item.append(action);
    }
    list.append(item);
  }
  timeline.append(list);
  return timeline;
}

function sequenceDrawing(projected, sample, id) {
  const figure = create('figure', null, 'studio-sequence-figure');
  const legend = create('figcaption', 'Time labels are relative to workload arrival. Leg time runs from emission to handoff and can include connector and network waiting. An unbound output appears as a note over its sender. The event trace shows admission and processing.', 'studio-sequence-note');
  legend.id = `${id}-legend`;
  const diagram = create('div', null, 'studio-sequence-drawing');
  diagram.setAttribute('role', 'region');
  diagram.setAttribute('aria-label', 'Recorded sequence diagram');
  diagram.dataset.umlFit = 'off';
  diagram.append(create('p', 'Loading sequence diagram…', 'studio-sequence-note'));
  figure.append(legend, diagram);
  sequenceRenderer().then(renderer => {
    if (!figure.isConnected) return;
    renderer.render(diagram, projected.source);
    window.UMLShared.applySvgAccessibility(diagram, 'sequence', projected.source,
      `Recorded sequence for ${sample.request}, replication ${sample.replication}. The message timeline follows.`);
    diagram.querySelector('svg').setAttribute('aria-describedby', legend.id);
  }).catch(() => {
    if (figure.isConnected) diagram.replaceChildren(create('p', 'The diagram could not load. The message timeline is available.'));
  });
  return figure;
}

export function renderExecutionSequences(evidence, seed, context = {}) {
  const { samples, participants, truncated } = evidence;
  const id = `studio-sequences-${++sequenceCount}`;
  const section = create('section', null, 'studio-sequences');
  const heading = create('h3', 'Execution sequences');
  heading.id = id;
  section.setAttribute('aria-labelledby', id);
  section.append(heading);
  if (!samples.length) {
    section.append(create('p', 'No execution samples were retained for this run.'));
    return { section, workloadExecutions: new Map() };
  }

  section.append(create('p', `Inspect one recorded execution at a time. Seed ${seed}.`, 'studio-sequence-note'));
  if (truncated) section.append(create('p', 'The run retained a limited set of executions. Additional workload arrivals are omitted here.', 'studio-sequence-note'));
  const status = create('p', null, 'studio-sequence-status');
  status.setAttribute('role', 'status');
  const result = create('div');

  function show(index) {
    const sample = samples[index];
    const projected = projectExecutionSequence(sample, participants);
    status.textContent = `Execution ${index + 1} of ${samples.length} · Workload ${sample.workloadId} · Request ${sample.request} · Replication ${sample.replication} · Started at ${milliseconds(sample.startedAtMs)}`;
    const items = [];
    const failures = sample.failedAssertions?.length ?? 0;
    if (failures) items.push(create('p', `This request failed ${failures} output ${failures === 1 ? 'check' : 'checks'}.`, 'studio-sequence-note'));
    if (sample.truncated) items.push(create('p', 'This execution has more messages than the run retained.', 'studio-sequence-note'));
    if (projected.rows.length) items.push(sequenceDrawing(projected, sample, id));
    items.push(messageTimeline(projected, sample.messages, id, context));
    result.replaceChildren(...items);
  }

  const navigator = samples.length > 1 ? sampleNavigator(samples, id, show) : null;
  if (navigator) section.append(navigator.form);
  else show(0);
  section.append(status, result);

  const preferred = new Map();
  for (const [index, sample] of samples.entries()) {
    const current = preferred.get(sample.workloadId);
    if (current === undefined || (sample.failedAssertions?.length && !samples[current].failedAssertions?.length)) {
      preferred.set(sample.workloadId, index);
    }
  }
  heading.tabIndex = -1;
  const workloadExecutions = new Map([...preferred].map(([workload, index]) => [workload, () => {
    navigator?.select(index);
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'center' });
  }]));
  return { section, workloadExecutions };
}

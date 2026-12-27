import { isNetworkPort, isSitePort } from './diagram-network.mjs';

const svgNamespace = 'http://www.w3.org/2000/svg';
let nextDiagram = 0;

export function diagramEndpointKey(endpoint) {
  return JSON.stringify([endpoint.node, endpoint.port ?? null]);
}

export function diagramButton(document, className, text, name = text) {
  const control = document.createElement('button');
  control.type = 'button';
  if (className) control.className = className;
  control.textContent = text;
  if (name !== text) control.setAttribute('aria-label', name);
  return control;
}

function svgElement(document, name, attributes) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

export function diagramLayers(document) {
  const stage = document.createElement('div');
  stage.className = 'studio-diagram-stage';
  const svgLayer = { 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' };
  const links = svgElement(document, 'svg', { ...svgLayer, class: 'studio-diagram-links' });
  const markerId = `studio-diagram-arrow-${++nextDiagram}`;
  const definitions = svgElement(document, 'defs', {});
  const marker = svgElement(document, 'marker', {
    id: markerId, viewBox: '0 0 8 8', markerWidth: '8', markerHeight: '8',
    markerUnits: 'userSpaceOnUse', refX: '8', refY: '4', orient: 'auto-start-reverse',
  });
  marker.append(svgElement(document, 'path', { class: 'studio-diagram-arrow', d: 'M1 1 L8 4 L1 7' }));
  // UML's generalization: a hollow triangle at the parent, filled with the paper so the line stops at its base.
  const generalizationId = `studio-diagram-generalization-${nextDiagram}`;
  const generalization = svgElement(document, 'marker', {
    id: generalizationId, viewBox: '0 0 16 16', markerWidth: '16', markerHeight: '16',
    markerUnits: 'userSpaceOnUse', refX: '15', refY: '8', orient: 'auto',
  });
  generalization.append(svgElement(document, 'path', { class: 'studio-diagram-generalization', d: 'M1 1 L15 8 L1 15 Z' }));
  definitions.append(marker, generalization);
  const boundary = svgElement(document, 'g', { visibility: 'hidden' });
  const boundaryFrame = svgElement(document, 'rect', { class: 'studio-uml-structure-frame' });
  const boundaryTitle = svgElement(document, 'text', { class: 'studio-uml-structure-title' });
  boundaryTitle.textContent = 'Internal structure';
  boundary.append(boundaryFrame, boundaryTitle);
  const routes = svgElement(document, 'g', {});
  const preview = svgElement(document, 'path', { class: 'studio-diagram-preview', 'marker-end': `url(#${markerId})` });
  const guides = svgElement(document, 'svg', { ...svgLayer, class: 'studio-diagram-guides' });
  const placement = svgElement(document, 'path', { class: 'studio-diagram-preview studio-diagram-placement-preview' });
  // Lines run under the cards. Their arrowheads are drawn over them, so the port a line enters never covers its arrow.
  const heads = svgElement(document, 'g', {});
  guides.append(heads, placement);
  links.append(definitions, boundary, routes, preview);
  const edgeControls = document.createElement('div');
  edgeControls.className = 'studio-diagram-edge-controls';
  const nodes = document.createElement('div');
  nodes.className = 'studio-diagram-nodes';
  stage.append(nodes, edgeControls);
  const idPrefix = `studio-diagram-${nextDiagram}`;
  const markerIds = { arrow: markerId, generalization: generalizationId };
  return { stage, links, boundary, boundaryFrame, boundaryTitle, routes, heads, preview, guides, placement, edgeControls, nodes, markerId, markerIds, idPrefix };
}

function textSpan(document, className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

const proposalMarkers = { added: ['+', 'Added'], removed: ['−', 'Removed'], changed: ['~', 'Changed'] };

function markProposalItem(container, label, change, { compact = false } = {}) {
  if (!change) return;
  const [symbol, word] = proposalMarkers[change];
  container.dataset.proposalChange = change;
  const badge = textSpan(container.ownerDocument, 'studio-proposal-mark', compact ? symbol : symbol + ' ' + word);
  // A static label has no naming role; let the badge's visible word speak there.
  if (label.tagName === 'BUTTON' || label.hasAttribute('role')) {
    const name = label.getAttribute('aria-label') ?? label.textContent;
    label.setAttribute('aria-label', name ? name + ' — ' + word : word);
    badge.setAttribute('aria-hidden', 'true');
  }
  container.append(badge);
}

/** Set the marker after the surface has written the label for an internal allocation. */
export function markProposalEdge({ edge, route, head, control }) {
  if (!edge.proposalChange) return;
  route.dataset.proposalChange = edge.proposalChange;
  head?.classList.add('is-changed');
  markProposalItem(control, control, edge.proposalChange);
}

function componentGlyph(document) {
  const icon = svgElement(document, 'svg', { viewBox: '0 0 24 21', class: 'studio-uml-component-glyph', 'aria-hidden': 'true', focusable: 'false' });
  icon.append(
    svgElement(document, 'rect', { x: '7', y: '2', width: '15', height: '17' }),
    svgElement(document, 'rect', { x: '2', y: '6', width: '8', height: '3' }),
    svgElement(document, 'rect', { x: '2', y: '12', width: '8', height: '3' }),
  );
  return icon;
}

/** A decorative line icon of one path, drawn in the current color. */
export function diagramIcon(document, path, className = 'studio-uml-palette-glyph') {
  const icon = svgElement(document, 'svg', { viewBox: '0 0 24 21', class: className, 'aria-hidden': 'true', focusable: 'false' });
  icon.append(svgElement(document, 'path', { d: path }));
  return icon;
}

const palettePaths = {
  assembly: 'M2 7h8l3 3h9v9H2z M2 7V4h9l3 3h8v3',
  connector: 'M3 10h5m8 0h5 M8 7h8v6H8z',
  // A catalog connector is drawn as a «connector» box with a role on each side.
  'connector-kind': 'M3 10h5m8 0h5 M8 7h8v6H8z',
  host: 'M3 6h15v12H3z M3 6l4-4h14v12l-3 4 M18 6l3-4',
  'host-role': 'M3 6h15v12H3z M3 6l4-4h14v12l-3 4 M18 6l3-4',
  input: 'M14 4h8v12h-8z M2 10h12m-4-4 4 4-4 4',
  output: 'M2 4h8v12H2z m8-6h12m-4-4 4 4-4 4',
  state: 'M6 5h12a5 5 0 0 1 0 10H6a5 5 0 0 1 0-10z',
  workload: 'M2 10h5l3-6 4 12 3-6h5',
};

export function diagramTool(document, item) {
  const button = diagramButton(document, 'studio-diagram-tool', item.label, `Add ${item.label}`);
  button.dataset.diagramTool = item.id;
  button.disabled = Boolean(item.disabled);
  // A tool unavailable for a stated reason says why, to assistive technology and as a tooltip.
  if (typeof item.disabled === 'string') {
    button.setAttribute('aria-description', item.disabled);
    button.title = item.disabled;
  }
  // A tool's note, such as what a watchdog kind does or that a declared style allows it, is its description; inside a
  // menu the note is shown beside it instead.
  if (item.note && !item.menu) {
    button.setAttribute('aria-description', item.note);
    button.title = item.note;
  }
  const kind = item.id.split(':')[0];
  if (kind === 'component' || kind === 'component-kind' || kind === 'type') {
    button.prepend(componentGlyph(document));
  } else {
    button.prepend(diagramIcon(document, palettePaths[kind] ?? 'M3 4h18v12H3z M7 8h10M7 12h7'));
  }
  return button;
}

/**
 * A palette choice rather than a tool, such as New connectors: a labeled select with grouped options. The surface
 * reports changes; the host keeps the chosen value.
 */
export function diagramToolChoice(document, item, value) {
  const field = document.createElement('label');
  field.className = 'studio-palette-choice';
  const select = document.createElement('select');
  select.setAttribute('aria-label', item.label);
  select.dataset.diagramChoice = item.id;
  const groups = new Map();
  for (const choice of item.choices) {
    if (!groups.has(choice.group)) {
      const group = document.createElement('optgroup');
      group.label = choice.group;
      groups.set(choice.group, group);
    }
    groups.get(choice.group).append(new Option(choice.label, choice.value, false, choice.value === value));
  }
  select.append(...groups.values());
  field.append(textSpan(document, 'studio-palette-choice-label', item.label), select);
  return field;
}

function diagramPort(document, node, port) {
  const direction = port.direction === 'input' ? 'In' : 'Out';
  const phase = port.phase ? `${port.phase[0].toUpperCase()}${port.phase.slice(1)}` : '';
  const metadata = port.event ? [direction, phase, port.event].filter(Boolean).join(' · ') : '';
  const visibleLabel = metadata ? `${port.label} ${metadata},` : port.label;
  const name = `${visibleLabel} ${port.direction} on ${node.label}`;
  const control = diagramButton(document, 'studio-diagram-port', port.label, name);
  control.dataset.direction = port.direction;
  control.dataset.diagramPort = diagramEndpointKey({ node: node.id, port: port.id });
  if (port.editOnly) control.classList.add('studio-diagram-edit-port');
  // Availability draws the work's ports without their names and types; the name above still says them.
  if (port.quiet) control.classList.add('is-quiet');
  if (port.availability) control.classList.add('is-availability');
  const indicator = textSpan(document, 'studio-diagram-port-state', '');
  indicator.setAttribute('aria-hidden', 'true');
  const extend = textSpan(document, 'studio-uml-extend', '+');
  extend.setAttribute('aria-hidden', 'true');
  control.replaceChildren(indicator, extend, textSpan(document, 'studio-diagram-port-name', port.label));
  let pin;
  if (metadata) control.append(document.createTextNode(' '), textSpan(document, 'studio-diagram-port-event', metadata));
  const eventPin = metadata && ['component', 'action', 'boundary-port', 'named-connector'].includes(node.notation);
  if (eventPin || isNetworkPort(port.id) || isSitePort(port.id)) {
    pin = textSpan(document, 'studio-uml-pin', '');
    pin.setAttribute('aria-hidden', 'true');
    control.append(pin);
  }
  markProposalItem(control, control, port.proposalChange, { compact: true });
  return { port, control, indicator, pin };
}

/** A port drawn for display only, as on a type's card: `id : Event` with its pin, and no handle to connect from. */
function displayPort(document, port) {
  const row = textSpan(document, 'studio-diagram-port is-display', '');
  row.dataset.direction = port.direction;
  row.append(textSpan(document, 'studio-diagram-port-name', port.label));
  if (port.event) row.append(textSpan(document, 'studio-diagram-port-event', ` : ${port.event}`));
  row.append(textSpan(document, 'studio-uml-pin', ''));
  markProposalItem(row, row, port.proposalChange, { compact: true });
  return { port, element: row };
}

/** A card's ports beneath its title: inputs in the left column, outputs in the right, each in its own order. */
function portColumns(document, entries) {
  const group = document.createElement('div');
  group.className = 'studio-diagram-ports';
  for (const direction of ['input', 'output']) {
    const column = document.createElement('div');
    column.className = 'studio-diagram-port-column';
    column.dataset.direction = direction;
    column.append(...entries.filter(item => item.port.direction === direction).map(item => item.element));
    group.append(column);
  }
  return group;
}

/**
 * The rules and the use of a type's card, under a divider. Like the display-only ports, the lines are read once, through
 * the title's description, so the card's name stays its visible title (WCAG 2.5.3).
 */
function typeCardRules(document, node) {
  const rules = document.createElement('div');
  rules.className = 'studio-uml-type-rules';
  rules.append(...node.rules.map(line => textSpan(document, 'studio-uml-type-rule', line)),
    textSpan(document, 'studio-uml-type-use', node.use));
  return rules;
}

/**
 * What a type's card says of its responsibilities, as on a CRC card, between its kind line and its ports: the purpose,
 * one line per responsibility led by its kind word in a column of its own, `+ N more`, and the types it works with.
 * Display-only like the rules: it is read once, through the title's description.
 */
function typeCardResponsibilities(document, { purpose, lines, more, collaborators }) {
  const block = document.createElement('div');
  block.className = 'studio-uml-type-crc';
  if (purpose) block.append(textSpan(document, 'studio-uml-type-purpose', purpose));
  if (lines.length) {
    const duties = document.createElement('div');
    duties.className = 'studio-uml-type-duties';
    for (const { kind, text } of lines) {
      duties.append(textSpan(document, 'studio-uml-type-duty-kind', kind), textSpan(document, 'studio-uml-type-duty', text));
    }
    block.append(duties);
  }
  if (more) block.append(textSpan(document, 'studio-uml-type-more', `+ ${more} more`));
  if (collaborators.length) {
    const partners = textSpan(document, 'studio-uml-type-partners', '');
    partners.append(textSpan(document, 'studio-uml-type-duty-kind', 'Works with'), ` ${collaborators.join(', ')}`);
    block.append(partners);
  }
  return block;
}

/** An element id for `part` of the node, unique per diagram (`idPrefix`) and stable across redraws. */
const nodePartId = (idPrefix, node, part) => `${idPrefix}-${node.id.replace(/[^A-Za-z0-9_-]/g, '-')}-${part}`;

/**
 * A card for `node`. `idPrefix` (from diagramLayers) keeps the ids of cards apart when two diagrams show the same
 * view, as the proposal review does beside the canvas.
 */
export function diagramNode(document, node, { idPrefix = 'studio-diagram' } = {}) {
  const card = document.createElement('div');
  card.className = 'studio-diagram-node';
  card.dataset.diagramNode = node.id;
  card.dataset.kind = node.kind;
  if (node.availability) card.classList.add('is-availability');
  // A stage's own kind of card (a pipeline's, pipeline-graph.mjs), styled in its own module.
  if (node.cardClass) card.classList.add(...node.cardClass.split(' '));
  if (node.notation) card.dataset.notation = node.notation;
  if (node.eventDirection) card.dataset.eventDirection = node.eventDirection;
  if (node.notation === 'initial') {
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', node.label);
  }
  const label = node.readOnly
    ? textSpan(document, 'studio-diagram-node-label studio-uml-static-label', node.label)
    : diagramButton(document, 'studio-diagram-node-label', node.label);
  // A card whose name is not shown yet (a pipeline stage's `unnamed`): the name keeps its room, hidden, and the control
  // says what it is instead.
  if (node.labelName && !node.readOnly) {
    label.replaceChildren(textSpan(document, 'studio-diagram-node-label-hidden', node.label));
    label.firstChild.setAttribute('aria-hidden', 'true');
    label.setAttribute('aria-label', node.labelName);
  }
  if (!node.readOnly) label.dataset.diagramSelectNode = node.id;
  const header = document.createElement('div');
  header.className = 'studio-diagram-node-header';
  const occurrence = node.kind === 'connector-instance'
    || (node.notation === 'component' && (node.kind === 'instance' || 'definition' in node.record));
  let dot;
  if (node.notation === 'initial') {
    dot = textSpan(document, 'studio-uml-start-dot', '');
    dot.setAttribute('aria-hidden', 'true');
    header.append(dot);
  } else if (occurrence) {
    const identity = document.createElement('div');
    identity.className = node.role ? 'studio-uml-instance-title studio-uml-role-title' : 'studio-uml-instance-title';
    // The colon is drawn at the end of the name (CSS, hidden from screen readers), so a long name never leaves it on a
    // line of its own; screen readers hear it from the hidden text here, as "name : Type".
    const classifier = textSpan(document, 'studio-uml-classifier', '');
    classifier.append(textSpan(document, 'studio-uml-classifier-colon', ' : '), node.detail);
    identity.append(label, classifier);
    header.append(identity);
  } else {
    header.append(label);
  }
  if (node.open) {
    const content = node.openLabel ?? ({ behavior: 'behavior', topology: 'assembly' })[node.open.kind] ?? 'details';
    const open = diagramButton(document, 'studio-diagram-open', 'Open', node.openName ?? `Open ${node.label} ${content}`);
    open.dataset.diagramOpen = node.id;
    if (node.notation === 'component') {
      open.classList.add('studio-diagram-open-definition');
      open.dataset.noTooltip = '';
      open.title = open.getAttribute('aria-label');
      const indicator = textSpan(document, 'studio-diagram-open-indicator', node.openIndicator ?? '↗');
      indicator.setAttribute('aria-hidden', 'true');
      open.replaceChildren(componentGlyph(document), indicator);
    }
    header.append(open);
  } else if (node.notation === 'component') {
    header.append(componentGlyph(document));
  }
  card.append(header);
  if (['device', 'host-role'].includes(node.notation)) {
    card.prepend(textSpan(document, 'studio-uml-device-kind', node.notation === 'host-role' ? '«node role»' : '«device»'));
  }
  // Roles from a declared style are stereotypes: one «a, b» pair, beside the connector keyword on a connector box.
  const roles = node.stereotypes ?? [];
  if (node.notation === 'named-connector') {
    const keyword = node.kind === 'connector-type' ? 'connector type' : 'connector';
    card.prepend(textSpan(document, 'studio-uml-connector-kind', `«${[keyword, ...roles].join(', ')}»`));
    if (node.protocol) card.append(textSpan(document, 'studio-diagram-node-detail', node.protocol));
    if (node.tags) card.append(textSpan(document, 'studio-diagram-node-detail studio-uml-tags', node.tags.join(', ')));
  }
  if (node.stereotype) card.prepend(textSpan(document, 'studio-uml-stereotype', node.stereotype));
  // A role line on a component card is display-only height that the layout keeps clear of the cards below.
  let styleRole;
  if (roles.length && node.notation !== 'named-connector') {
    styleRole = textSpan(document, 'studio-uml-stereotype studio-uml-style-role', `«${roles.join(', ')}»`);
    card.prepend(styleRole);
  }
  if (node.detail && !occurrence) card.append(textSpan(document, 'studio-diagram-node-detail', node.detail));
  // A stage's second line on a card (a pipeline's note, such as a Match's window), after its name.
  if (node.note) header.after(textSpan(document, 'studio-diagram-node-detail studio-pipeline-note', node.note));
  // A connector's tray on a stage (pipeline-connectors.mjs): one cell per place it holds; the run fills them.
  if (node.tray) {
    const cells = document.createElement('span');
    cells.className = 'studio-stage-cells';
    cells.setAttribute('aria-hidden', 'true');
    cells.dataset.capacity = String(node.tray.capacity);
    for (let index = 0; index < node.tray.capacity; index += 1) cells.append(textSpan(document, 'studio-stage-cell', ''));
    (card.querySelector('.studio-pipeline-note') ?? header).after(cells);
    // How many a full queue lost so far: on the tray's name line, so the tray keeps its height as the count appears.
    header.append(textSpan(document, 'studio-stage-tray-status', ''));
  }
  // A line a run's state is written on (pipeline-run-state.mjs), kept whether it holds words or not.
  if (node.stateLine) card.append(textSpan(document, 'studio-stage-state', ''));
  if (node.carrying) card.append(textSpan(document, 'studio-stage-carrying', ''));
  if (node.connector) card.dataset.connector = node.connector;
  if (node.receiver) card.dataset.receiver = node.receiver;
  if (node.front) card.dataset.front = node.front;
  if (node.quietProblems) card.dataset.quietProblems = 'true';
  // The most ports on one side of a stage's card: the card is tall enough for each on the straight part of its edge.
  if (node.portRows > 1) card.dataset.portRows = String(node.portRows);
  // A component's tagged values, such as a watchdog's interval and timeout, under its title as on a connector box. As on
  // a line, the name stays the visible title (WCAG 2.5.3) and the values are read once, as the title's description.
  let tagLine;
  if (node.tags && node.notation === 'component') {
    tagLine = textSpan(document, 'studio-diagram-node-detail studio-uml-tags', node.tags.join(', '));
    tagLine.setAttribute('aria-hidden', 'true');
    header.after(tagLine);
    if (label.tagName === 'BUTTON') label.setAttribute('aria-description', node.tags.join(', '));
  }

  const ports = (node.ports ?? []).filter(port => !port.display).map(port => diagramPort(document, node, port));
  if (ports.length) card.append(portColumns(document, ports.map(item => ({ port: item.port, element: item.control }))));
  // A type's card: its responsibilities, its ports for display, its rules and its use, all display-only height (see the
  // annotations below).
  const shown = (node.ports ?? []).filter(port => port.display).map(port => displayPort(document, port));
  const typeLines = [];
  if (node.responsibilities) typeLines.push(typeCardResponsibilities(document, node.responsibilities));
  if (shown.length) typeLines.push(portColumns(document, shown));
  if (node.rules) typeLines.push(typeCardRules(document, node));
  if (typeLines.length) {
    for (const line of typeLines) line.setAttribute('aria-hidden', 'true');
    card.append(...typeLines);
  }
  // A type card's responsibilities, ports, rules and use as one text, kept in the card for every screen reader through aria-describedby.
  if (node.description && label.tagName === 'BUTTON') {
    const description = textSpan(document, 'sr-only', node.description);
    description.id = nodePartId(idPrefix, node, 'description');
    card.append(description);
    label.dataset.describedBy = description.id;
    label.setAttribute('aria-describedby', description.id);
  }
  const compartment = document.createElement('div');
  compartment.className = 'studio-uml-compartment';
  card.append(compartment);
  // Display-only lines that make a card taller than where it was placed; the layout keeps them clear of the cards below.
  markProposalItem(card, node.notation === 'initial' ? card : label, node.proposalChange);
  const annotations = [styleRole, tagLine, ...typeLines].filter(Boolean);
  return { node, card, label, ports, compartment, dot, annotations };
}

/** A line, its arrowheads, its hit area and its caption control. `markerIds` names the triangle of a `generalization`. */
export function diagramEdge(document, markerIds, edge, name) {
  const route = svgElement(document, 'path', { class: 'studio-diagram-route', 'data-kind': edge.kind });
  if (edge.notation) route.dataset.notation = edge.notation;
  // A pipeline stage's line into or out of a data store (pipeline-graph.mjs): drawn as writing or reading.
  if (edge.lineRole) route.dataset.lineRole = edge.lineRole;
  if (edge.presentation) route.dataset.presentation = edge.presentation;
  // A generalization ends in its triangle. Every other line ends in open arrowheads: a shape of its own over the cards,
  // with the classes its colour depends on. What a line is stays marked on the line alone.
  const generalization = edge.notation === 'generalization';
  if (generalization) route.setAttribute('marker-end', `url(#${markerIds.generalization})`);
  const head = generalization ? null : svgElement(document, 'path', { class: 'studio-diagram-head' });
  head?.classList.toggle('is-context', edge.presentation === 'context');
  for (const shape of [route, head].filter(Boolean)) {
    // Availability draws the work's lines quietly, so its watchdog lines stand out.
    if (edge.muted) shape.classList.add('is-muted');
    if (edge.availability) shape.classList.add('is-availability');
  }
  const hit = svgElement(document, 'path', { class: 'studio-diagram-route-hit', 'data-diagram-edge': edge.readOnly ? '' : edge.id });
  const control = edge.readOnly
    ? textSpan(document, 'studio-diagram-edge studio-uml-static-label', edge.label)
    : diagramButton(document, 'studio-diagram-edge', edge.label, name);
  if (!edge.readOnly) control.replaceChildren(textSpan(document, 'studio-diagram-edge-caption', edge.label));
  // A connector's caption is a stereotype (CSS draws the guillemets) followed by its tagged values in braces.
  if (edge.tags && !edge.readOnly) {
    const tags = textSpan(document, 'studio-diagram-edge-tags', edge.tags.join(', '));
    // The name stays the connector type and its two ends, which contains the visible type (WCAG 2.5.3).
    // The tagged values are read out once, through the description set below.
    tags.setAttribute('aria-hidden', 'true');
    control.append(tags);
  }
  control.dataset.diagramEdge = edge.id;
  control.dataset.kind = edge.kind;
  if (edge.muted) control.classList.add('is-muted');
  if (edge.availability) control.classList.add('is-availability');
  if (edge.notation) control.dataset.notation = edge.notation;
  const description = [edge.detail, edge.tags?.join(', ')].filter(Boolean).join('. ');
  if (description) control.setAttribute('aria-description', description);
  const grips = new Map((edge.rewire ?? []).map(end => {
    const role = end === 'from' ? 'source' : 'destination';
    const label = `Move ${role}`;
    const grip = diagramButton(document, 'studio-diagram-rewire-grip', '', label);
    // A connection's ends are its two roles; the selected line names them where they attach.
    if (edge.kind === 'connection') grip.append(textSpan(document, 'studio-diagram-grip-role', role));
    grip.hidden = true;
    grip.dataset.diagramRewire = end;
    grip.dataset.diagramGrip = JSON.stringify([edge.id, end]);
    grip.dataset.noTooltip = '';
    grip.title = label;
    grip.setAttribute('aria-pressed', 'false');
    return [end, grip];
  }));
  return { edge, route, head, hit, control, grips };
}

/**
 * The overlay rows at the end of a card: plain text, or a button when the row opens its element in another
 * view. Links carry `data-diagram-link` = `{node id}#{row index}`; the surface resolves it to the row's target.
 */
export function diagramOverlay(document, node, rows) {
  if (!rows?.length) return null;
  const overlay = document.createElement('div');
  overlay.className = 'studio-diagram-overlay';
  overlay.setAttribute('role', 'group');
  overlay.setAttribute('aria-label', `Overlays on ${node.label}`);
  rows.forEach((row, index) => {
    let item;
    if (row.pending) {
      // An update is on its way: the old text keeps the row's size, unseen and unread; the placeholder takes its place.
      item = textSpan(document, 'studio-diagram-overlay-row is-pending', '');
      const held = textSpan(document, 'studio-diagram-overlay-held', row.text);
      held.setAttribute('aria-hidden', 'true');
      item.append(held, textSpan(document, 'studio-diagram-overlay-placeholder', 'Updating…'));
    } else if (row.target) {
      item = diagramButton(document, 'studio-diagram-overlay-row studio-diagram-overlay-link', row.text, `${row.text}: ${row.action}`);
      item.dataset.diagramLink = `${node.id}#${index}`;
    } else {
      item = textSpan(document, 'studio-diagram-overlay-row', row.text);
    }
    item.dataset.overlay = row.kind;
    overlay.append(item);
  });
  return overlay;
}

import { isNetworkPort } from './diagram-network.mjs';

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
  definitions.append(marker);
  const boundary = svgElement(document, 'g', { visibility: 'hidden' });
  const boundaryFrame = svgElement(document, 'rect', { class: 'studio-uml-structure-frame' });
  const boundaryTitle = svgElement(document, 'text', { class: 'studio-uml-structure-title' });
  boundaryTitle.textContent = 'Internal structure';
  boundary.append(boundaryFrame, boundaryTitle);
  const routes = svgElement(document, 'g', {});
  const preview = svgElement(document, 'path', { class: 'studio-diagram-preview', 'marker-end': `url(#${markerId})` });
  const guides = svgElement(document, 'svg', { ...svgLayer, class: 'studio-diagram-guides' });
  const placement = svgElement(document, 'path', { class: 'studio-diagram-preview studio-diagram-placement-preview' });
  guides.append(placement);
  links.append(definitions, boundary, routes, preview);
  const edgeControls = document.createElement('div');
  edgeControls.className = 'studio-diagram-edge-controls';
  const nodes = document.createElement('div');
  nodes.className = 'studio-diagram-nodes';
  stage.append(nodes, edgeControls);
  return { stage, links, boundary, boundaryFrame, boundaryTitle, routes, preview, guides, placement, edgeControls, nodes, markerId };
}

function textSpan(document, className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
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

const palettePaths = {
  assembly: 'M2 7h8l3 3h9v9H2z M2 7V4h9l3 3h8v3',
  connector: 'M3 10h5m8 0h5 M8 7h8v6H8z',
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
  const kind = item.id.split(':')[0];
  if (kind === 'component' || kind === 'type') {
    button.prepend(componentGlyph(document));
  } else {
    const icon = svgElement(document, 'svg', { viewBox: '0 0 24 21', class: 'studio-uml-palette-glyph',
      'aria-hidden': 'true', focusable: 'false' });
    icon.append(svgElement(document, 'path', { d: palettePaths[kind] ?? 'M3 4h18v12H3z M7 8h10M7 12h7' }));
    button.prepend(icon);
  }
  return button;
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
  const indicator = textSpan(document, 'studio-diagram-port-state', '');
  indicator.setAttribute('aria-hidden', 'true');
  const extend = textSpan(document, 'studio-uml-extend', '+');
  extend.setAttribute('aria-hidden', 'true');
  control.replaceChildren(indicator, extend, textSpan(document, 'studio-diagram-port-name', port.label));
  let pin;
  if (metadata) control.append(document.createTextNode(' '), textSpan(document, 'studio-diagram-port-event', metadata));
  const eventPin = metadata && ['component', 'action', 'boundary-port', 'named-connector'].includes(node.notation);
  if (eventPin || isNetworkPort(port.id)) {
    pin = textSpan(document, 'studio-uml-pin', '');
    pin.setAttribute('aria-hidden', 'true');
    control.append(pin);
  }
  return { port, control, indicator, pin };
}

export function diagramNode(document, node) {
  const card = document.createElement('div');
  card.className = 'studio-diagram-node';
  card.dataset.diagramNode = node.id;
  card.dataset.kind = node.kind;
  if (node.notation) card.dataset.notation = node.notation;
  if (node.eventDirection) card.dataset.eventDirection = node.eventDirection;
  if (node.notation === 'initial') {
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', node.label);
  }
  const label = node.readOnly
    ? textSpan(document, 'studio-diagram-node-label studio-uml-static-label', node.label)
    : diagramButton(document, 'studio-diagram-node-label', node.label);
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
    identity.append(label, textSpan(document, 'studio-uml-classifier', ` : ${node.detail}`));
    header.append(identity);
  } else {
    header.append(label);
  }
  if (node.open) {
    const content = node.openLabel ?? ({ behavior: 'behavior', topology: 'assembly' })[node.open.kind] ?? 'details';
    const open = diagramButton(document, 'studio-diagram-open', 'Open', `Open ${node.label} ${content}`);
    open.dataset.diagramOpen = node.id;
    if (node.notation === 'component') {
      open.classList.add('studio-diagram-open-definition');
      open.dataset.noTooltip = '';
      open.title = open.getAttribute('aria-label');
      const indicator = textSpan(document, 'studio-diagram-open-indicator', '↗');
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
  if (node.notation === 'named-connector') {
    card.prepend(textSpan(document, 'studio-uml-connector-kind', node.kind === 'connector-type' ? '«connector type»' : '«connector»'));
    if (node.protocol) card.append(textSpan(document, 'studio-diagram-node-detail', node.protocol));
  }
  if (node.detail && !occurrence) card.append(textSpan(document, 'studio-diagram-node-detail', node.detail));

  const ports = (node.ports ?? []).map(port => diagramPort(document, node, port));
  if (ports.length) {
    const portGroup = document.createElement('div');
    portGroup.className = 'studio-diagram-ports';
    for (const direction of ['input', 'output']) {
      const column = document.createElement('div');
      column.className = 'studio-diagram-port-column';
      column.dataset.direction = direction;
      column.append(...ports.filter(item => item.port.direction === direction).map(item => item.control));
      portGroup.append(column);
    }
    card.append(portGroup);
  }
  const compartment = document.createElement('div');
  compartment.className = 'studio-uml-compartment';
  card.append(compartment);
  return { node, card, label, ports, compartment, dot };
}

export function diagramEdge(document, markerId, edge, name) {
  const route = svgElement(document, 'path', {
    class: 'studio-diagram-route', 'marker-end': `url(#${markerId})`, 'data-kind': edge.kind,
  });
  if (edge.bidirectional) route.setAttribute('marker-start', `url(#${markerId})`);
  if (edge.notation) route.dataset.notation = edge.notation;
  if (edge.presentation) route.dataset.presentation = edge.presentation;
  const hit = svgElement(document, 'path', { class: 'studio-diagram-route-hit', 'data-diagram-edge': edge.readOnly ? '' : edge.id });
  const control = edge.readOnly
    ? textSpan(document, 'studio-diagram-edge studio-uml-static-label', edge.label)
    : diagramButton(document, 'studio-diagram-edge', edge.label, name);
  if (!edge.readOnly) control.replaceChildren(textSpan(document, 'studio-diagram-edge-caption', edge.label));
  control.dataset.diagramEdge = edge.id;
  control.dataset.kind = edge.kind;
  if (edge.notation) control.dataset.notation = edge.notation;
  if (edge.detail) control.setAttribute('aria-description', edge.detail);
  const grips = new Map((edge.rewire ?? []).map(end => {
    const label = end === 'from' ? 'Move source' : 'Move destination';
    const grip = diagramButton(document, 'studio-diagram-rewire-grip', '', label);
    grip.hidden = true;
    grip.dataset.diagramRewire = end;
    grip.dataset.diagramGrip = JSON.stringify([edge.id, end]);
    grip.dataset.noTooltip = '';
    grip.title = label;
    grip.setAttribute('aria-pressed', 'false');
    return [end, grip];
  }));
  return { edge, route, hit, control, grips };
}

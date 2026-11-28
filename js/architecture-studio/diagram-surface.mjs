import { createDiagramPointerDriver } from './diagram-surface-gestures.mjs';
import { portMismatch } from './diagram-port-contract.mjs';
import { showAttachmentChooser } from './diagram-surface-chooser.mjs';
import { containDeploymentItems, deploymentDropHost, hostLocalPlacement } from './diagram-surface-containment.mjs';
import { diagramBounds, diagramBoxes, diagramGripPosition, diagramLabelBox, diagramPlacement, diagramPlacementOutline, diagramPosition, diagramRoute, diagramRouteLabel } from './diagram-surface-layout.mjs';
import { diagramEdge, diagramEndpointKey, diagramLayers, diagramNode, diagramTool } from './diagram-surface-markup.mjs';

const viewMargin = 24;
const minimumZoom = .2;
const maximumZoom = 2.5;
const paletteNotations = new Map([
  ['assembly', 'component'], ['connector', 'component'], ['connector-type', 'named-connector'],
  ['handler', 'action'], ['host', 'device'], ['host-role', 'host-role'],
  ['outcome', 'action'], ['route', 'action'], ['state', 'state'], ['workload', 'action'],
]);

function setPosition(element, { x, y }) {
  element.style.setProperty('--diagram-x', `${x}px`);
  element.style.setProperty('--diagram-y', `${y}px`);
}

function zoomToFit(bounds, width, height) {
  if (!bounds || !width || !height) return 1;
  const margin = Math.min(viewMargin, width / 4, height / 4);
  return Math.min(1, (width - 2 * margin) / bounds.width, (height - 2 * margin) / bounds.height);
}

function projectionSignature({ nodes, edges }) {
  return JSON.stringify([nodes.map(({ record, ...node }) => node), edges.map(({ record, ...edge }) => edge)]);
}

function namedEndpoint(endpoint, cards) {
  const label = cards.get(endpoint.node)?.node.label ?? endpoint.node;
  return endpoint.port == null ? label : `${label}.${endpoint.port}`;
}

function sharedCaption(edge) {
  if (edge.kind !== 'connection') return null;
  if (edge.record.mode === 'dispatch') return { key: `dispatch:${diagramEndpointKey(edge.from)}`, branch: 'destination' };
  if (edge.record.mode === 'queue') return { key: `queue:${diagramEndpointKey(edge.to)}`, branch: 'source' };
  return null;
}

function hasSubscriberFilter(edge) {
  return edge.kind === 'connector-attachment' && edge.record.match != null;
}

function sharesEndpoint(first, second) {
  return diagramEndpointKey(first.from) === diagramEndpointKey(second.from) ||
    diagramEndpointKey(first.to) === diagramEndpointKey(second.to);
}

function wireLanes(routes) {
  const corridors = new Map();
  for (const { edge, from, to } of routes) {
    if (to.x - from.x < 42) continue;
    const corridor = `${Math.round(from.x)}:${Math.round(to.x)}`;
    if (!corridors.has(corridor)) corridors.set(corridor, { width: to.x - from.x, groups: new Map() });
    const { groups } = corridors.get(corridor);
    // Dispatch branches and queued deliveries can share the lane at their common endpoint.
    const group = sharedCaption(edge)?.key ??
      (edge.kind === 'alternative' ? `alternative:${diagramEndpointKey(edge.from)}` : edge.id);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(edge.id);
  }
  const shifts = new Map();
  for (const { width, groups } of corridors.values()) {
    const intervals = groups.size - 1;
    if (!intervals) continue;
    const pitch = Math.min(14, Math.max(0, width - 42) / intervals);
    [...groups.values()].forEach((ids, index) => {
      for (const id of ids) shifts.set(id, (index - intervals / 2) * pitch);
    });
  }
  return shifts;
}

/**
 * Render an editor projection into a viewport. The host owns model changes, validation, persisted
 * positions by graph key, selection, and navigation. This surface only owns viewport and gesture state.
 * Endpoints passed to connect(from, to) are always ordered output to input. connectionIssue returns
 * a diagnostic or a falsy value. add(toolId, point) may return a newly added node ID to reveal.
 */
export function mountDiagramSurface(viewport, callbacks) {
  const document = viewport.ownerDocument;
  const window = document.defaultView;
  const geometry = window.ArchUMLDiagramEditorParts.geometry;
  const layers = diagramLayers(document);
  viewport.replaceChildren(layers.links, layers.stage, layers.guides);
  if (!viewport.hasAttribute('tabindex')) viewport.tabIndex = -1;

  let graph;
  let structure;
  let positions;
  let selection;
  let palette;
  let paletteSignature;
  let activePort;
  let activeRewire;
  let rejectedPort;
  let movingNode;
  let draggingTool = false;
  let previewPoint;
  let hoverPort;
  let reportedZoom;
  let alignEntry = false;
  let boxes = new Map();
  let drawingBounds;
  let camera = { pan: { x: 0, y: 0 }, zoom: 1 };
  const cameras = new Map();
  const cards = new Map();
  const ports = new Map();
  const edges = new Map();
  const candidateConnections = new Map();
  const pointer = createDiagramPointerDriver(document);
  const resize = new window.ResizeObserver(reflow);
  resize.observe(viewport);

  function drawCamera() {
    const { pan, zoom } = camera;
    const { clientWidth, clientHeight } = viewport;
    layers.stage.style.setProperty('--diagram-pan-x', `${pan.x}px`);
    layers.stage.style.setProperty('--diagram-pan-y', `${pan.y}px`);
    layers.stage.style.setProperty('--diagram-scale', zoom);
    // HTML and SVG share drawing coordinates. Each SVG covers only the part visible through the camera.
    const width = Math.max(1, clientWidth) / zoom;
    const height = Math.max(1, clientHeight) / zoom;
    const visible = `${-pan.x / zoom} ${-pan.y / zoom} ${width} ${height}`;
    layers.links.setAttribute('viewBox', visible);
    layers.guides.setAttribute('viewBox', visible);
    if (reportedZoom !== zoom) {
      reportedZoom = zoom;
      callbacks.onZoom?.(zoom);
    }
  }

  function panBy(dx, dy) {
    camera.pan.x += dx;
    camera.pan.y += dy;
    drawCamera();
  }

  viewport.addEventListener('scroll', () => {
    const { scrollLeft, scrollTop } = viewport;
    if (!scrollLeft && !scrollTop) return;
    // The browser can scroll a focused control into view. Keep that movement in the camera.
    viewport.scrollTo(0, 0);
    panBy(-scrollLeft, -scrollTop);
  });

  // The stage follows the UML editor's top-left transform contract. The pointer's drawing point
  // must stay fixed under the cursor when changing zoom.
  function zoom(factor, clientX, clientY) {
    const { zoom: oldZoom } = camera;
    const fitted = zoomToFit(drawingBounds, viewport.clientWidth, viewport.clientHeight);
    const floor = Math.min(minimumZoom, fitted, oldZoom);
    const zoom = Math.max(floor, Math.min(maximumZoom, oldZoom * factor));
    if (zoom === oldZoom) return;
    const frame = viewport.getBoundingClientRect();
    const anchorX = (clientX ?? frame.left + frame.width / 2) - frame.left - viewport.clientLeft;
    const anchorY = (clientY ?? frame.top + frame.height / 2) - frame.top - viewport.clientTop;
    camera.pan.x = anchorX - (anchorX - camera.pan.x) * zoom / oldZoom;
    camera.pan.y = anchorY - (anchorY - camera.pan.y) * zoom / oldZoom;
    camera.zoom = zoom;
    drawCamera();
  }

  viewport.addEventListener('wheel', event => {
    const scaleX = event.deltaMode === 2 ? viewport.clientWidth : event.deltaMode === 1 ? 16 : 1;
    const scaleY = event.deltaMode === 2 ? viewport.clientHeight : event.deltaMode === 1 ? 16 : 1;
    const dx = event.deltaX * scaleX;
    const dy = event.deltaY * scaleY;
    if (event.altKey || (!dx && !dy)) return;
    event.preventDefault();
    // Match the UML editor's exponential zoom and per-notch clamp.
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.max(1 / 1.25, Math.min(1.25, Math.exp(-dy * .0025)));
      zoom(factor, event.clientX, event.clientY);
    } else if (event.shiftKey && !dx) {
      panBy(-dy, 0);
    } else {
      panBy(-dx, -dy);
    }
  }, { passive: false });

  function fit() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    const bounds = drawingBounds ?? diagramBounds(geometry, boxes.values());
    camera.zoom = zoomToFit(bounds, width, height);
    camera.pan.x = (width - bounds.width * camera.zoom) / 2 - bounds.x * camera.zoom;
    camera.pan.y = (height - bounds.height * camera.zoom) / 2 - bounds.y * camera.zoom;
    drawCamera();
  }

  function toStage(clientX, clientY) {
    const frame = layers.stage.getBoundingClientRect();
    return { x: (clientX - frame.left) / camera.zoom, y: (clientY - frame.top) / camera.zoom };
  }

  function ensureVisible(element) {
    const frame = viewport.getBoundingClientRect();
    const target = element.getBoundingClientRect();
    const padding = 12;
    const nearX = frame.left + padding;
    const farX = frame.right - padding;
    const nearY = frame.top + padding;
    const farY = frame.bottom - padding;
    const dx = target.left < nearX || target.width > farX - nearX ? nearX - target.left : Math.min(0, farX - target.right);
    const dy = target.top < nearY || target.height > farY - nearY ? nearY - target.top : Math.min(0, farY - target.bottom);
    if (dx || dy) panBy(dx, dy);
  }

  function reveal(id) {
    const card = cards.get(id)?.card;
    if (card) ensureVisible(card);
  }

  function positionOf(id) {
    const box = boxes.get(id);
    return box && (box.local ?? { x: box.x, y: box.y });
  }

  function anchor(endpoint, direction) {
    const box = boxes.get(endpoint.node);
    if (!box) return null;
    const port = ports.get(diagramEndpointKey(endpoint));
    const dot = cards.get(endpoint.node)?.dot?.getBoundingClientRect();
    if (dot) return toStage(dot.right, dot.top + dot.height / 2);
    if (port?.pin) {
      const pin = port.pin.getBoundingClientRect();
      return toStage(pin.left + pin.width / 2, pin.top + pin.height / 2);
    }
    const element = port?.control;
    const frame = element?.getBoundingClientRect();
    const y = frame ? toStage(frame.left, frame.top + frame.height / 2).y : box.y + box.height / 2;
    return { x: direction === 'output' ? box.x + box.width : box.x, y };
  }

  function drawPreview() {
    const origin = activePort && anchor(activePort.endpoint, activePort.port.direction);
    const end = hoverPort ? anchor(hoverPort.endpoint, hoverPort.port.direction) : previewPoint;
    if (!origin || !end) {
      layers.preview.removeAttribute('d');
      return;
    }
    const route = activePort.port.direction === 'output' ? diagramRoute(origin, end) : diagramRoute(end, origin);
    layers.preview.setAttribute('d', route.path);
    layers.preview.classList.toggle('is-invalid', Boolean(hoverPort && connectionTo(hoverPort).issue));
  }

  function drawStructureFrame(bounds) {
    const members = [...cards.values()].filter(item => ['component', 'named-connector'].includes(item.node.notation));
    const show = graph?.internalStructure && members.length > 0;
    layers.boundary.setAttribute('visibility', show ? 'visible' : 'hidden');
    if (!show) return null;
    const interior = diagramBounds(geometry, members.map(item => boxes.get(item.node.id)));
    const boundaryPorts = kind => [...cards.values()].filter(item => item.node.notation === 'boundary-port' && item.node.kind === kind)
      .map(item => anchor({ node: item.node.id, port: item.ports[0].port.id }, item.ports[0].port.direction).x);
    const x = Math.min(interior.x - 18, ...boundaryPorts('input'));
    const right = Math.max(interior.x + interior.width + 18, ...boundaryPorts('output'));
    const y = bounds.y - 38;
    const frame = { x, y, width: right - x, height: bounds.y + bounds.height + 18 - y };
    for (const [key, value] of Object.entries(frame)) layers.boundaryFrame.setAttribute(key, value);
    layers.boundaryTitle.setAttribute('x', x + 12);
    layers.boundaryTitle.setAttribute('y', y + 23);
    return frame;
  }

  function drawPositions() {
    for (const [id, box] of boxes) setPosition(cards.get(id).card, box.local ?? box);
    const bounds = diagramBounds(geometry, boxes.values());
    const occupied = [...boxes.values()];
    const routes = [];
    const structureFrame = drawStructureFrame(bounds);
    if (structureFrame) {
      const { x, y, width, height } = structureFrame;
      occupied.push({ x, y: y + height - 2, width, height: 4 });
    }
    for (const item of edges.values()) {
      const { edge, control } = item;
      if (['containment', 'internal'].includes(edge.presentation)) continue;
      const from = anchor(edge.from, 'output');
      const to = anchor(edge.to, 'input');
      control.hidden = !from || !to || (edge.readOnly && !edge.label);
      if (from && to) routes.push({ ...item, from, to });
    }
    const shifts = wireLanes(routes);
    const filteredSources = new Set(routes.filter(({ edge }) => hasSubscriberFilter(edge))
      .map(({ edge }) => diagramEndpointKey(edge.from)));
    const drawn = [];
    for (const { edge, from, to, route, hit, offset, control, grips } of routes) {
      const obstacles = [...boxes].filter(([id]) => id !== edge.from.node && id !== edge.to.node).map(([, box]) => box);
      const nearDestination = hasSubscriberFilter(edge);
      const firstElbow = filteredSources.has(diagramEndpointKey(edge.from)) ? .28 : undefined;
      const avoidTracks = to.x - from.x < 42 ? drawn.filter(item => !sharesEndpoint(edge, item.edge))
        .flatMap(item => item.shape.segments) : [];
      const shape = diagramRoute(from, to, boxes.get(edge.from.node), boxes.get(edge.to.node),
        { offset, obstacles, avoidTracks, laneShift: shifts.get(edge.id), firstElbow });
      route.setAttribute('d', shape.path);
      hit.setAttribute('d', shape.path);
      if (selection?.kind === 'edge' && selection.id === edge.id) {
        for (const [end, grip] of grips) {
          const position = diagramGripPosition(shape, end);
          if (!position) continue;
          setPosition(grip, position);
          occupied.push(diagramLabelBox(position, { width: 30, height: 30 }));
        }
      }
      drawn.push({ edge, shape, control, nearDestination });
    }
    const lines = drawn.flatMap(({ shape }) => shape.segments);
    for (const { shape, control, nearDestination } of drawn) {
      if (control.hidden) continue;
      const labelSize = {
        width: control.offsetWidth + 4, height: control.offsetHeight + 4,
      };
      const position = diagramRouteLabel(geometry, shape, occupied, labelSize, lines, control.dataset.branch, nearDestination);
      setPosition(control, position);
      occupied.push(diagramLabelBox(position, labelSize));
    }
    drawingBounds = diagramBounds(geometry, [...occupied, ...lines, ...(structureFrame ? [structureFrame] : [])]);
    drawPreview();
  }

  function reflow() {
    if (pointer.isDragging()) return;
    boxes = arrange(positions);
    if (alignEntry && viewport.clientWidth) {
      alignEntry = false;
      const entry = boxes.values().next().value;
      if (entry && viewport.clientWidth < 460 && !Object.keys(positions).length) {
        camera.pan.y = Math.min(0, viewMargin - entry.y);
      }
    }
    drawCamera();
    drawPositions();
  }

  function arrange(saved) {
    const baseGap = graph?.notation === 'state'
      ? Math.max(112, ...[...edges.values()].filter(({ edge }) => !edge.readOnly && edge.presentation !== 'internal')
        .map(({ control }) => control.offsetWidth + 30))
      : graph?.internalStructure ? 136 : undefined;
    const filtered = [...edges.values()].filter(({ edge }) => hasSubscriberFilter(edge));
    // Keep enough of the inbound leg free for the subscriber's own caption and its port handle.
    const gap = filtered.length ? Math.max(baseGap ?? 112, ...filtered.map(({ control }) => control.offsetWidth + 100)) : baseGap;
    const balance = ['component', 'activity'].includes(graph?.notation) && graph.edges.length > 0;
    const links = [...edges.values()].filter(item => item.edge.kind === 'network-link');
    const deviceGap = links.length ? Math.max(112, ...links.map(({ control }) => control.offsetWidth + 40)) : undefined;
    return diagramBoxes([...cards.values()], saved, { gap, deviceGap, balance, topInset: graph?.internalStructure ? 32 : 0 });
  }

  function select(kind, id) {
    callbacks.select({ kind, id });
  }

  function markSelection() {
    for (const [id, { card, label }] of cards) {
      const selected = selection?.kind === 'node' && id === selection.id;
      card.classList.toggle('is-selected', selected);
      if (label.tagName === 'BUTTON') label.setAttribute('aria-pressed', selected);
    }
    for (const [id, { control, hit, route, edge, grips }] of edges) {
      const selected = selection?.kind === 'edge' && id === selection.id;
      if (!edge.readOnly) control.setAttribute('aria-pressed', selected);
      control.classList.toggle('is-selected', selected);
      route.classList.toggle('is-selected', selected);
      if (selected && route.parentNode === layers.routes) layers.routes.append(route, hit);
      for (const grip of grips.values()) grip.hidden = !selected;
    }
  }

  function markProblems(marks) {
    function mark(visual, control, key) {
      const messages = marks?.get(key);
      visual.classList.toggle('has-model-error', Boolean(messages));
      if (messages) control.setAttribute('aria-describedby', [...messages].join(' '));
      else control.removeAttribute('aria-describedby');
    }
    for (const [id, { card, label }] of cards) mark(card, label, id);
    for (const [key, { control }] of ports) mark(control, control, key);
    for (const [id, { route, hit, control }] of edges) {
      mark(route, control, id);
      control.classList.toggle('has-model-error', Boolean(marks?.has(id)));
      if (marks?.has(id) && route.parentNode === layers.routes) layers.routes.append(route, hit);
    }
  }

  function connectionBetween(first, second) {
    if (activeRewire) return { issue: rewireIssue(second) };
    const direction = first.port.direction === 'output' ? 'input' : 'output';
    const anchor = namedEndpoint(first.endpoint, cards);
    const subject = cards.get(first.endpoint.node).node.kind === 'connector-instance' ? `Connector role ${anchor}` : `A connection at ${anchor}`;
    const mismatch = portMismatch(subject, direction, first.port.event, namedEndpoint(second.endpoint, cards), second.port);
    if (first.port.direction === second.port.direction) return { issue: mismatch };
    const [output, input] = first.port.direction === 'output' ? [first, second] : [second, first];
    const { endpoint: from } = output;
    const { endpoint: to } = input;
    const issue = callbacks.connectionIssue?.(from, to);
    return { from, to, issue: issue && (mismatch ?? issue) };
  }

  function rewireIssue(destination) {
    if (activeRewire.original === destination) return 'This connection already uses that port.';
    try {
      activeRewire.move(destination.endpoint);
      return null;
    } catch (error) {
      return error.message;
    }
  }

  function connectionTo(destination) {
    return candidateConnections.get(destination) ?? connectionBetween(activePort, destination);
  }

  function reportInteraction() {
    callbacks.onInteraction?.(activeRewire ? 'rewiring' : movingNode ? 'placing' : activePort ? 'connecting' : null);
  }

  function markPorts() {
    candidateConnections.clear();
    for (const item of ports.values()) {
      const { control, indicator } = item;
      const fixed = item === activePort;
      const candidate = activePort && !fixed && (activePort.port.direction !== item.port.direction || item === rejectedPort);
      const connection = candidate && connectionBetween(activePort, item);
      if (connection) candidateConnections.set(item, connection);
      const issue = connection?.issue;
      control.setAttribute('aria-pressed', fixed);
      control.classList.toggle('is-connection-source', fixed);
      control.classList.toggle('is-connection-valid', Boolean(candidate && !issue));
      control.classList.toggle('is-connection-invalid', Boolean(issue));
      indicator.textContent = fixed ? '●' : candidate ? (issue ? '×' : '✓') : '';
      if (fixed) control.setAttribute('aria-description', activeRewire ? 'Fixed connection end' : 'Connection start');
      else if (candidate) control.setAttribute('aria-description', issue || (activeRewire?.end === 'from' ? 'Compatible source' : 'Compatible destination'));
      else control.removeAttribute('aria-description');
    }
    viewport.classList.toggle('is-connecting', Boolean(activePort));
    for (const { route, grips, edge } of edges.values()) {
      const moving = activeRewire?.id === edge.id;
      route.classList.toggle('is-rewiring', moving);
      for (const [end, grip] of grips) grip.setAttribute('aria-pressed', moving && end === activeRewire.end);
    }
    reportInteraction();
  }

  function startConnection(port) {
    callbacks.clearConnectionIssue();
    rejectedPort = null;
    clearPlacement();
    activePort = port;
    previewPoint = null;
    hoverPort = null;
    markPorts();
    drawPreview();
    const direction = port.port.direction === 'output' ? 'input' : 'output';
    const creation = callbacks.createAttached ? ', or create a connected element' : '';
    callbacks.announce?.(`Connecting ${namedEndpoint(port.endpoint, cards)}. Choose a compatible ${direction} port${creation}.`);
  }

  function startReconnect(end, trigger, { focusCandidate = false, keepProblem = false } = {}) {
    const item = selection?.kind === 'edge' && edges.get(selection.id);
    if (!item?.grips.has(end)) return;
    if (!keepProblem) callbacks.clearConnectionIssue();
    rejectedPort = null;
    const { edge } = item;
    const fixed = edge[end === 'from' ? 'to' : 'from'];
    clearPlacement();
    activePort = ports.get(diagramEndpointKey(fixed));
    activeRewire = {
      id: edge.id, end, trigger, move: callbacks.prepareReconnect(edge.id, end),
      original: ports.get(diagramEndpointKey(edge[end])),
    };
    previewPoint = null;
    hoverPort = null;
    markPorts();
    drawPreview();
    const candidates = [...candidateConnections].filter(([, connection]) => !connection.issue);
    const name = end === 'from' ? 'source' : 'destination';
    callbacks.announce?.(candidates.length ? `Moving the ${name}. Choose a compatible port or cancel.` :
      `No other compatible ${name} is available in this diagram.`);
    if (focusCandidate && candidates.length) {
      const first = candidates[0][0].control;
      ensureVisible(first);
      if (!viewport.contains(trigger)) viewport.scrollIntoView({ block: 'nearest' });
      first.focus({ preventScroll: true });
    }
  }

  function endConnection() {
    activePort = null;
    activeRewire = null;
    rejectedPort = null;
    previewPoint = null;
    hoverPort = null;
    markPorts();
    drawPreview();
  }

  function rejectPort(destination, issue) {
    const direction = activePort.port.direction === 'output' ? 'input' : 'output';
    if (activeRewire) {
      rejectedPort = destination;
      markPorts();
      const hasReplacement = [...candidateConnections.values()].some(candidate => !candidate.issue);
      const nextStep = hasReplacement ? `Choose a compatible ${direction} to retry, or cancel the gesture.`
        : `There is no other compatible ${direction} in this diagram. Cancel to keep the existing connection.`;
      callbacks.rejectConnection(`${issue} ${nextStep}`, destination.endpoint, { edge: activeRewire.id, end: activeRewire.end });
    } else {
      const start = activePort.endpoint;
      const name = namedEndpoint(start, cards);
      endConnection();
      callbacks.rejectConnection(`${issue} To draw again, start at ${name} and choose a compatible ${direction}.`,
        destination.endpoint, { start, name });
    }
    destination.control.focus({ preventScroll: true });
    ensureVisible(destination.control);
  }

  function connectTo(destination) {
    if (destination === activePort && !activeRewire) {
      endConnection();
      callbacks.announce?.('Connection canceled.');
      return;
    }
    const { from, to, issue } = connectionTo(destination);
    if (issue) {
      rejectPort(destination, issue);
      return;
    }
    const rewire = activeRewire;
    endConnection();
    if (rewire) callbacks.reconnect(rewire.move, destination.endpoint);
    else callbacks.connect?.(from, to);
  }

  function drawingContentUnder(event) {
    const stack = document.elementsFromPoint(event.clientX, event.clientY);
    if (!stack.length || !viewport.contains(stack[0])) return null;
    // Connector labels can cross cards in a crowded layout. Ignore them when finding a port,
    // but stop at the first actual card so a covered card cannot receive an accidental connection.
    return stack.find(element => element === viewport || element.closest('[data-diagram-node]'));
  }

  function portUnderPointer(event) {
    const port = drawingContentUnder(event)?.closest('[data-diagram-port]');
    return port ? ports.get(port.dataset.diagramPort) : null;
  }

  function showConnectionPreview(event) {
    if (!activePort) return;
    hoverPort = portUnderPointer(event);
    previewPoint = toStage(event.clientX, event.clientY);
    drawPreview();
  }

  function dragConnection(event, port) {
    pointer.start(event, {
      begin: () => startConnection(port),
      move: showConnectionPreview,
      finish: finishConnection,
      cancel: endConnection,
    });
  }

  function dragReconnect(event, grip) {
    pointer.start(event, {
      begin: () => startReconnect(grip.dataset.diagramRewire, grip),
      move: showConnectionPreview,
      finish: finishConnection,
      cancel: endConnection,
    });
  }

  function finishConnection(event) {
    const content = drawingContentUnder(event);
    const exact = content?.closest('[data-diagram-port]')?.dataset.diagramPort;
    if (activeRewire) {
      const candidate = exact && ports.get(exact);
      if (candidate) connectTo(candidate);
      else {
        endConnection();
        callbacks.announce?.('Drop on a compatible port to move this connection end.');
      }
      return;
    }
    if (!activePort) return;
    if (exact) { connectTo(ports.get(exact)); return; }
    const targetCard = content?.closest('[data-diagram-node]');
    if (targetCard) {
      const card = cards.get(targetCard.dataset.diagramNode);
      const destinations = card.ports.map(({ control }) => ports.get(control.dataset.diagramPort))
        .filter(port => port !== activePort && !connectionTo(port).issue);
      if (destinations.length === 1) connectTo(destinations[0]);
      else callbacks.announce?.(destinations.length ? `Choose a compatible port on ${card.node.label}.` :
        `${card.node.label} has no compatible port for this connection.`);
      return;
    }
    if (content && callbacks.createAttached) chooseAttachment(pointerPlacement(event));
    else endConnection();
  }

  function chooseAttachment(point) {
    if (!activePort || !callbacks.createAttached) return;
    const { endpoint, port } = activePort;
    const definition = callbacks.attachmentChoices(endpoint);
    if (!definition.choices.some(choice => !choice.issue)) {
      callbacks.announce?.(definition.issue ?? 'No compatible element is available at this port.');
      return;
    }
    const origin = anchor(endpoint, port.direction);
    const preferred = { x: origin.x + (port.direction === 'output' ? 92 : -260), y: origin.y - 60 };
    const placement = point ?? diagramPlacement(geometry, boxes, preferred);
    endConnection();
    showAttachmentChooser(document, definition, {
      commit: choice => callbacks.createAttached(endpoint, choice, placement),
      close: added => {
        if (typeof added === 'string') {
          reveal(added);
          cards.get(added)?.label.focus({ preventScroll: true });
        } else {
          ports.get(diagramEndpointKey(endpoint))?.control.focus({ preventScroll: true });
          callbacks.announce?.('Connection canceled.');
        }
      },
    });
  }

  function renderMove(id, point, transient = false) {
    const card = cards.get(id);
    if (transient && card.parent) {
      const host = boxes.get(card.parent.node.id);
      boxes.set(id, { ...boxes.get(id), x: host.x + card.parent.card.clientLeft + point.x,
        y: host.y + card.parent.card.clientTop + point.y, local: point });
    } else if (card.parent || card.contained?.length) {
      boxes = arrange({ ...positions, [id]: point });
    } else {
      boxes.set(id, { ...boxes.get(id), ...point });
    }
    drawPositions();
  }

  function commitMove(id, point) {
    renderMove(id, point);
    callbacks.position(id, point);
    select('node', id);
    callbacks.announce?.(`Moved ${cards.get(id).node.label}.`);
  }

  function moveBy(id, dx, dy) {
    const initial = positionOf(id);
    if (!initial) return;
    clearPlacement();
    commitMove(id, diagramPosition(geometry, { x: initial.x + dx, y: initial.y + dy }));
    reveal(id);
  }

  function draggedAllocations(card, selectedBinding) {
    if (selectedBinding) return [selectedBinding];
    if (!card.parent || graph.notation !== 'deployment') return [];
    return graph.edges.filter(edge => edge.kind === 'allocation' &&
      edge.from.node === card.node.id && edge.to.node === card.parent.node.id);
  }

  let dropDevice;
  function markDropDevice(card, target) {
    if (target === dropDevice) return;
    dropDevice?.card.classList.remove('is-drop-device');
    dropDevice = target;
    target?.card.classList.add('is-drop-device');
    callbacks.announce?.(target ? `Drop ${card.node.label} on ${target.node.label}.` : 'Drop inside a device to assign this occurrence.');
  }

  function clearDropPreview() {
    dropDevice?.card.classList.remove('is-drop-device');
    dropDevice = undefined;
    layers.placement.removeAttribute('d');
  }

  function allocateAt(card, bindings, target, topLeft) {
    clearDropPreview();
    if (!target) {
      callbacks.announce?.(`Allocation kept for ${card.node.label}. Drop inside a device to change its allocation.`);
      return;
    }
    // Coordinates are relative to a device only if it will contain the entire occurrence.
    const contained = target === card.parent || card.node.containers.every(binding => binding.host === target.node.id ||
      bindings.some(edge => edge.record.role === binding.role));
    const local = contained ? hostLocalPlacement(target, boxes.get(target.node.id), topLeft, geometry.snap) : undefined;
    if (target === card.parent) {
      commitMove(card.node.id, local);
    } else if (bindings.every(edge => edge.to.node === target.node.id)) {
      callbacks.announce?.(`Already assigned to ${target.node.label}.`);
    } else {
      callbacks.allocate(bindings.map(edge => edge.from), { node: target.node.id, port: 'allocation' }, local);
      reveal(card.node.id);
    }
  }

  function dragNode(event, id, selectedBinding) {
    const card = cards.get(id);
    const bindings = draggedAllocations(card, selectedBinding);
    const box = boxes.get(id);
    const initial = positionOf(id);
    const start = toStage(event.clientX, event.clientY);
    const topLeft = next => {
      const point = toStage(next.clientX, next.clientY);
      return { x: box.x + point.x - start.x, y: box.y + point.y - start.y };
    };
    const destination = (next, transient = false) => {
      const point = toStage(next.clientX, next.clientY);
      const target = { x: initial.x + point.x - start.x, y: initial.y + point.y - start.y };
      return transient && cards.get(id).parent ? geometry.snap(target) : diagramPosition(geometry, target);
    };
    pointer.start(event, {
      begin: () => viewport.classList.add('is-dragging'),
      move: next => {
        if (!bindings.length) return renderMove(id, destination(next, true), true);
        const target = deploymentDropHost(document, next, cards, card);
        markDropDevice(card, target);
        layers.placement.setAttribute('d', diagramPlacementOutline(topLeft(next), { ...box, notation: card.node.notation }));
      },
      finish: next => {
        viewport.classList.remove('is-dragging');
        if (bindings.length) allocateAt(card, bindings, deploymentDropHost(document, next, cards, card), topLeft(next));
        else commitMove(id, destination(next));
      },
      cancel: () => {
        viewport.classList.remove('is-dragging');
        if (bindings.length) clearDropPreview();
        else renderMove(id, initial);
      },
    });
  }

  function dragPan(event) {
    const initial = { ...camera.pan };
    const { clientX, clientY } = event;
    pointer.start(event, {
      begin: () => viewport.classList.add('is-panning'),
      move: next => {
        camera.pan = { x: initial.x + next.clientX - clientX, y: initial.y + next.clientY - clientY };
        drawCamera();
      },
      finish: () => viewport.classList.remove('is-panning'),
      cancel: () => {
        viewport.classList.remove('is-panning');
        camera.pan = initial;
        drawCamera();
      },
    });
  }

  function add(id, point) {
    const added = callbacks.add?.(id, point);
    if (typeof added !== 'string') return;
    focusItem(added);
  }

  function focusItem(id) {
    reveal(id);
    cards.get(id)?.label.focus({ preventScroll: true });
  }

  function placementNear(id) {
    const { x, y, width } = boxes.get(id);
    return diagramPlacement(geometry, boxes, { x: x + width + 42, y });
  }

  function placeTool(id) {
    clearPlacement();
    const frame = viewport.getBoundingClientRect();
    const visible = { ...toStage(frame.left + 12, frame.top + 12), width: (frame.width - 24) / camera.zoom,
      height: (frame.height - 24) / camera.zoom };
    const preferred = boxes.size ? toStage(frame.left + frame.width * .32, frame.top + Math.min(160, frame.height * .33))
      : toStage(frame.left + viewMargin, frame.top + viewMargin);
    add(id, diagramPlacement(geometry, boxes, preferred, visible));
  }

  function pointerPlacement(event) {
    const point = toStage(event.clientX - 16, event.clientY - 16);
    const parent = cards.get(movingNode)?.parent;
    const host = parent && boxes.get(parent.node.id);
    return diagramPosition(geometry, host ? { x: point.x - host.x, y: point.y - host.y } : point);
  }

  function drawPlacement(event) {
    const box = boxes.get(movingNode);
    const { x, y } = toStage(event.clientX - 16, event.clientY - 16);
    layers.placement.setAttribute('d', `M${x} ${y} h${box.width} v${box.height} h${-box.width} Z`);
  }

  function clearPlacement() {
    if (!movingNode) return;
    movingNode = null;
    viewport.classList.remove('is-placing');
    layers.placement.removeAttribute('d');
    reportInteraction();
  }

  function place(id) {
    const card = cards.get(id);
    if (!card) return;
    endConnection();
    movingNode = id;
    viewport.classList.add('is-placing');
    reportInteraction();
    callbacks.announce?.(`Choose a position on the diagram for ${card.node.label}. You can also use the move buttons.`);
  }

  function receivesDrop(event) {
    const frame = viewport.getBoundingClientRect();
    return geometry.containsPoint({ x: frame.left, y: frame.top, width: frame.width, height: frame.height },
      event.clientX, event.clientY);
  }

  function paletteOutline(id) {
    const [toolKind, definition] = id.split(':');
    const port = toolKind === 'input' || toolKind === 'output';
    const notation = port ? (graph.notation === 'component' ? 'boundary-port' : 'event') :
      (paletteNotations.get(toolKind) ?? 'component');
    const profiles = [...cards.values()].filter(({ node }) => node.notation === notation);
    const peer = definition ? profiles.find(({ node }) => node.record.type === definition || node.record.definition === definition) :
      profiles.find(({ node, contained }) => node.kind === toolKind && !contained?.length);
    const size = peer && boxes.get(peer.node.id);
    const font = Number.parseFloat(window.getComputedStyle(viewport).fontSize);
    return { notation, width: size?.width || 12.4 * font, height: size?.height || 4.5 * font,
      eventDirection: toolKind === 'input' ? 'receive' : 'send' };
  }

  function dragTool(event, id) {
    const outline = paletteOutline(id);
    const clear = () => {
      draggingTool = false;
      viewport.classList.remove('is-placing');
      layers.placement.removeAttribute('d');
    };
    pointer.start(event, {
      begin: () => {
        clearPlacement();
        draggingTool = true;
        viewport.classList.add('is-placing');
      },
      move: next => {
        if (receivesDrop(next)) layers.placement.setAttribute('d', diagramPlacementOutline(pointerPlacement(next), outline));
        else layers.placement.removeAttribute('d');
      },
      finish: release => {
        clear();
        if (!receivesDrop(release)) return;
        add(id, pointerPlacement(release));
      },
      cancel: clear,
    });
  }

  function renderPalette() {
    if (!palette || !graph) return;
    const signature = JSON.stringify(graph.palette);
    if (signature === paletteSignature) return;
    const focused = palette.contains(document.activeElement) && document.activeElement.dataset.diagramTool;
    const tools = (graph.palette ?? []).map(item => diagramTool(document, item));
    palette.replaceChildren(...tools);
    tools.find(button => button.dataset.diagramTool === focused)?.focus({ preventScroll: true });
    paletteSignature = signature;
  }

  function attachPalette(container) {
    palette = container;
    paletteSignature = null;
    const toolId = event => event.target.closest('[data-diagram-tool]:not(:disabled)')?.dataset.diagramTool;
    container.addEventListener('click', event => {
      const id = toolId(event);
      if (id) placeTool(id);
    });
    container.addEventListener('pointerdown', event => {
      const id = toolId(event);
      if (id) dragTool(event, id);
    });
    container.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !draggingTool || event.defaultPrevented) return;
      event.preventDefault();
      cancel();
    });
    renderPalette();
  }

  function restoreFocus(previous) {
    if (!previous) return;
    for (const key of ['diagramSelectNode', 'diagramPort', 'diagramEdge', 'diagramOpen', 'diagramGrip']) {
      if (!previous[key]) continue;
      const button = [...viewport.querySelectorAll('button')].find(item => item.dataset[key] === previous[key]);
      if (button) button.focus({ preventScroll: true });
      else viewport.focus({ preventScroll: true });
      return;
    }
  }

  function rebuild() {
    const focused = viewport.contains(document.activeElement) ? document.activeElement.dataset : null;
    const armed = activePort && diagramEndpointKey(activePort.endpoint);
    cards.clear();
    ports.clear();
    edges.clear();
    resize.disconnect();
    resize.observe(viewport);
    for (const node of graph.nodes) {
      if (node.presentation === 'settings') continue;
      const item = diagramNode(document, node);
      cards.set(node.id, item);
      resize.observe(item.card);
      for (const port of item.ports) {
        ports.set(port.control.dataset.diagramPort, { ...port, endpoint: { node: node.id, port: port.port.id } });
      }
    }
    const parallel = new Map();
    const captions = new Set();
    if (graph.notation === 'deployment') containDeploymentItems(document, cards);
    for (const edge of graph.edges) {
      const name = `${edge.label || 'Transition'}: ${namedEndpoint(edge.from, cards)} to ${namedEndpoint(edge.to, cards)}`;
      const pair = JSON.stringify([edge.from.node, edge.to.node]);
      const index = parallel.get(pair) ?? 0;
      parallel.set(pair, index + 1);
      const item = { ...diagramEdge(document, layers.markerId, edge, name), offset: index * 26 };
      const caption = sharedCaption(edge);
      if (edge.caption === false || (caption && captions.has(caption.key))) {
        item.control.dataset.branch = caption?.branch ?? 'destination';
        item.control.dataset.noTooltip = '';
        item.control.title = name;
      }
      else if (caption) captions.add(caption.key);
      edges.set(edge.id, item);
      if (edge.readOnly && edge.detail) cards.get(edge.from.node)?.card.setAttribute('aria-description', edge.detail);
      if (['containment', 'internal'].includes(edge.presentation)) {
        item.control.classList.add('studio-uml-internal');
        if (edge.presentation === 'containment') {
          const hostName = cards.get(edge.to.node)?.node.label ?? edge.record.host;
          const assignment = `${edge.record.role ? `${edge.record.role} on` : 'Host'} ${hostName}`;
          const visibleLabel = edge.record.role ? assignment : 'Allocation';
          item.control.textContent = visibleLabel;
          const description = edge.record.role ? assignment : `Allocation on ${hostName}`;
          item.control.setAttribute('aria-label', `${description}, resource allocation for ${namedEndpoint(edge.from, cards)}`);
        }
        cards.get(edge.from.node)?.compartment.append(item.control);
      }
    }
    const externalEdges = [...edges.values()].filter(({ edge }) => !['containment', 'internal'].includes(edge.presentation));
    layers.nodes.replaceChildren(...[...cards.values()].filter(item => !item.parent).map(item => item.card));
    layers.routes.replaceChildren(...externalEdges.flatMap(item => item.edge.readOnly ? [item.route] : [item.route, item.hit]));
    layers.edgeControls.replaceChildren(...externalEdges.flatMap(item => [item.control, ...item.grips.values()]));
    activePort = armed && ports.get(armed);
    hoverPort = null;
    markPorts();
    return focused;
  }

  function update(next, options = {}) {
    const contextChanged = next.key !== graph?.key;
    if (activeRewire && graph !== next) cancel();
    if (contextChanged) {
      if (graph) cameras.set(graph.key, camera);
      pointer.cancel();
      endConnection();
      clearPlacement();
      const previous = cameras.get(next.key);
      camera = previous ?? { pan: { x: 0, y: 0 }, zoom: 1 };
      alignEntry = !previous && next.key === 'topology';
    }
    graph = next;
    viewport.dataset.notation = graph.notation ?? '';
    positions = options.positions;
    selection = options.selection;
    const signature = projectionSignature(graph);
    const changed = contextChanged || signature !== structure;
    const focused = changed ? rebuild() : null;
    if (movingNode && !cards.has(movingNode)) clearPlacement();
    if (!changed && activePort) markPorts();
    structure = signature;
    markProblems(options.marks);
    reflow();
    markSelection();
    renderPalette();
    if (!contextChanged) restoreFocus(focused);
  }

  function cancel({ focus = false } = {}) {
    const hadConnection = activePort;
    const hadRejected = rejectedPort;
    const rewire = activeRewire;
    const hadPlacement = movingNode || draggingTool;
    pointer.cancel();
    endConnection();
    clearPlacement();
    if (hadConnection) callbacks.announce?.(rewire ? 'Reconnection canceled.' : 'Connection canceled.');
    if (hadPlacement) callbacks.announce?.('Placement canceled.');
    if (focus && hadRejected) callbacks.clearConnectionIssue();
    if (focus && hadConnection) (rewire?.trigger ?? hadConnection.control).focus({ preventScroll: true });
  }

  viewport.addEventListener('click', event => {
    if (movingNode && event.detail > 0) {
      const id = movingNode;
      const card = cards.get(id);
      const bindings = draggedAllocations(card);
      const point = pointerPlacement(event);
      clearPlacement();
      if (bindings.length) allocateAt(card, bindings, deploymentDropHost(document, event, cards, card), toStage(event.clientX - 16, event.clientY - 16));
      else commitMove(id, point);
      return;
    }
    const grip = event.target.closest('[data-diagram-rewire]');
    if (grip) {
      const end = grip.dataset.diagramRewire;
      if (activeRewire?.end === end) cancel({ focus: true });
      else startReconnect(end, grip, { focusCandidate: event.detail === 0 });
      return;
    }
    const target = event.target.closest('[data-diagram-select-node], [data-diagram-port], [data-diagram-edge], [data-diagram-open]');
    if (activeRewire) {
      const port = ports.get(target?.dataset.diagramPort);
      if (port) connectTo(port);
      else finishConnection(event);
      return;
    }
    if (!target) { if (activePort) finishConnection(event); return; }
    const { diagramSelectNode: node, diagramPort: port, diagramEdge: edge, diagramOpen: open } = target.dataset;
    if (node) {
      select('node', node);
      reveal(node);
    }
    else if (edge) select('edge', edge);
    else if (open) callbacks.open?.(cards.get(open).node.open);
    else if (activePort) connectTo(ports.get(port));
    else startConnection(ports.get(port));
  });

  viewport.addEventListener('pointerdown', event => {
    const grip = event.target.closest('[data-diagram-rewire]');
    const port = event.target.closest('[data-diagram-port]');
    const card = event.target.closest('[data-diagram-node]');
    const allocation = event.target.closest('[data-kind="allocation"][data-diagram-edge]');
    if (grip) dragReconnect(event, grip);
    else if (activeRewire) {
      if (!port) dragPan(event);
    }
    else if (movingNode) dragPan(event);
    else if (port) dragConnection(event, ports.get(port.dataset.diagramPort));
    else if (allocation && card) dragNode(event, card.dataset.diagramNode, edges.get(allocation.dataset.diagramEdge).edge);
    else if (event.target.closest('[data-diagram-open], [data-diagram-edge]')) return;
    else if (card && !cards.get(card.dataset.diagramNode).node.readOnly) dragNode(event, card.dataset.diagramNode);
    else dragPan(event);
  });
  viewport.addEventListener('pointermove', event => {
    if (pointer.isDragging()) return;
    if (movingNode) drawPlacement(event);
    else showConnectionPreview(event);
  });
  viewport.addEventListener('pointerleave', () => {
    if (pointer.isDragging()) return;
    previewPoint = null;
    hoverPort = null;
    layers.placement.removeAttribute('d');
    drawPreview();
  });
  viewport.addEventListener('focusin', event => {
    if (event.target === viewport || !event.target.matches(':focus-visible')) return;
    if (camera.zoom < .8) zoom(1 / camera.zoom);
    ensureVisible(event.target);
  });
  viewport.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape' && activePort) {
      event.preventDefault();
      cancel({ focus: true });
      return;
    }
    if ((event.key !== 'Delete' && event.key !== 'Backspace') || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || event.repeat || activePort || movingNode || draggingTool || pointer.isDragging()) return;
    const { diagramSelectNode: node, diagramEdge: edge } = event.target.dataset;
    const target = node ? { kind: 'node', id: node } : edge ? { kind: 'edge', id: edge }
      : event.target === viewport ? selection : null;
    if (!target) return;
    event.preventDefault();
    callbacks.remove(target);
  });

  return { update, fit, zoom, panBy, positionOf, place, attachPalette, moveBy, reveal, cancel,
    beginAt(endpoint) {
      const origin = ports.get(diagramEndpointKey(endpoint));
      if (origin) startConnection(origin);
    },
    resumeRewire(retry, target) {
      const destination = ports.get(diagramEndpointKey({ node: target.id, port: target.port }));
      if (!destination) return;
      startReconnect(retry.end, edges.get(retry.edge)?.grips.get(retry.end), { keepProblem: true });
      rejectedPort = destination;
      markPorts();
    },
    focusTarget(target) {
      const element = target.kind === 'edge' ? edges.get(target.id)?.control
        : ports.get(diagramEndpointKey({ node: target.id, port: target.port }))?.control ?? cards.get(target.id)?.label;
      if (element) {
        ensureVisible(element);
        element.focus();
      }
    },
    addAt: add, placementAt: pointerPlacement, placementNear, focusItem,
    startReconnect, chooseAttachment: () => chooseAttachment() };
}

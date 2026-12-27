import { createDiagramPointerDriver } from './diagram-surface-gestures.mjs';
import { portMismatch } from './diagram-port-contract.mjs';
import { facingDistance, parallelGap } from './diagram-detour.mjs';
import { createLineRoutes } from './diagram-line-routes.mjs';
import { showAttachmentChooser } from './diagram-surface-chooser.mjs';
import { containDeploymentItems, deploymentDropHost, hostLocalPlacement } from './diagram-surface-containment.mjs';
import { diagramArrowheads, diagramBounds, diagramBoxes, diagramGripPosition, diagramLabelBox, diagramPlacement, diagramPlacementOutline, diagramPosition, diagramRoute, diagramRouteLabel, diagramStraightened, portAlignmentShifts, sharedArea, upwardLineEnds } from './diagram-surface-layout.mjs';
import {
  diagramEdge, diagramEndpointKey, diagramLayers, diagramNode, diagramOverlay, markProposalEdge,
} from './diagram-surface-markup.mjs';
import { mountDiagramParts } from './diagram-parts.mjs';
import { clearPan, largestFreeRect, revealDelta } from './workspace-insets.mjs';

const viewMargin = 24;
/** The band of words under a pipeline's card (diagram-surface-layout.mjs pipelineRowGap holds it between rows). */
const pipelineBand = 28;
const minimumZoom = .2;
const maximumZoom = 2.5;
const paletteNotations = new Map([
  ['assembly', 'component'], ['connector', 'component'], ['connector-type', 'named-connector'],
  ['handler', 'action'], ['host', 'device'], ['host-role', 'host-role'], ['site', 'site'],
  ['outcome', 'action'], ['route', 'action'], ['state', 'state'], ['workload', 'action'],
]);

function setPosition(element, { x, y }) {
  element.style.setProperty('--diagram-x', `${x}px`);
  element.style.setProperty('--diagram-y', `${y}px`);
}

/** The least zoom at which a connector's elements stay legible when its pipeline is fitted to the canvas width. */
const legibleZoom = .7;

/**
 * The camera that shows a connector's pipeline across the canvas width, top-aligned: centered when it fits at
 * 100%, shrunk to fit when that keeps legibleZoom, else at legibleZoom and scrolled to its first role (left).
 */
function widthFitCamera(bounds, width) {
  const fitted = Math.min(1, (width - 2 * viewMargin) / bounds.width);
  const zoom = Math.max(legibleZoom, fitted);
  const x = zoom === fitted ? (width - bounds.width * zoom) / 2 - bounds.x * zoom : viewMargin - bounds.x * zoom;
  return { zoom, pan: { x, y: viewMargin - bounds.y * zoom } };
}

/**
 * The zoom that shows `bounds` inside `width` × `height` with `margin` round it, at most `most`. A pipeline stage fills
 * its frame (stageFit); every other drawing keeps 100 % as its largest, so its controls keep their 24 px targets.
 */
function zoomToFit(bounds, width, height, { margin: wanted = viewMargin, most = 1 } = {}) {
  if (!bounds || !width || !height) return 1;
  const margin = Math.min(wanted, width / 4, height / 4);
  return Math.min(most, (width - 2 * margin) / bounds.width, (height - 2 * margin) / bounds.height);
}

/** How a pipeline stage (graph.layout 'rows') fits: little margin, and a little past 100 % where the frame has room. */
const stageFit = { margin: 12, most: 1.1 };

/** The point half way along a route's segments, measured along them. */
function routeMidpoint({ segments }) {
  const length = segment => Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y);
  let rest = segments.reduce((sum, segment) => sum + length(segment), 0) / 2;
  for (const segment of segments) {
    const span = length(segment);
    if (rest <= span) {
      const ratio = span ? rest / span : 0;
      return { x: segment.start.x + (segment.end.x - segment.start.x) * ratio, y: segment.start.y + (segment.end.y - segment.start.y) * ratio };
    }
    rest -= span;
  }
  return segments.at(-1)?.end ?? { x: 0, y: 0 };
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

function wireLanes(routes) {
  const corridors = new Map();
  for (const { edge, from, to } of routes) {
    if (to.x - from.x < facingDistance || edge.layout === 'upward') continue;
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
    const pitch = Math.min(14, Math.max(0, width - facingDistance) / intervals);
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
 * update(graph, { rows }) shows overlay rows (a Map from node ID to `{ kind, text, target?, action? }[]`)
 * at the end of each card; activating a row with a target calls follow(target). A palette choice shows
 * paletteChoice(id) and reports a change with choosePalette(id, value). onZoom(scale) reports a new zoom, and
 * onCamera() every pan or zoom, after which boxOnScreen(id) gives a card's new place. eventOrder() gives the design's
 * event type order, by which a refusal names the more general or more specific types a port would need.
 */
export function mountDiagramSurface(viewport, callbacks, { readOnly = false } = {}) {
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
  // The build bar and its parts boxes (diagram-parts.mjs), once attachPalette mounts them.
  let palette;
  let activePort;
  let activeRewire;
  let rejectedPort;
  let movingNode;
  let draggingTool = false;
  // Whether the press now ending moved the camera or dragged a card: its click must not change the selection.
  let panned = false;
  let previewPoint;
  let hoverPort;
  let reportedZoom;
  let boxes = new Map();
  const lineRoutes = createLineRoutes();
  // Where each line's caption stands, by its edge's id, and the shape of the line it stands beside.
  let captionPlaces = new Map();
  // A box shown shifted to line its ports up with a neighbour's (portAlignmentShifts) → that shift.
  const portShifts = new WeakMap();
  let drawingBounds;
  let overlayRows = new Map();
  let overlaySignature;
  // A camera the student has not moved yet keeps `entry`, how it opens ('corner', or 'width' for a connector's pipeline),
  // and follows the panels and the drawing as they settle (seatEntryCamera); any pan, zoom or fit drops it.
  let camera = { pan: { x: 0, y: 0 }, zoom: 1, entry: 'corner' };
  // The floating panels over the canvas, in client px, and the free area they leave (freeArea), cached per viewport frame.
  let obstacles = [];
  // Where the canvas was when the panels were last measured (client px): the panels and the canvas scroll together in
  // a scrolling workspace (a phone, a short window) or page, so the reported rectangles move with the canvas.
  let obstaclesFrame = { left: 0, top: 0 };
  let freeCache;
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
    // The viewport paints the grid and passes the camera on to the stage, so the dots move and scale with the cards.
    viewport.style.setProperty('--diagram-pan-x', `${pan.x}px`);
    viewport.style.setProperty('--diagram-pan-y', `${pan.y}px`);
    viewport.style.setProperty('--diagram-scale', zoom);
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
    callbacks.onCamera?.();
  }

  function panBy(dx, dy) {
    camera.pan.x += dx;
    camera.pan.y += dy;
    camera.entry = undefined;
    camera.fitted = false;
    drawCamera();
  }

  /** The viewport's inner box in client px. */
  function viewportFrame() {
    const box = viewport.getBoundingClientRect();
    return { left: box.left + viewport.clientLeft, top: box.top + viewport.clientTop,
      width: viewport.clientWidth, height: viewport.clientHeight };
  }

  /**
   * The largest part of the viewport no floating panel covers, in client px. It is computed once per set of panels and
   * viewport frame, not on every pointer move. An empty rectangle means the panels leave no room.
   */
  /** The panels' rectangles where they are now (client px), moved as far as the canvas moved since they were measured. */
  function currentObstacles(frame = viewportFrame()) {
    const dx = frame.left - obstaclesFrame.left;
    const dy = frame.top - obstaclesFrame.top;
    return dx || dy ? obstacles.map(rect => ({ ...rect, left: rect.left + dx, top: rect.top + dy })) : obstacles;
  }

  function freeArea() {
    const frame = viewportFrame();
    const key = `${frame.left} ${frame.top} ${frame.width} ${frame.height}`;
    if (freeCache?.key !== key) freeCache = { key, rect: largestFreeRect(frame, currentObstacles(frame)) };
    return freeCache.rect;
  }

  /** Where the canvas's work goes: the free area, or the whole viewport when the panels leave no room. */
  function workArea() {
    const free = freeArea();
    return free.width > 0 && free.height > 0 ? free : viewportFrame();
  }

  /** Whether the whole drawing, as the camera shows it, lies inside `area` (client px). */
  function drawingInside(area, frame) {
    const { x, y, width, height } = drawingBounds;
    const left = frame.left + camera.pan.x + x * camera.zoom;
    const top = frame.top + camera.pan.y + y * camera.zoom;
    return left >= area.left && top >= area.top && left + width * camera.zoom <= area.left + area.width
      && top + height * camera.zoom <= area.top + area.height;
  }

  /**
   * Seat a camera the student has not moved (`camera.entry`), on the first view of a scope and whenever the panels or
   * the viewport change until the student moves it. A connector's pipeline spans the width of the work area
   * (widthFitCamera, which may shrink to legibleZoom). Every other drawing shows at 100 %, so each control on it keeps
   * its 24 px target (WCAG 2.5.8): with no floating panels, or when the whole drawing fits the free area, the drawing's
   * origin sits at the free area's corner; otherwise its top-left starts viewMargin inside the free area, clear of the
   * panels, and the rest is reached by panning, Find, focus or *Fit diagram*. A drawing wholly inside the free area
   * stays put through a change that keeps it inside (a status message that grows the bottom row does not shift it); one
   * larger than the free area is anchored again, at its top-left, after every change.
   */
  function seatEntryCamera() {
    const frame = viewportFrame();
    if (!camera.entry || !drawingBounds || !frame.width || !frame.height) return;
    // A box opened for a moment (transient) may cover the drawing; the camera stays clear of the lasting panels only.
    const lasting = currentObstacles(frame).filter(rect => !rect.transient);
    const steady = largestFreeRect(frame, lasting);
    const area = steady.width > 0 && steady.height > 0 ? steady : frame;
    if (camera.seated && drawingInside(area, frame)) return;
    camera.seated = true;
    const origin = { x: area.left - frame.left, y: area.top - frame.top };
    if (camera.entry === 'width') {
      const fitted = widthFitCamera(drawingBounds, area.width);
      camera.zoom = fitted.zoom;
      camera.pan = { x: origin.x + fitted.pan.x, y: origin.y + fitted.pan.y };
      return;
    }
    const { x, y, width, height } = drawingBounds;
    const fits = x >= 0 && y >= 0 && x + width <= area.width - viewMargin && y + height <= area.height - viewMargin;
    camera.zoom = 1;
    camera.pan = fits || !lasting.length ? { ...origin } : { x: origin.x + viewMargin - x, y: origin.y + viewMargin - y };
  }

  // The lasting panels' boxes when a fitted camera last followed them.
  let lastingPanels = '[]';
  function setObstacles(rects) {
    obstacles = rects;
    const { left, top } = viewportFrame();
    obstaclesFrame = { left, top };
    freeCache = undefined;
    seatEntryCamera();
    // A fitted camera follows the lasting panels (a box opened for a moment does not move the drawing).
    const lasting = JSON.stringify(rects.filter(rect => !rect.transient).map(({ left, top, width, height }) => [left, top, width, height]));
    if (camera.fitted && lasting !== lastingPanels) fit();
    lastingPanels = lasting;
    drawCamera();
  }

  /**
   * The browser scrolls the viewport to bring a focused control into view. The camera holds every view position, so that
   * scroll becomes a pan and the viewport returns to its origin. This runs on the scroll event, and before a reveal
   * measures anything: otherwise the reveal pans from the scrolled position, the pan shrinks what the viewport can
   * scroll, and the browser takes back part of the pan when it clamps the scroll.
   */
  function absorbScroll() {
    const { scrollLeft, scrollTop } = viewport;
    if (!scrollLeft && !scrollTop) return;
    viewport.scrollTo(0, 0);
    panBy(-scrollLeft, -scrollTop);
  }

  viewport.addEventListener('scroll', absorbScroll);

  // The stage follows the UML editor's top-left transform contract. The pointer's drawing point
  // must stay fixed under the cursor when changing zoom.
  function zoom(factor, clientX, clientY) {
    const { zoom: oldZoom } = camera;
    // Zooming out stops at the whole drawing, as Fit shows it in the free part of the canvas.
    const area = workArea();
    const fitted = zoomToFit(drawingBounds, area.width, area.height, graph?.layout === 'rows' ? stageFit : undefined);
    const floor = Math.min(minimumZoom, fitted, oldZoom);
    const zoom = Math.max(floor, Math.min(maximumZoom, oldZoom * factor));
    if (zoom === oldZoom) return;
    const frame = viewportFrame();
    // Without a pointer, zoom about the middle of the part of the canvas the panels leave free.
    const anchorX = (clientX ?? area.left + area.width / 2) - frame.left;
    const anchorY = (clientY ?? area.top + area.height / 2) - frame.top;
    camera.pan.x = anchorX - (anchorX - camera.pan.x) * zoom / oldZoom;
    camera.pan.y = anchorY - (anchorY - camera.pan.y) * zoom / oldZoom;
    camera.zoom = zoom;
    camera.entry = undefined;
    camera.fitted = false;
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

  /** Fit the drawing at the largest unobstructed scale. A wide deployment and
   * a tall pipeline can use different rectangles between the same panels. */
  function fit() {
    const frame = viewportFrame();
    if (!frame.width || !frame.height) return;
    const bounds = drawingBounds ?? diagramBounds(geometry, boxes.values());
    const fitting = graph?.layout === 'rows' ? stageFit : undefined;
    const free = largestFreeRect(frame, currentObstacles(frame), (width, height) => zoomToFit(bounds, width, height, fitting));
    const area = free.width && free.height ? free : frame;
    camera.zoom = zoomToFit(bounds, area.width, area.height, fitting);
    camera.pan.x = area.left - frame.left + (area.width - bounds.width * camera.zoom) / 2 - bounds.x * camera.zoom;
    camera.pan.y = area.top - frame.top + (area.height - bounds.height * camera.zoom) / 2 - bounds.y * camera.zoom;
    camera.entry = undefined;
    // A fit holds: until the camera is moved, the frame's later sizes and panels are fitted again (reflow).
    camera.fitted = true;
    drawCamera();
  }

  /**
   * A pipeline stage's camera: the whole drawing fitted (fit), unless the frame is too narrow for that at `least` zoom.
   * Then the stage keeps `least`, starts with the card `start` at the free area's left edge (the drawing centred in the
   * height, or from the start card's row when it is taller) and is panned from there. Returns `{ zoom, whole }`.
   */
  function fitReadable({ least, start }) {
    const frame = viewportFrame();
    if (!frame.width || !frame.height) return { zoom: camera.zoom, whole: true };
    const bounds = drawingBounds ?? diagramBounds(geometry, boxes.values());
    const area = workArea();
    const widthFit = (area.width - 2 * stageFit.margin) / bounds.width;
    const heightFit = (area.height - 2 * stageFit.margin) / bounds.height;
    // Whole only when it fits both ways at `least` or more: a drawing too tall pans as one too wide does.
    if (Math.min(widthFit, heightFit) >= least) {
      fit();
      return { zoom: camera.zoom, whole: true };
    }
    const box = boxes.get(start) ?? [...boxes.values()].reduce((left, item) => (item.x < left.x ? item : left));
    camera.zoom = least;
    const fitsHeight = bounds.height * least <= area.height - 2 * stageFit.margin;
    const fitsWidth = bounds.width * least <= area.width - 2 * stageFit.margin;
    // The start card at the left of the free area, but no further than leaves the drawing's right end at its right; a
    // drawing that fits the width is centred in it.
    const leftmost = area.left - frame.left + area.width - stageFit.margin - (bounds.x + bounds.width) * least;
    camera.pan.x = fitsWidth ? area.left - frame.left + (area.width - bounds.width * least) / 2 - bounds.x * least
      : Math.max(area.left - frame.left + stageFit.margin - box.x * least, leftmost);
    // A drawing taller than the area starts at the start card's row; one that fits is centred.
    camera.pan.y = area.top - frame.top + (fitsHeight ? (area.height - bounds.height * least) / 2 - bounds.y * least
      : stageFit.margin - Math.max(bounds.y, box.y - stageFit.margin) * least);
    camera.entry = undefined;
    camera.fitted = false;
    drawCamera();
    return { zoom: least, whole: false, wide: !fitsWidth, tall: !fitsHeight };
  }

  function toStage(clientX, clientY) {
    const frame = layers.stage.getBoundingClientRect();
    return { x: (clientX - frame.left) / camera.zoom, y: (clientY - frame.top) / camera.zoom };
  }

  // Whether the last selection brought into view moved the drawing: only a pan the Studio made itself is then
  // adjusted, so a drawing the student placed under a panel stays where they put it.
  let selectionPanned = false;
  // The node of that selection, and how far the Studio has moved the drawing for it: a control that would be cramped
  // with the drawing where the student left it stays as it is, and only controls the Studio's own pans cramp count.
  let selectionNode;
  let studioPan = { dx: 0, dy: 0 };

  /**
   * Pan just enough to bring `element` 12 px inside the part of the canvas no panel covers. With `selection` (the
   * selected node brought into view), a pan the Studio has to make goes far enough that no control its pans for that
   * selection would cramp is left partly under a panel with less than 24 px of it to press (WCAG 2.5.8); with
   * `reveal` false, only that adjustment, after such a pan.
   * Returns whether the drawing moved.
   */
  function ensureVisible(element, { selection = false, reveal = true } = {}) {
    if (callbacks.fixedCamera?.()) return false;
    absorbScroll();
    const { left, top, width, height } = element.getBoundingClientRect();
    const target = { left, top, width, height };
    const area = workArea();
    const base = reveal ? revealDelta(target, area, []) : { dx: 0, dy: 0 };
    const adjust = selection && (reveal ? Boolean(base.dx || base.dy) : selectionPanned);
    const controls = adjust ? drawnControls() : [];
    const obstacles = currentObstacles().filter(rect => !rect.transient);
    const { dx, dy } = adjust ? clearPan({ base, target, area, controls, obstacles, since: studioPan }) : base;
    if (selection) studioPan = { dx: studioPan.dx + dx, dy: studioPan.dy + dy };
    if (dx || dy) panBy(dx, dy);
    return Boolean(dx || dy);
  }

  /** The boxes of the drawing's controls on screen (client px), each with its element. */
  function drawnControls() {
    return [...viewport.querySelectorAll('button')].map(element => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0)
      .map(({ element, box }) => ({ element, left: box.left, top: box.top, width: box.width, height: box.height }));
  }

  /** Bring node `id` into view; `fresh` for a selection just made, as against the same one after the panels moved. */
  function reveal(id, { fresh = false } = {}) {
    const card = cards.get(id)?.card;
    if (!card) return;
    if (fresh || id !== selectionNode) {
      selectionNode = id;
      selectionPanned = false;
      studioPan = { dx: 0, dy: 0 };
    }
    selectionPanned = ensureVisible(card, { selection: true }) || selectionPanned;
  }

  /**
   * After the panels moved, when bringing the selection into view panned the drawing: pan, if need be, so that no
   * control is left cramped under a panel, keeping node `id` (the selection) in view. Nothing moves to reveal the node.
   */
  function keepClear(id) {
    const card = cards.get(id)?.card;
    if (card) ensureVisible(card, { selection: true, reveal: false });
  }

  function revealTarget(target) {
    const element = target.kind === 'edge' ? edges.get(target.id)?.control
      : ports.get(diagramEndpointKey({ node: target.id, port: target.port }))?.control ?? cards.get(target.id)?.label;
    if (element) ensureVisible(element);
    return element;
  }

  /**
   * The element that draws `target` ({ kind, id, port? }) on the canvas, brought into view as a selected element is:
   * an edge's line, a node's port, or a node's card; null when the diagram does not draw it.
   */
  function showTarget(target) {
    const element = target.kind === 'edge' ? edges.get(target.id)?.control
      : target.port !== undefined ? ports.get(diagramEndpointKey({ node: target.id, port: target.port }))?.control
        : cards.get(target.id)?.card;
    if (!element) return null;
    ensureVisible(element);
    return element;
  }

  /** The drawn line of edge `id` (the path a pointer can press), brought into view; null when the diagram does not show it. */
  function lineFor(id) {
    const item = edges.get(id);
    // A read-only line has no pressable path; its drawn route stands for it.
    const line = [item?.hit, item?.route].find(path => path?.isConnected);
    if (!line) return null;
    ensureVisible(item.control);
    return line;
  }

  /** The client rectangle of node `id`'s card, or null when the diagram does not show it. */
  function boxOnScreen(id) {
    const card = cards.get(id)?.card;
    if (!card?.isConnected) return null;
    const { left, top, width, height } = card.getBoundingClientRect();
    return { left, top, width, height };
  }

  /** The box where the layout put it, before any shift that lines its ports up. */
  function unshifted(box) {
    const shift = portShifts.get(box);
    if (!shift) return box;
    return { ...box, y: box.y - shift, ...(box.local && { local: { ...box.local, y: box.local.y - shift } }) };
  }

  /** Where the element stands as placed; moves start from here, so a shift for wires never adds to a move. */
  function positionOf(id) {
    const box = boxes.get(id) && unshifted(boxes.get(id));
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
      return { ...toStage(pin.left + pin.width / 2, pin.top + pin.height / 2), reach: pin.width / 2 / camera.zoom };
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

  /** The port handles (+) that stand out of their cards, in drawing coordinates: captions keep clear of them as of cards. */
  function handleBoxes() {
    return [...layers.nodes.querySelectorAll('.studio-uml-extend')].filter(handle => handle.offsetParent).map(handle => {
      const frame = handle.getBoundingClientRect();
      return { ...toStage(frame.left, frame.top), width: frame.width / camera.zoom, height: frame.height / camera.zoom };
    });
  }

  /**
   * Put each selected line's "source" and "destination" words on a free side of their grip: below, else above, each
   * centered or shifted to one side of the grip, else beside it. The second word avoids the first, so on a short line
   * they land on opposite sides. With no free place, the place that covers the least wins. The chosen boxes join
   * `occupied`, so captions placed afterwards keep clear of them.
   */
  function placeGripRoles(grips, occupied) {
    for (const { grip, position } of grips) {
      const role = grip.querySelector('.studio-diagram-grip-role');
      if (!role) continue;
      grip.hidden = false; // A selected line shows its grips (markSelection); measure them as shown.
      const half = grip.offsetWidth / 2;
      const size = { width: role.offsetWidth + 4, height: role.offsetHeight + 4 };
      const slide = Math.max(0, size.width / 2 - half);
      const candidates = [['below', 1], ['above', -1]].flatMap(([side, sign]) => [0, slide, -slide].map(shift => ({
        side, shift, center: { x: position.x + shift, y: position.y + sign * (half + size.height / 2) },
      }))).concat([['right', 1], ['left', -1]].map(([side, sign]) => ({
        side, shift: 0, center: { x: position.x + sign * (half + size.width / 2), y: position.y },
      })));
      const covered = candidate => occupied.reduce((sum, other) => sum + sharedArea(diagramLabelBox(candidate.center, size), other), 0);
      const chosen = candidates.find(candidate => covered(candidate) === 0)
        ?? candidates.reduce((best, candidate) => (covered(candidate) < covered(best) ? candidate : best));
      grip.dataset.roleSide = chosen.side;
      grip.style.setProperty('--grip-role-shift', `${chosen.shift}px`);
      occupied.push(diagramLabelBox(chosen.center, size));
    }
  }

  /**
   * Cards sit on the layout grid while their ports sit at heights their text decides, so the grid alone can leave a
   * wire a few units short of straight. Shift those cards for display (portAlignmentShifts), and their wire ends
   * with them. Only wires between facing card sides count: the others turn corners anyway.
   */
  function alignPorts(routes) {
    const wires = routes.filter(({ edge, from, to }) => edge.from.node !== edge.to.node && edge.layout !== 'upward' &&
      (edge.layout === 'return' ? from.x - to.x : to.x - from.x) >= facingDistance)
      .map(({ edge, from, to }) => ({ from: { node: edge.from.node, y: from.y }, to: { node: edge.to.node, y: to.y } }));
    const fixed = new Set([...cards.values()].filter(item => item.contained?.length).map(item => item.node.id));
    const shifts = portAlignmentShifts(boxes, wires, { tolerance: geometry.SNAP_GRID / 2, fixed });
    for (const [id, shift] of shifts) {
      const box = boxes.get(id);
      const shown = { ...box, y: box.y + shift, ...(box.local && { local: { ...box.local, y: box.local.y + shift } }) };
      portShifts.set(shown, shift);
      boxes.set(id, shown);
      setPosition(cards.get(id).card, shown.local ?? shown);
    }
    for (const wire of routes) {
      wire.from = { ...wire.from, y: wire.from.y + (shifts.get(wire.edge.from.node) ?? 0) };
      wire.to = { ...wire.to, y: wire.to.y + (shifts.get(wire.edge.to.node) ?? 0) };
    }
  }

  /** Each line's shape by its edge's id, for the ends measured on the page. */
  function routeShapes(routes, dragging) {
    const shifts = wireLanes(routes);
    const filteredSources = new Set(routes.filter(({ edge }) => hasSubscriberFilter(edge))
      .map(({ edge }) => diagramEndpointKey(edge.from)));
    const lines = routes.map(({ edge, from, to, offset }) => ({
      id: edge.id, from, to, source: edge.from.node, target: edge.to.node,
      sourcePort: diagramEndpointKey(edge.from), targetPort: diagramEndpointKey(edge.to), offset, upward: edge.layout === 'upward',
      laneShift: shifts.get(edge.id), firstElbow: filteredSources.has(diagramEndpointKey(edge.from)) ? .28 : undefined,
    }));
    const standing = [...cards.values()].filter(item => !item.parent).map(item => item.node.id);
    const shapes = lineRoutes(lines, new Map(standing.map(id => [id, boxes.get(id)])), { dragging });
    // A stage in columns has narrow gaps, where a line's way out of its port can run past its turn and come back.
    if (!graph?.columns) return shapes;
    return new Map([...shapes].map(([id, shape]) => [id, shape.segments.length < 3 ? shape
      : diagramStraightened([shape.segments[0].start, ...shape.segments.map(segment => segment.end)])]));
  }

  /** Put every card, line and caption in its place. While the card `dragged` is on its way, all that it does not concern stays. */
  function drawPositions({ dragged } = {}) {
    for (const [id, box] of boxes) boxes.set(id, unshifted(box));
    for (const [id, box] of boxes) setPosition(cards.get(id).card, box.local ?? box);
    // An upward line (a generalization) leaves its child's top edge and enters its parent's bottom edge, each line at
    // its own point.
    const upwardEnds = upwardLineEnds([...edges.values()].map(({ edge }) => edge)
      .filter(edge => edge.layout === 'upward' && boxes.has(edge.from.node) && boxes.has(edge.to.node))
      .map(edge => ({ id: edge.id, from: edge.from.node, to: edge.to.node })), boxes);
    const routes = [];
    for (const item of edges.values()) {
      const { edge, control } = item;
      if (['containment', 'internal'].includes(edge.presentation)) continue;
      // A return row runs right to left: it leaves its source's left side and enters its target's right side. An upward
      // line (a generalization) runs between the points upwardLineEnds gave it.
      const returning = edge.layout === 'return';
      const upward = edge.layout === 'upward' && upwardEnds.get(edge.id);
      const from = upward ? upward.from : anchor(edge.from, returning ? 'input' : 'output');
      const to = upward ? upward.to : anchor(edge.to, returning ? 'output' : 'input');
      control.hidden = !from || !to || (edge.readOnly && !edge.label && !edge.proposalChange);
      if (from && to) routes.push({ ...item, from, to });
    }
    alignPorts(routes);
    const bounds = diagramBounds(geometry, boxes.values());
    const occupied = [...boxes.values(), ...handleBoxes()];
    const selectedGrips = [];
    const structureFrame = drawStructureFrame(bounds);
    if (structureFrame) {
      const { x, y, width, height } = structureFrame;
      occupied.push({ x, y: y + height - 2, width, height: 4 });
    }
    const shapes = routeShapes(routes, dragged !== undefined);
    const drawn = [];
    for (const { edge, from, to, route, head, hit, control, grips } of routes) {
      const shape = shapes.get(edge.id);
      route.setAttribute('d', shape.path);
      hit.setAttribute('d', shape.path);
      head?.setAttribute('d', diagramArrowheads(shape, from, to, edge.bidirectional));
      if (selection?.kind === 'edge' && selection.id === edge.id) {
        for (const [end, grip] of grips) {
          const position = diagramGripPosition(shape, end);
          if (!position) continue;
          setPosition(grip, position);
          occupied.push(diagramLabelBox(position, { width: 30, height: 30 }));
          selectedGrips.push({ grip, position });
        }
      }
      drawn.push({ id: edge.id, shape, control, nearDestination: hasSubscriberFilter(edge), onLine: edge.notation === 'pipe' });
    }
    placeGripRoles(selectedGrips, occupied);
    const lines = drawn.flatMap(({ shape }) => shape.segments);
    const before = captionPlaces;
    captionPlaces = new Map();
    const inTheWay = dragged === undefined ? null : boxes.get(dragged);
    for (const { id, shape, control, nearDestination, onLine } of drawn) {
      if (control.hidden) continue;
      const labelSize = {
        width: control.offsetWidth + 4, height: control.offsetHeight + 4,
      };
      const last = before.get(id);
      const stays = inTheWay && last?.shape === shape && !geometry.overlaps(diagramLabelBox(last.position, labelSize), inTheWay);
      // A pipeline stage's pipe has no caption: its control (a ring while a pipe is being chosen) sits on its line.
      const position = onLine ? routeMidpoint(shape) : stays ? last.position
        : diagramRouteLabel(geometry, shape, occupied, labelSize, lines, control.dataset.branch, nearDestination);
      captionPlaces.set(id, { shape, position });
      setPosition(control, position);
      // A control on its own line takes no room of its own: the line is in the drawing already, and the fit stays the
      // same whatever size the control has now (a ring while a pipe is chosen).
      if (!onLine) occupied.push(diagramLabelBox(position, labelSize));
    }
    // A pipeline's rows keep a band of words under each card (diagram-flow.mjs): the last row's is part of the drawing.
    const bands = graph?.layout === 'rows' && !graph.columns ? [...boxes.values()].map(box => ({ x: box.x, y: box.y + box.height, width: box.width, height: pipelineBand })) : [];
    // Lines that are not pipes run above a pipeline's top row (graph.bypassRoom): the drawing keeps that room.
    if (graph?.sampleRoom && boxes.size) {
      const bottom = Math.max(...[...boxes.values()].map(box => box.y + box.height));
      bands.push({ x: Math.min(...[...boxes.values()].map(box => box.x)), y: bottom, width: 1, height: graph.sampleRoom });
    }
    if (graph?.bypassRoom && boxes.size) {
      const top = Math.min(...[...boxes.values()].map(box => box.y));
      bands.push({ x: Math.min(...[...boxes.values()].map(box => box.x)), y: top - graph.bypassRoom, width: 1, height: graph.bypassRoom });
    }
    drawingBounds = diagramBounds(geometry, [...occupied, ...lines, ...bands, ...(structureFrame ? [structureFrame] : [])]);
    drawPreview();
  }

  function reflow() {
    if (pointer.isDragging()) return;
    boxes = arrange(positions);
    drawCamera();
    drawPositions();
    seatEntryCamera();
    // A fitted camera the student has not moved is fitted to the frame's size now: the last measured size wins, not the
    // size the frame had when the fit was asked for (a board's frame settles a moment after its first fit).
    if (camera.fitted) fit();
    drawCamera();
  }

  function arrange(saved) {
    const baseGap = graph?.notation === 'state'
      ? Math.max(112, ...[...edges.values()].filter(({ edge }) => !edge.readOnly && edge.presentation !== 'internal')
        .map(({ control }) => control.offsetWidth + 30))
      : graph?.internalStructure ? 136
        // A connector's pipeline has up to seven columns and no captions between them; so has a pipeline stage's.
        : graph?.notation === 'connector' ? 56 : graph?.columns ? 28 : graph?.layout === 'rows' ? 28 : undefined;
    const filtered = [...edges.values()].filter(({ edge }) => hasSubscriberFilter(edge));
    // Keep enough of the inbound leg free for the subscriber's own caption and its port handle.
    const gap = filtered.length ? Math.max(baseGap ?? 112, ...filtered.map(({ control }) => control.offsetWidth + 100)) : baseGap;
    const balance = ['component', 'activity'].includes(graph?.notation) && graph.edges.length > 0;
    const links = [...edges.values()].filter(item => ['network-link', 'site-link'].includes(item.edge.kind));
    // Site frames keep room for a site link caption before the first link exists, so a frame placed now stays usable.
    const linkRoom = graph?.nodes.some(node => node.notation === 'site') ? 180 : 112;
    const deviceGap = links.length || linkRoom > 112 ? Math.max(linkRoom, ...links.map(({ control }) => control.offsetWidth + 40)) : undefined;
    // A stage in columns (pipeline-connectors.mjs) keeps its rows close: no words stand under its cards.
    return diagramBoxes([...cards.values()], saved, { gap, deviceGap, balance, topInset: graph?.internalStructure ? 32 : 0,
      grid: geometry.SNAP_GRID, ...(graph?.columns && { stageRowGap: 14 }) });
  }

  function select(kind, id) {
    callbacks.select({ kind, id });
  }

  /** Draw a line and its arrowheads over all others. */
  function drawLast({ route, hit, head }) {
    if (route.parentNode !== layers.routes) return;
    layers.routes.append(route, hit);
    if (head) layers.heads.append(head);
  }

  function markSelection() {
    for (const [id, { card, label }] of cards) {
      const selected = selection?.kind === 'node' && id === selection.id;
      card.classList.toggle('is-selected', selected);
      if (label.tagName === 'BUTTON') label.setAttribute('aria-pressed', selected);
    }
    for (const [id, { control, hit, route, head, edge, grips }] of edges) {
      const selected = selection?.kind === 'edge' && id === selection.id;
      if (!edge.readOnly) control.setAttribute('aria-pressed', selected);
      control.classList.toggle('is-selected', selected);
      for (const shape of [route, head]) shape?.classList.toggle('is-selected', selected);
      if (selected) drawLast({ route, hit, head });
      for (const grip of grips.values()) grip.hidden = !selected;
    }
  }

  function markProblems(marks) {
    function mark(visual, control, key) {
      const messages = marks?.get(key);
      visual.classList.toggle('has-model-error', Boolean(messages));
      // A control's own description (a type card's text) stays, ahead of any problem.
      const described = [control.dataset.describedBy, ...(messages ?? [])].filter(Boolean);
      if (described.length) control.setAttribute('aria-describedby', described.join(' '));
      else control.removeAttribute('aria-describedby');
    }
    // A stage may draw an open end on purpose (a bus nobody is on yet): its card shows no problem (`quietProblems`).
    for (const [id, { card, label }] of cards) mark(card, label, card.dataset.quietProblems === 'true' ? null : id);
    for (const [key, { control }] of ports) mark(control, control, key);
    for (const [id, { route, head, hit, control }] of edges) {
      mark(route, control, id);
      for (const shape of [head, control]) shape?.classList.toggle('has-model-error', Boolean(marks?.has(id)));
      if (marks?.has(id)) drawLast({ route, hit, head });
    }
  }

  function connectionBetween(first, second) {
    if (activeRewire) return { issue: rewireIssue(second) };
    const direction = first.port.direction === 'output' ? 'input' : 'output';
    const anchor = namedEndpoint(first.endpoint, cards);
    const subject = cards.get(first.endpoint.node).node.kind === 'connector-instance' ? `Connector role ${anchor}` : `A connection at ${anchor}`;
    const mismatch = portMismatch(subject, direction, first.port.event, namedEndpoint(second.endpoint, cards), second.port,
      callbacks.eventOrder?.());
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
    for (const { route, head, grips, edge } of edges.values()) {
      const moving = activeRewire?.id === edge.id;
      for (const shape of [route, head]) shape?.classList.toggle('is-rewiring', moving);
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
    const targetCard = content?.closest('[data-diagram-node]');
    // A watchdog's port dropped anywhere on a card watches that card's component: the card, not a port, is the target.
    if (targetCard && callbacks.watchesFrom?.(activePort.endpoint)) {
      const start = activePort.endpoint;
      endConnection();
      callbacks.watch(start, targetCard.dataset.diagramNode);
      return;
    }
    if (exact) { connectTo(ports.get(exact)); return; }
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
      studio: viewport.closest('[data-architecture-studio]'),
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
    drawPositions({ dragged: transient ? id : undefined });
  }

  /** Save a move. A keyboard move selects the element; a drag only moves it and leaves the selection as it was. */
  function commitMove(id, point, { selectMoved = true } = {}) {
    renderMove(id, point);
    callbacks.position(id, point);
    if (selectMoved) select('node', id);
    callbacks.announce?.(`Moved ${cards.get(id).node.label}.`);
  }

  /** Move an element by whole grid steps, so the Move buttons reach every place a drag can. */
  function moveBy(id, columns, rows) {
    const initial = positionOf(id);
    if (!initial) return;
    clearPlacement();
    const step = geometry.SNAP_GRID;
    commitMove(id, diagramPosition(geometry, { x: initial.x + columns * step, y: initial.y + rows * step }));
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

  /** Allocate the dragged occurrence to `target`; `selectMoved` false (a drag) leaves the selection as it was. */
  function allocateAt(card, bindings, target, topLeft, { selectMoved = true } = {}) {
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
      commitMove(card.node.id, local, { selectMoved });
    } else if (bindings.every(edge => edge.to.node === target.node.id)) {
      callbacks.announce?.(`Already assigned to ${target.node.label}.`);
    } else {
      callbacks.allocate(bindings.map(edge => edge.from), { node: target.node.id, port: 'allocation' }, local, { selectMoved });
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
      begin: () => {
        // The click that ends this press must not select the card: dragging moves it without opening its properties.
        panned = true;
        viewport.classList.add('is-dragging');
      },
      move: next => {
        if (!bindings.length) return renderMove(id, destination(next, true), true);
        const target = deploymentDropHost(document, next, cards, card);
        markDropDevice(card, target);
        layers.placement.setAttribute('d', diagramPlacementOutline(topLeft(next), { ...box, notation: card.node.notation }));
      },
      finish: next => {
        viewport.classList.remove('is-dragging');
        if (bindings.length) allocateAt(card, bindings, deploymentDropHost(document, next, cards, card), topLeft(next), { selectMoved: false });
        else commitMove(id, destination(next), { selectMoved: false });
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
      begin: () => {
        panned = true;
        viewport.classList.add('is-panning');
      },
      move: next => {
        camera.pan = { x: initial.x + next.clientX - clientX, y: initial.y + next.clientY - clientY };
        camera.entry = undefined;
        camera.fitted = false;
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
    // The host may take focus on to the new element's first field, as for a new component type's name.
    if (callbacks.focusAdded?.(added)) reveal(added);
    else focusItem(added);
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
    // While a diagram has no hand-placed elements, the automatic layout places the new one too.
    if (!Object.keys(positions).length) {
      add(id);
      return;
    }
    // Into the part of the canvas the panels leave free; when they leave none, at the middle of the viewport.
    const free = freeArea();
    const room = free.width > 0 && free.height > 0;
    const frame = room ? free : viewportFrame();
    const visible = { ...toStage(frame.left + 12, frame.top + 12), width: (frame.width - 24) / camera.zoom,
      height: (frame.height - 24) / camera.zoom };
    const preferred = !room ? toStage(frame.left + frame.width / 2, frame.top + frame.height / 2)
      : boxes.size ? toStage(frame.left + frame.width * .32, frame.top + Math.min(160, frame.height * .33))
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

  /** A tool dropped here lands on the canvas: inside the viewport and on no panel, while the panels leave room. */
  function receivesDrop(event) {
    const within = rect => geometry.containsPoint({ x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      event.clientX, event.clientY);
    const free = freeArea();
    return within(viewportFrame()) && free.width > 0 && free.height > 0 && !currentObstacles().some(within);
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
    if (palette && graph) palette.render(graph.palette ?? []);
  }

  /** Show the view's tools in the build bar inside `container`, whose parts place, drag and choose through this surface. */
  function attachPalette(container) {
    // Esc during a drag from the bar or a box cancels the drag, before it can close a box.
    container.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !draggingTool) return;
      cancel();
      event.preventDefault();
    });
    palette = mountDiagramParts(container, {
      place: placeTool,
      drag: dragTool,
      choose: (id, value) => callbacks.choosePalette?.(id, value),
      chosen: id => callbacks.paletteChoice?.(id),
    });
    renderPalette();
  }

  /** Close the parts boxes, as for another view. */
  function closePalette() {
    palette?.close();
  }

  /** Focus an available tool of the view, opening the box that holds it. Answers whether there was one to focus. */
  function focusPaletteTool(toolId) {
    return Boolean(palette?.focusTool(toolId));
  }

  function restoreFocus(previous) {
    if (!previous) return;
    for (const key of ['diagramSelectNode', 'diagramPort', 'diagramEdge', 'diagramOpen', 'diagramGrip', 'diagramLink']) {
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
      const item = diagramNode(document, node, { idPrefix: layers.idPrefix });
      cards.set(node.id, item);
      resize.observe(item.card);
      for (const port of item.ports) {
        if (readOnly) port.control.disabled = true;
        ports.set(port.control.dataset.diagramPort, { ...port, endpoint: { node: node.id, port: port.port.id } });
      }
    }
    const parallel = new Map();
    const captions = new Set();
    if (graph.notation === 'deployment') containDeploymentItems(document, cards);
    for (const edge of graph.edges) {
      const name = edge.name ?? `${edge.label || 'Transition'}: ${namedEndpoint(edge.from, cards)} to ${namedEndpoint(edge.to, cards)}`;
      const pair = JSON.stringify([edge.from.node, edge.to.node]);
      const index = parallel.get(pair) ?? 0;
      parallel.set(pair, index + 1);
      const drawnEdge = readOnly && edge.rewire ? { ...edge, rewire: [] } : edge;
      const item = { ...diagramEdge(document, layers.markerIds, drawnEdge, name), offset: index * parallelGap };
      const caption = sharedCaption(edge);
      if (!edge.proposalChange && (edge.caption === false || (caption && captions.has(caption.key)))) {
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
          const visibleLabel = edge.record.role || edge.proposalChange ? assignment : 'Allocation';
          item.control.textContent = visibleLabel;
          const description = edge.record.role ? assignment : `Allocation on ${hostName}`;
          item.control.setAttribute('aria-label', `${description}, resource allocation for ${namedEndpoint(edge.from, cards)}`);
        }
        cards.get(edge.from.node)?.compartment.append(item.control);
      }
      markProposalEdge(item);
    }
    const externalEdges = [...edges.values()].filter(({ edge }) => !['containment', 'internal'].includes(edge.presentation));
    layers.nodes.replaceChildren(...[...cards.values()].filter(item => !item.parent).map(item => item.card));
    layers.routes.replaceChildren(...externalEdges.flatMap(item => item.edge.readOnly ? [item.route] : [item.route, item.hit]));
    layers.heads.replaceChildren(...externalEdges.flatMap(item => item.head ?? []));
    layers.edgeControls.replaceChildren(...externalEdges.flatMap(item => [item.control, ...item.grips.values()]));
    activePort = armed && ports.get(armed);
    hoverPort = null;
    markPorts();
    return focused;
  }

  /** Put each card's overlay rows at its end; a device keeps them in its header, above its contents. */
  function renderOverlays(rows = new Map(), rebuilt = false) {
    const signature = JSON.stringify([...rows]);
    if (!rebuilt && signature === overlaySignature) return;
    overlaySignature = signature;
    overlayRows = rows;
    for (const [id, item] of cards) {
      item.overlay?.remove();
      item.overlay = diagramOverlay(document, item.node, rows.get(id));
      if (item.overlay) (item.header ?? item.card).append(item.overlay);
    }
  }

  function overlayTarget(link) {
    const separator = link.lastIndexOf('#');
    return overlayRows.get(link.slice(0, separator))?.[Number(link.slice(separator + 1))]?.target;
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
      camera = previous ?? { pan: { x: 0, y: 0 }, zoom: 1, entry: next.notation === 'connector' ? 'width' : 'corner' };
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
    renderOverlays(options.rows, changed);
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
    // Only the click that ends a moving press (a pan or a drag) is skipped; the flag is read once and cleared, and a
    // keyboard click (detail 0) never ends a press.
    const pressMoved = panned && event.detail > 0;
    panned = false;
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
    const link = event.target.closest('[data-diagram-link]');
    if (link && !activeRewire && !activePort) {
      const target = overlayTarget(link.dataset.diagramLink);
      if (target) callbacks.follow?.(target);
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
    if (!target) {
      if (activePort) finishConnection(event);
      // A press on bare canvas (not the end of a pan, not on a control) ends the selection.
      else if (!pressMoved && !event.target.closest('button, a, input, select, textarea, summary, [role="menu"]')) {
        callbacks.select(null);
      }
      return;
    }
    const { diagramSelectNode: node, diagramPort: port, diagramEdge: edge, diagramOpen: open } = target.dataset;
    if (node) {
      // A press that dragged the card (or panned) ends with this click: it moves, it does not select.
      if (pressMoved) return;
      select('node', node);
      reveal(node);
    }
    else if (edge) select('edge', edge);
    else if (open) callbacks.open?.(cards.get(open).node.open);
    else if (readOnly) return;
    else if (activePort) connectTo(ports.get(port));
    else startConnection(ports.get(port));
  });

  viewport.addEventListener('pointerdown', event => {
    // Once the student works on the canvas, the camera stays where they left it.
    camera.entry = undefined;
    camera.fitted = false;
    panned = false;
    if (readOnly) {
      if (!event.target.closest('button, [data-diagram-edge]')) dragPan(event);
      return;
    }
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
    else if (event.target.closest('[data-diagram-open], [data-diagram-edge], [data-diagram-link]')) return;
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
    if (readOnly || event.defaultPrevented) return;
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

  return { update, fit, fitReadable, zoom, panBy, positionOf, place, placeTool, attachPalette, closePalette, focusPaletteTool, moveBy, reveal, keepClear, lineFor, boxOnScreen, cancel, setObstacles, currentObstacles, freeArea,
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
    revealTarget,
    showTarget,
    focusTarget(target) { revealTarget(target)?.focus(); },
    addAt: add, placementAt: pointerPlacement, placementNear, focusItem,
    startReconnect, chooseAttachment: () => chooseAttachment() };
}

// Overlays relate the views without merging them. The Architecture and Deployment diagrams stay pure
// views; on request, a card gains rows from another view: where a component runs (Allocation), where a
// workload arrives or completes (Workloads), and what the last run measured (Results). overlayRows is
// pure (a diagram projection and its sources in, rows per node out); mountStudioOverlays renders the
// toolbar control and keeps the choices for the page session only.
import { connectorInstanceNode } from './diagram-connectors.mjs';
import { connectorCrossings } from './diagram-network.mjs';
import { availabilityRows, watchRows } from './availability-results.mjs';
import { hostRows, timeRows } from './result-findings.mjs';
import { count, percent } from './result-numbers.mjs';
import { isAvailabilityView } from './monitoring-filter.mjs';

const workloadView = { kind: 'workload' };
const deploymentView = { kind: 'deployment' };
// Counts and times read as they do in the Results time table, so a row and its table cell agree.
const grouped = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const ms = value => `${grouped.format(value)} ms`;

/** The overlays, in the order their rows appear on a card. */
export const overlayKinds = ['allocation', 'workloads', 'results'];

const memberNodeId = (graph, memberId) => graph.nodes.find(node =>
  (node.kind === 'instance' || node.kind === 'assembly') && node.record.id === memberId)?.id;

/** One result row on a component: completed services (over all runs), mean waiting and processing. */
export function componentResultText(row) {
  const parts = [`${grouped.format(row.completed)} served`];
  if (isNumber(row.waitingMs)) parts.push(`wait ${ms(row.waitingMs)}`);
  if (isNumber(row.processingMs)) parts.push(`work ${ms(row.processingMs)}`);
  if (row.rejected > 0) parts.push(`${grouped.format(row.rejected)} rejected`);
  if (row.replicas > 1) parts.push(`${grouped.format(row.replicas)} replicas`);
  return parts.join(' · ');
}

function connectorResultText(row) {
  const parts = [`${grouped.format(row.completed)} delivered`, isNumber(row.waitingMs) ? `wait ${ms(row.waitingMs)}` : 'not buffered'];
  if (row.rejected > 0) parts.push(`${grouped.format(row.rejected)} dropped`);
  return parts.join(' · ');
}

/**
 * What a component that can fail adds to its result row: its uptime, mean time to repair and, with a warm spare, the
 * mean takeover gap, from its row of `availabilityRows`. Null while it has not failed, so a run without failures adds nothing.
 */
export function availabilityResultText(row) {
  if (!row.failures) return null;
  const parts = [];
  if (isNumber(row.uptime)) parts.push(`up ${percent(row.uptime)}`);
  if (isNumber(row.repairMs)) parts.push(`repaired in ${ms(row.repairMs)}`);
  if (isNumber(row.spares?.gap.meanMs)) parts.push(`takeover in ${ms(row.spares.gap.meanMs)}`);
  return parts.length ? parts.join(' · ') : null;
}

/** A watchdog's result row from its rows of `watchRows`: detections and unnecessary restarts, null before its first check. */
export function watchdogResultText(watches) {
  if (!watches.some(watch => watch.checksSent > 0)) return null;
  const detected = watches.reduce((total, watch) => total + watch.detected, 0);
  const restarts = watches.reduce((total, watch) => total + watch.unnecessaryRestarts, 0);
  return `${grouped.format(detected)} detected · ${count(restarts, 'unnecessary restart')}`;
}

/**
 * A host's share of busy lanes, rounded as the Host utilization table rounds it, and how many jobs its scheduling
 * policy started ahead of earlier arrivals when it did.
 */
export function hostResultText(host) {
  const busy = isNumber(host.utilization) ? `${Math.round(host.utilization * 100)}% busy` : 'Utilization unavailable';
  return host.reordered > 0 ? `${busy} · ${grouped.format(host.reordered)} ahead of earlier arrivals` : busy;
}

/**
 * A tagged value on each connector node whose ends run on different hosts. A plain connection is a line, which carries
 * no rows; its properties name the crossing instead.
 */
function crossingRows(graph, model) {
  return graph.nodes.filter(node => node.kind === 'connector-instance').flatMap(node =>
    connectorCrossings(model, node.record).map(crossing => ({
      node: node.id, row: { kind: 'allocation', text: `{crosses ${crossing.fromHost} to ${crossing.toHost}}` },
    })));
}

function allocationRows(graph, view, { model }) {
  if (view.kind !== 'topology') return [];
  return [...graph.nodes.flatMap(node => {
    const target = { view: deploymentView, kind: 'node', id: node.id };
    const action = `Open ${node.label} in Deployment`;
    if (node.kind === 'instance') return [{ node: node.id, row: { kind: 'allocation', text: `{host = ${node.record.host}}`, target, action } }];
    if (node.kind === 'assembly') {
      return Object.entries(node.record.hosts ?? {}).map(([role, host]) => ({ node: node.id, row: { kind: 'allocation', text: `{${role} = ${host}}`, target, action } }));
    }
    return [];
  }), ...(model ? crossingRows(graph, model) : [])];
}

function workloadRows(graph, view, { model }) {
  return model.workloads.flatMap(workload => {
    const target = { view: workloadView, kind: 'node', id: `workload:${workload.id}` };
    const action = `Open workload ${workload.id}`;
    return [['arrives at', workload.target], ['completes at', workload.completion]].flatMap(([verb, address]) => {
      if (!address) return [];
      const [member, port] = address.split('.');
      const node = memberNodeId(graph, member);
      return node ? [{ node, row: { kind: 'workloads', text: `${workload.id} ${verb} ${port}`, target, action } }] : [];
    });
  });
}

/** A measured element shows on its own card; a nested one on the top-level assembly that holds it. */
function placeMeasured(graph, reference, ownNode) {
  const [top, ...rest] = reference.split('/');
  if (!rest.length) return graph.nodes.some(node => node.id === ownNode(top)) ? { node: ownNode(top), prefix: '' } : null;
  const node = memberNodeId(graph, top);
  return node ? { node, prefix: `${rest.join('/')}: ` } : null;
}

function resultRows(graph, view, { inspection, result }) {
  if (!result || !inspection) return [];
  if (view.kind === 'deployment') {
    return hostRows(result).filter(host => graph.nodes.some(node => node.id === `host:${host.id}`))
      .map(host => ({ node: `host:${host.id}`, row: { kind: 'results', text: hostResultText(host) } }));
  }
  if (view.kind !== 'topology') return [];
  const own = { component: id => memberNodeId(graph, id), connector: connectorInstanceNode };
  // Time-table order puts the longest waits first; on a card, rows follow the authored order of the members.
  const rows = timeRows(result, inspection).filter(row => own[row.kind])
    .sort((left, right) => left.id.localeCompare(right.id));
  const text = isAvailabilityView(view) ? availabilityText(result, inspection) : measuredText;
  return rows.flatMap(row => {
    const place = placeMeasured(graph, row.id, own[row.kind]);
    if (!place) return [];
    return [{ node: place.node, row: { kind: 'results', text: `${place.prefix}${text(row)}` } }];
  });
}

/** The result text of a measured element in the Architecture: a component's services and a connector's deliveries. */
function measuredText(row) {
  return row.kind === 'component' ? componentResultText(row) : connectorResultText(row);
}

/**
 * The result text of a measured element in the Availability view: a watchdog's detections once it has checked, and a
 * component's services followed by its uptime and repair time once it has failed (spec section 6).
 */
function availabilityText(result, inspection) {
  const availability = new Map(availabilityRows(result, inspection).map(row => [row.id, row]));
  const watches = watchRows(result, inspection);
  return row => {
    if (row.kind !== 'component') return measuredText(row);
    const own = watches.filter(watch => watch.watchdog === row.id);
    const watchdog = own.length && watchdogResultText(own);
    if (watchdog) return watchdog;
    const uptime = availability.has(row.id) && availabilityResultText(availability.get(row.id));
    return uptime ? `${measuredText(row)} · ${uptime}` : measuredText(row);
  };
}

const overlaySources = { allocation: allocationRows, workloads: workloadRows, results: resultRows };

function rowsByNode(entries) {
  const rows = new Map();
  for (const { node, row } of entries) {
    if (!rows.has(node)) rows.set(node, []);
    rows.get(node).push(row);
  }
  return rows;
}

/**
 * Rows per node for the active overlays: `{ kind, text, target?, action? }`, where `target` is a diagram
 * location that `action` names. Only the top-level Architecture and Deployment diagrams carry rows.
 * `sources` holds `model`, plus `inspection` and `result` of a current run for the Results overlay.
 */
export function overlayRows(graph, view, { active = new Set(), ...sources } = {}) {
  if (view.assembly !== undefined || !['topology', 'deployment'].includes(view.kind)) return new Map();
  return rowsByNode(overlayKinds.filter(kind => active.has(kind)).flatMap(kind => overlaySources[kind](graph, view, sources)));
}

/** Merge row maps from several sources; a node keeps the rows of each source in the order given. */
export function combineRows(...maps) {
  const rows = new Map();
  for (const map of maps) for (const [node, list] of map) rows.set(node, [...(rows.get(node) ?? []), ...list]);
  return rows;
}

const unavailableReasons = {
  results: 'No current results: they show here after the next run.',
  allocation: 'Deployment shows allocation itself.',
};

/**
 * The Overlays control in the diagram toolbar. `host.change(active)` receives the checked overlays.
 * update({ view, resultsCurrent }) shows the control for the top-level Architecture and Deployment views
 * and enables the overlays that apply there; show(kind) checks one and set(kind, on) switches one. Results stays checked
 * once the student checks it: its rows show while results are current and hide while there are none (clearResults),
 * with the reason beside it. Without `remember` (a session that is not saved, as on the tour page) the markup's
 * defaults stand and the stored choice is neither read nor written.
 */
/** The overlays a student checked, remembered in this browser (listed on /cookies/ and /settings/). */
export const overlaysStorageKey = 'architecture-studio-overlays';

function readOverlays(window) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(overlaysStorageKey) ?? 'null');
    return Array.isArray(stored) ? new Set(stored.filter(kind => overlayKinds.includes(kind))) : null;
  } catch {
    return null;
  }
}

function writeOverlays(window, checked) {
  try {
    window.localStorage.setItem(overlaysStorageKey, JSON.stringify(overlayKinds.filter(kind => checked.has(kind))));
  } catch {
    // Without storage the overlays still work for this visit.
  }
}

export function mountStudioOverlays(root, host, { remember: remembering = true } = {}) {
  const control = root.querySelector('[data-studio-overlays]');
  const boxes = new Map([...control.querySelectorAll('input[type="checkbox"]')].map(box => [box.value, box]));
  const window = root.ownerDocument.defaultView;
  // The overlays checked on the last visit come back checked; with nothing stored, the markup's defaults stand.
  const remembered = remembering ? readOverlays(window) : null;
  if (remembered) for (const [kind, box] of boxes) box.checked = remembered.has(kind);
  const remember = () => {
    if (remembering) writeOverlays(window, new Set([...boxes].filter(([, box]) => box.checked).map(([kind]) => kind)));
  };
  const reasons = new Map([...boxes.keys()].map(kind => [kind, control.querySelector(`[data-studio-overlay-reason="${kind}"]`)]));
  let resultsCurrent = false;
  let view = { kind: 'topology' };

  const active = () => new Set([...boxes]
    .filter(([kind, box]) => box.checked && !box.disabled && (kind !== 'results' || resultsCurrent)).map(([kind]) => kind));
  const notify = () => host.change(active());

  function render() {
    control.hidden = view.assembly !== undefined || !['topology', 'deployment'].includes(view.kind);
    const unavailable = { results: !resultsCurrent, allocation: view.kind === 'deployment' };
    for (const [kind, box] of boxes) {
      // Results stays on and enabled without a current run; it only explains why nothing shows.
      box.disabled = kind !== 'results' && Boolean(unavailable[kind]);
      const reason = reasons.get(kind);
      if (reason) {
        reason.hidden = !unavailable[kind];
        reason.textContent = unavailable[kind] ? unavailableReasons[kind] : '';
      }
    }
  }

  for (const box of boxes.values()) box.addEventListener('change', () => {
    remember();
    notify();
  });
  // The open list covers part of the canvas: Escape or a press elsewhere closes it.
  control.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !control.open) return;
    event.preventDefault();
    control.open = false;
    control.querySelector('summary').focus();
  });
  control.ownerDocument.addEventListener('pointerdown', event => {
    if (control.open && !control.contains(event.target)) control.open = false;
  });
  /** Switch overlay `kind` on or off, as its checkbox does. */
  function setOverlay(kind, on) {
    const box = boxes.get(kind);
    if (!box || box.checked === on) return;
    box.checked = on;
    remember();
    render();
    notify();
  }

  render();
  return {
    update(state) {
      const before = [...active()].join();
      ({ view, resultsCurrent } = { view, resultsCurrent, ...state });
      render();
      if ([...active()].join() !== before) notify();
    },
    show: kind => setOverlay(kind, true),
    set: setOverlay,
    clearResults() {
      resultsCurrent = false;
      render();
      notify();
    },
    active,
  };
}

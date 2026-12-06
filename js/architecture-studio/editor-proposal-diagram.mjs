import { previewDiagram, previewTarget } from './assistant-diagram-changes.mjs';
import { diagramViews, positionsFor } from './diagram-editor.mjs';
import { availableDiagramSnapshot } from './diagram-projection.mjs';
import { mountDiagramSurface } from './diagram-surface.mjs';
import { node } from './editor-forms.mjs';
import { propertyName, propertyValue } from './proposal-display.mjs';

const architecture = diagramViews.get('topology');
const library = diagramViews.get('library');
const deployment = diagramViews.get('deployment-diagram');

function viewForChange(change) {
  if (!change) return architecture;
  const { kind, id, path } = change;
  if (['hosts', 'networkLinks', 'sites', 'siteLinks', 'eventSizes'].includes(kind)) return deployment;
  if (kind === 'workloads' || kind === 'experiment') return diagramViews.get('workload-diagram');
  if (kind === 'instances' && path === 'host') return deployment;
  if (kind === 'instances' && /^(?:lifecycle|failure|startup|watch)/i.test(path)) return diagramViews.get('availability');
  if (kind === 'types') return path && /^(?:handlers|inputs|outputs|routes|states|watch|heartbeats)/.test(path)
    ? { kind: 'behavior', typeId: id } : library;
  if (kind === 'connectorTypes') return path ? { kind: 'connector', typeId: id } : library;
  if (kind === 'assemblyLibrary') return path ? { kind: 'topology', assembly: id } : library;
  return architecture;
}

function itemAt(graph, selection) {
  return selection && graph?.[selection.kind === 'node' ? 'nodes' : 'edges'].find(item => item.id === selection.id);
}

/** Find the innermost projected record in a hunk, e.g. one outcome in one handler rather than the whole type. */
function targetForChange(graph, change, designs) {
  if (!change) return null;
  for (const design of designs) {
    let value = design;
    const records = [];
    for (const segment of change.segments ?? []) {
      value = typeof segment === 'object' ? (Array.isArray(value) && value.find(entry => entry?.id === segment.id)) : value?.[segment];
      if (value && typeof value === 'object' && !Array.isArray(value)) records.push(value);
    }
    for (const record of records.reverse()) {
      for (const [kind, items] of [['node', graph.nodes], ['edge', graph.edges]]) {
        const item = items.find(item => item.record === record && item.presentation !== 'settings' && !item.readOnly);
        if (item) return { kind, id: item.id };
      }
    }
  }
  return previewTarget(graph, change);
}

function propertyValues(value, path = '', values = new Map(), field, parent, parentField) {
  if (value === undefined) return values;
  if (value !== null && typeof value === 'object' && Object.keys(value).length) {
    for (const [key, child] of Object.entries(value)) {
      const label = Array.isArray(value) ? '[' + (Number(key) + 1) + ']'
        : (path ? ' / ' : '') + propertyName(key, field);
      propertyValues(child, path + label, values, key, value, field);
    }
  } else values.set(path || 'Value', value !== null && typeof value === 'object' ? 'Empty' : propertyValue(value, field, parent, parentField));
  return values;
}

/** This surface only receives snapshots. It has no mutation callback or reference to the project, undo stack or run cache. */
export function mountProposalDiagram(root) {
  const pane = root.querySelector('[data-assistant-preview]');
  const workspace = root.querySelector('[data-studio-workspace]');
  const get = name => pane.querySelector('[data-preview-' + name + ']');
  const viewSelect = get('view');
  const sideSelect = get('side');
  const viewport = get('viewport');
  const inspector = get('inspector');
  const body = get('properties');
  const more = get('more');
  const status = get('graph-status');
  const parent = get('parent');
  let surface, state, view, before, after, graph, selection;
  let rows = [];
  let rowCount = 0;
  let ancestors = [];
  let preferredSide = 'candidate';
  const empty = { key: 'empty-preview', title: 'Architecture', nodes: [], edges: [], palette: [] };

  function nextRows() {
    for (const { key, earlier, later } of rows.slice(rowCount, rowCount + 40)) {
      const row = node('tr');
      const label = node('th', key);
      label.scope = 'row';
      if (state.valid && earlier !== later) row.dataset.propertyChanged = '';
      row.append(label, node('td', earlier ?? 'Absent'), node('td', state.valid ? later ?? 'Absent' : 'Unavailable'));
      body.append(row);
    }
    rowCount = Math.min(rowCount + 40, rows.length);
    more.hidden = rowCount >= rows.length;
  }

  function inspect() {
    const item = itemAt(graph, selection);
    inspector.hidden = !item;
    get('inspect').disabled = !item;
    body.replaceChildren();
    rows = [];
    rowCount = 0;
    if (!item) return;
    const id = item.id.replace(/^preview-before:/, '');
    const target = { ...selection, id };
    const earlier = propertyValues(itemAt(before, target)?.record);
    const later = propertyValues(itemAt(after, target)?.record);
    const keys = new Set([...earlier.keys(), ...later.keys()]);
    rows = [...keys].map(key => ({ key, earlier: earlier.get(key), later: later.get(key) }));
    rows.sort((a, b) => Number(b.earlier !== b.later) - Number(a.earlier !== a.later));
    get('properties-title').textContent = (item.label || item.record?.id || 'Element') + ' properties';
    nextRows();
  }

  function draw() {
    const { baseline, design, valid } = state;
    sideSelect.value = valid ? preferredSide : 'baseline';
    before = availableDiagramSnapshot(baseline, view);
    after = valid ? availableDiagramSnapshot(design, view) : null;
    graph = valid ? previewDiagram(before, after, { baseline, candidate: design, side: sideSelect.value }) : before;
    graph ??= empty;
    const top = ancestors[0] ?? view;
    const topKey = [...diagramViews].find(([, item]) => item.kind === top.kind && item.concern === top.concern)?.[0];
    viewSelect.value = topKey || 'library';
    parent.hidden = ancestors.length === 0;
    sideSelect.disabled = !valid;
    get('graph-title').textContent = graph.title;
    get('graph-title').classList.toggle('sr-only', !ancestors.length);
    if (!valid) status.textContent = 'The diagram shows the current design until the selected changes form a valid architecture.';
    else if (!graph.nodes.length) status.textContent = 'This view has no elements on the selected side.';
    else status.textContent = '';
  }

  function paint() {
    const { baseline, design, valid } = state;
    const layout = valid && sideSelect.value === 'candidate' ? design : baseline;
    surface.update(graph, { selection, positions: { ...positionsFor(baseline, graph.key), ...positionsFor(layout, graph.key) } });
    inspect();
  }

  function centerSelection() {
    if (!selection || !viewport.clientHeight) return;
    const box = selection.kind === 'node' ? surface.boxOnScreen(selection.id)
      : surface.revealTarget(selection)?.getBoundingClientRect();
    if (!box) return;
    const frame = viewport.getBoundingClientRect();
    surface.panBy(frame.left - box.left + (frame.width - box.width) / 2,
      frame.top - box.top + Math.max(12, (frame.height - box.height) / 2));
  }
  // A resized review can otherwise leave the active card below the visible drawing.
  new ResizeObserver(() => { if (state) centerSelection(); }).observe(viewport);

  function showChange() {
    draw();
    const { baseline, design, valid, change } = state;
    const designs = valid ? [design, baseline] : [baseline];
    selection = targetForChange(graph, change, designs);
    // Monitoring records only appear in the Availability variant of Architecture.
    if (!selection && change && view.kind === 'topology' && !view.concern) {
      const original = view;
      view = { ...view, concern: 'availability' };
      draw();
      selection = targetForChange(graph, change, designs);
      if (!selection) { view = original; draw(); }
    }
    if (!selection && valid && change && !status.textContent) {
      status.textContent = change.change === 'added' && sideSelect.value === 'baseline'
        ? 'This addition appears in Selected changes.' : 'This setting has no diagram element. See the values above or open the DSL patch.';
    }
    paint();
    centerSelection();
  }

  function navigate(next) {
    view = next;
    selection = null;
    draw();
    paint();
  }

  viewSelect.addEventListener('change', () => { ancestors = []; navigate(diagramViews.get(viewSelect.value)); });
  sideSelect.addEventListener('change', () => {
    preferredSide = sideSelect.value;
    draw();
    if (selection && !itemAt(graph, selection)) {
      selection = { ...selection, id: selection.id.replace(/^preview-before:/, '') };
      if (!itemAt(graph, selection)) selection = null;
    }
    if (!selection && state.change?.change === 'added' && preferredSide === 'baseline') {
      status.textContent = 'This addition appears in Selected changes.';
    }
    paint();
    centerSelection();
  });
  parent.addEventListener('click', () => navigate(ancestors.pop() ?? architecture));
  function focusChange() {
    view = viewForChange(state.change);
    ancestors = view.assembly || view.typeId ? [library] : [];
    showChange();
  }
  get('focus').addEventListener('click', () => {
    preferredSide = 'candidate';
    focusChange();
  });
  get('inspect').addEventListener('click', () => {
    get('properties-title').focus({ preventScroll: true });
    inspector.scrollIntoView({ block: 'start' });
  });
  get('return').addEventListener('click', () => {
    pane.querySelector('[data-review-label]').focus({ preventScroll: true });
    pane.querySelector('.studio-review-detail').scrollIntoView({ block: 'start' });
  });
  get('fit').addEventListener('click', () => surface.fit());
  get('larger').addEventListener('click', () => surface.zoom(1.25));
  get('smaller').addEventListener('click', () => surface.zoom(0.8));
  more.addEventListener('click', nextRows);

  return {
    show(next) {
      const fresh = !state;
      const activeChanged = fresh || state.change !== next.change;
      state = next;
      workspace.inert = true;
      root.classList.add('studio-proposal-open');
      pane.hidden = false;
      surface ??= mountDiagramSurface(viewport, {
        select(target) { selection = target; paint(); },
        open(nextView) { ancestors.push(view); navigate(nextView); },
      }, { readOnly: true });
      if (fresh) preferredSide = 'candidate';
      if (activeChanged) focusChange();
      else showChange();
    },
    close() {
      if (!state) return;
      pane.hidden = true;
      workspace.inert = false;
      root.classList.remove('studio-proposal-open');
      surface.update(empty);
      state = before = after = graph = selection = null;
      rows = [];
      ancestors = [];
      inspector.hidden = true;
      body.replaceChildren();
    },
  };
}

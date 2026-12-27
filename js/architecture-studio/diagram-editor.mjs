import {
  diagramAdd, diagramConnect, diagramConnectionIssue, diagramCreateAttached, diagramCreationChoices, diagramRemove, diagramUpdate,
  diagramWatchWith, withCreationChoices,
} from './diagram-model.mjs';
import { eventTypeOrder } from './analysis.mjs';
import { canRemoveDiagramItem, mountDiagramProperties } from './diagram-properties.mjs';
import { mountDiagramContextMenu } from './diagram-context-menu.mjs';
import { duplicateDiagramComponent } from './diagram-component-actions.mjs';
import { prepareDiagramReconnection } from './diagram-reconnect.mjs';
import { mountDiagramSurface } from './diagram-surface.mjs';
import { diagramCoordinateLimit } from './diagram-surface-layout.mjs';
import { mountStudioPropertiesDrawer } from './editor-properties-drawer.mjs';
import { mountCodeView } from './editor-code-view.mjs';
import { codeTargetOf } from './code-targets.mjs';
import { mountStudioDsl } from './editor-dsl.mjs';
import { marksForView } from './diagram-issues.mjs';
import { combineRows, mountStudioOverlays, overlayRows } from './diagram-overlays.mjs';
import { appliedTacticRows } from './tactic-catalog.mjs';
import { drawChoices } from './connector-catalog.mjs';
import { isWatchPort, watchIssue } from './watch-edits.mjs';
import { availableDiagramSnapshot, diagramScope, readOnlyReplicas } from './diagram-projection.mjs';
import { availabilityViewOf, isAvailabilityView, isMonitoringElement } from './monitoring-filter.mjs';
import { watchWithField } from './diagram-properties-watch.mjs';
import { styleStatus, styleStatusText } from './style-guidance.mjs';
import { mountEmptyCanvas } from './diagram-empty-canvas.mjs';
import { firstComponentType } from './design-path.mjs';
import { mountSelectionToolbar } from './diagram-selection-toolbar.mjs';

export const diagramViews = new Map([
  ['topology', { kind: 'topology' }],
  ['availability', { kind: 'topology', concern: 'availability' }],
  ['deployment-diagram', { kind: 'deployment' }],
  ['workload-diagram', { kind: 'workload' }],
  ['library', { kind: 'library' }],
]);

/** Whether two views show the same diagram: the same kind, scope, type and concern. */
const sameDiagram = (left, right) => left.kind === right.kind && left.assembly === right.assembly
  && left.typeId === right.typeId && left.concern === right.concern;

/** The view switcher's key for a view's top-level diagram, as `diagramViews` names it. */
export function diagramViewKey(view) {
  return [...diagramViews].find(([, item]) => item.kind === view.kind && item.concern === view.concern)?.[0];
}

const panOffset = { left: [140, 0], right: [-140, 0], up: [0, 140], down: [0, -140] };

const notationHelp = {
  component: 'Squares mark typed event ports. Inputs on the left accept events. Outputs on the right emit them. Dashed wires bind an assembly’s public ports to its parts. Every other line is a connector: its caption names its type as a stereotype in guillemets, with non-default properties as tagged values in braces. A caption can apply to several branches, each of which can be selected. On a selected line, the round grip at its source role and the diamond grip at its destination role move that end. A «connector» box owns its typed roles and the attachments drawn to them.',
  deployment: 'A three-dimensional node represents a physical host. The occurrences inside it share its processing lanes and failure process. A «site» frame groups the hosts of one local network and states its delay and bandwidth. A line between two sites is a site link, labeled with its delay and bandwidth, which carries messages in both directions. With explicit links, network links between physical hosts show propagation delay and bandwidth with arrows indicating direction. In shared definitions, a host role stands in for an eventual physical placement.',
  activity: 'Rounded rectangles represent actions. Event shapes show inputs and emissions. Observation links record events. Percentages annotate simulation outcomes.',
  state: 'A solid dot marks the initial state. A transition label gives its trigger, any guard in brackets, and any effect after the slash. Percentages annotate simulation outcomes.',
  connector: 'Each card between the roles is one element of the connector, in the order the simulator applies them: Join, shared Buffer, Distribute, receiver Buffer, Transfer, Deliver. Arrows follow an item from the input role on the left to the output role on the right. With Reply, the lower row carries the reply back from the callee’s role on the right to the caller’s role on the left.',
};

export function positionsFor(model, key) {
  return Object.fromEntries(Object.entries(model.diagramLayout?.[key] ?? {}).filter(([, position]) =>
    position && Number.isFinite(position.x) && Number.isFinite(position.y) &&
    Math.abs(position.x) <= diagramCoordinateLimit && Math.abs(position.y) <= diagramCoordinateLimit));
}

function withPosition(model, key, id, position) {
  return {
    ...model,
    diagramLayout: { ...model.diagramLayout, [key]: { ...positionsFor(model, key), [id]: position } },
  };
}

function removePositions(model, key, ids) {
  const existing = model.diagramLayout?.[key];
  if (!existing || !ids.some(id => Object.hasOwn(existing, id))) return model;
  const retained = Object.fromEntries(Object.entries(existing).filter(([id]) => !ids.includes(id)));
  return { ...model, diagramLayout: { ...model.diagramLayout, [key]: retained } };
}

function selectedItem(graph, selection) {
  return selection && graph[selection.kind === 'node' ? 'nodes' : 'edges'].find(record => record.id === selection.id);
}

/** Compose the accessible diagram surface and properties pane over one authored document. */
export function mountDiagramEditor(root, host) {
  const get = name => root.querySelector(`[data-studio-${name}]`);
  // A pipeline stage's hooks (editor-pipeline.mjs), or undefined.
  const { pipeline } = host;
  const title = get('diagram-title');
  const emptyCanvas = mountEmptyCanvas(root);
  const workloadPrerequisite = get('workload-prerequisite');
  const connectorContract = get('connector-contract');
  const connectorPreset = get('connector-preset');
  const connectorPresetLine = get('connector-preset-line');
  const connectorCustomize = get('connector-customize');
  const status = get('diagram-status');
  const backButton = get('diagram-back');
  const resetLayoutButton = get('diagram-reset-layout');
  const zoom = get('diagram-zoom');
  const cancel = get('diagram-cancel');
  const createConnected = get('diagram-connect-new');
  const alternate = get('diagram-alternate');
  const settings = get('diagram-settings');
  const styleButton = root.querySelector('button[data-studio-style-status]');
  const notation = get('notation');
  const notationDescription = get('notation-description');
  const crumbs = get('scope-crumbs');
  const workloadReason = get('workload-reason');
  const board = get('viewport').parentElement;
  const propertiesPanel = get('properties-panel');
  const propertiesDrawer = mountStudioPropertiesDrawer(root, {
    // Closing the card ends the selection; focus stays on the element that was selected.
    dismiss() {
      const closed = selection;
      select(null);
      if (closed) surface.focusTarget(closed);
    },
  });
  let view = diagramViews.get('topology');
  // The view switcher's key for the diagram shown (show), the root of every nested scope opened inside it.
  let shownKey = 'topology';
  let model;
  let graph;
  let selection = null;
  let problems = [];
  // The run the Results overlay describes ({ result, inspection }), held only while its results are current.
  let currentRun;
  // While an Auto-run updates the results, the last run's rows keep their place, each shown as a placeholder.
  let resultsPending = false;
  let activeOverlays = new Set();
  // What a port-to-port drag in Architecture draws (New connectors), for this page session only.
  // On an exercise page (`host.exercise`, see exerciseRulesFor), a part the exercise does not offer is in no parts box,
  // choice list or menu, and an element the exercise keeps cannot be renamed or removed.
  const exercise = host.exercise;
  const offered = (tools, design) => (exercise && tools ? exercise.offeredTools(tools, design) : tools);
  const keptByExercise = target => {
    const record = selectedItem(graph, target)?.record;
    const list = { instance: 'instances', host: 'hosts', type: 'types', connection: 'connections', workload: 'workloads' }[selectedItem(graph, target)?.kind];
    return Boolean(exercise && list && typeof record?.id === 'string' && exercise.keeps([list, record.id]));
  };
  let drawConnector = (exercise ? exercise.offeredChoices(drawChoices(), host.getModel?.() ?? {})[0]?.value : undefined) ?? 'direct:queue';
  // The node to bring clear of the panels once they have been measured with the Properties card that its selection
  // opened (renderSelection), and the node last brought clear, so a redraw of the same selection does not pan again.
  let pendingReveal;
  // While a selection just brought into view settles (the panels it opens are measured), a panel change keeps the
  // drawing's controls clear of the panels; the student's next key or press ends that.
  let settling = false;
  for (const kind of ['pointerdown', 'keydown']) root.addEventListener(kind, () => { settling = false; }, { capture: true });
  let revealed;
  const ancestors = [];
  // The control that opened the Code view, where Back from its first step returns focus, and the panel it is in when
  // that is not the diagram (Styles and tactics opens the code of a style claim or an applied tactic).
  let codeOpener;
  let codeReturnView;

  const announce = message => { status.textContent = message ?? ''; };
  const dsl = mountStudioDsl(root, next => host.commit(next, { notice: 'Text applied.' }), () => properties.flush());
  const surface = mountDiagramSurface(get('viewport'), {
    select,
    remove,
    // A pipeline stage that shows its whole pipeline keeps its fitted camera: choosing a part does not pan it.
    fixedCamera: () => Boolean(pipeline?.fittedWhole()),
    open: openScope,
    connect: (from, to) => change(() => diagramConnect(model, view, from, to, { connector: drawConnector }), 'Connection saved.'),
    rejectConnection(message, { node, port }, retry) {
      const target = { kind: 'node', id: node, port };
      if (retry.start) {
        report(message, target, [{ label: `Retry from ${retry.name}`, target: {
          view, kind: 'node', id: retry.start.node, port: retry.start.port, startConnection: true,
        } }]);
      } else report(message, { ...target, rewire: retry });
      announce('Connection rejected. Review the error above the diagram.');
    },
    clearConnectionIssue: () => host.report(),
    // A drag (selectMoved false) keeps the selection as it was, so moving a component to another device does not
    // open its properties; a keyboard move selects it.
    allocate: (sources, to, position, { selectMoved = true } = {}) => pipeline?.allocate(sources, to) || change(() => {
      let reallocated = model;
      for (const from of sources) reallocated = diagramConnect(reallocated, view, from, to).model;
      return { model: reallocated, select: selectMoved ? { kind: 'node', id: sources[0].node } : selection };
    }, 'Allocation saved.', position),
    // A drag from a watchdog's Watch port onto a card watches that card's component (spec section 3).
    watchesFrom: ({ node, port }) => view.kind === 'topology'
      && isWatchPort(model, graph.nodes.find(item => item.id === node && item.kind === 'instance')?.record, port),
    watch({ node }, target) {
      const card = graph.nodes.find(item => item.id === target);
      const watchdog = graph.nodes.find(item => item.id === node).record.id;
      const issue = watchIssue(model, diagramScope(model, view), watchdog, card);
      if (issue) report(issue, { kind: 'node', id: node });
      else change(() => diagramUpdate(model, view, { kind: 'node', id: node }, { watched: { add: card.record.id } }), 'Watch saved.');
    },
    connectionIssue: (from, to) => diagramConnectionIssue(model, view, from, to, { connector: drawConnector }),
    eventOrder: () => eventTypeOrder(model),
    paletteChoice: id => (id === 'new-connectors' ? drawConnector : undefined),
    choosePalette(id, value) {
      if (id !== 'new-connectors') return;
      drawConnector = value;
      const label = drawChoices().find(choice => choice.value === value)?.label;
      announce(`New connectors are drawn as ${label}.`);
    },
    prepareReconnect: (id, end) => prepareDiagramReconnection(model, view, graph, id, end),
    reconnect: (move, endpoint) => change(() => move(endpoint), 'Connection moved.'),
    position: (id, point) => {
      cancel.hidden = true;
      const card = get('viewport').querySelector(`[data-diagram-node="${CSS.escape(id)}"]`);
      if (pipeline?.position(id, point, card && { width: card.offsetWidth, height: card.offsetHeight })) return true;
      return host.commit(withPosition(model, graph.key, id, point), { notice: 'Diagram position saved.' });
    },
    add: (toolId, position) => {
      if (pipeline?.add(toolId, position)) return undefined;
      const result = change(() => diagramAdd(model, view, toolId, selection), 'Element added.', position);
      return result?.select?.id;
    },
    // A component type added in Components is named first: focus goes to its name in Properties (spec section 2).
    // So is an event type.
    focusAdded: id => view.kind === 'library' && (id.startsWith('type:') || id.startsWith('event-type:')) && focusField('id'),
    attachmentChoices: endpoint => {
      const definition = diagramCreationChoices(model, view, endpoint);
      return exercise ? withCreationChoices(definition, exercise.offeredCreations(definition.choices, model)) : definition;
    },
    createAttached: (endpoint, choice, position) => change(() => diagramCreateAttached(model, view, endpoint, choice),
      'Element connected.', position)?.select?.id,
    announce,
    onInteraction: state => {
      cancel.hidden = !state;
      createConnected.hidden = state !== 'connecting';
    },
    follow: target => (target.tactic ? host.editTactic(target.tactic) : host.showDiagramLocation(target)),
    onZoom: scale => {
      const percent = scale * 100;
      zoom.textContent = `${percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`;
    },
    onCamera: () => placeSelectionToolbar(),
  });
  surface.attachPalette(get('build'));
  const overlays = mountStudioOverlays(root, {
    change(active) {
      activeOverlays = active;
      if (graph) renderSurface();
    },
  }, { remember: host.rememberOverlays ?? true });
  const contextMenu = mountDiagramContextMenu({ menu: get('component-menu'), toggle: get('component-actions'), viewport: get('viewport') }, {
    select, cancel: surface.cancel, placementAt: surface.placementAt, add: surface.addAt,
    remove: () => remove(),
    selection: () => selection,
    removeTarget: target => remove(target),
    canRemove: target => canRemoveDiagramItem(selectedItem(graph, target)) && !keptByExercise(target),
    offersTactic: tactic => exercise?.offersTactic(tactic) ?? true,
    offersWatchdogs: () => exercise?.offersWatchdogs ?? true,
    openNested: item => openScope(item.open),
    showProperties(target) {
      select(target);
      propertiesDrawer.expand({ focus: true });
      if (!propertiesPanel.contains(root.ownerDocument.activeElement)) propertiesPanel.querySelector('h3, h2')?.focus?.({ preventScroll: true });
    },
    propertiesShown: () => propertiesDrawer.shown(),
    // A port is renamed where it is defined: as its own element in its component type's behavior view.
    canRenamePort: endpoint => Boolean(portTarget(endpoint)),
    renamePort(endpoint, name) {
      const target = portTarget(endpoint);
      if (!target) return;
      const result = change(() => {
        const renamed = diagramUpdate(model, target.view, target.selection, { id: name });
        return renamed && { ...renamed, open: undefined, select: { kind: 'node', id: endpoint.node } };
      }, `Port ${endpoint.port} renamed to ${name}.`);
      if (result) surface.focusTarget?.({ kind: 'node', id: endpoint.node });
    },
    // An element can be renamed in place when its record has an ID the Properties card edits (its `id` field).
    canRename(target) {
      const item = selectedItem(graph, target);
      return Boolean(item && !item.readOnly && typeof item.record?.id === 'string') && !keptByExercise(target);
    },
    nameOf: target => selectedItem(graph, target)?.record?.id ?? '',
    rename(target, name) {
      select(target);
      const label = properties.fieldLabel('id') ?? 'Name';
      const result = change(() => diagramUpdate(model, view, selection, { id: name }), `${label} set to ${name}.`);
      if (result?.select?.id) surface.focusItem(result.select.id);
    },
    duplicate: duplicateComponent,
    changeType(item, type) {
      const result = change(() => diagramUpdate(model, view, { kind: 'node', id: item.id }, { type }), 'Component type changed.');
      if (result) surface.focusItem(result.select.id);
    },
    useTactic: host.useTactic,
    watchWithWatchdog: item => watchWithWatchdog({ view, kind: 'node', id: item.id }),
    codeTarget,
    showCode,
  });
  const selectionToolbar = mountSelectionToolbar(get('selection-toolbar'), {
    openNested: item => openScope(item.open),
    duplicate: duplicateComponent,
    remove: item => remove({ kind: 'node', id: item.id }),
    canRemove: item => !keptByExercise({ kind: 'node', id: item.id }),
  });
  const code = mountCodeView(get('code'), {
    getModel: () => model,
    getInspection: host.getInspection,
    showInDiagram: location => host.showDiagramLocation(location),
    restoreFocus() {
      if (codeReturnView) host.openView(codeReturnView);
      const opener = codeOpener?.isConnected ? codeOpener : get('properties').querySelector('[data-studio-show-code]');
      (opener ?? title).focus();
      codeOpener = undefined;
      codeReturnView = undefined;
    },
  });
  const properties = mountDiagramProperties(get('properties'), {
    update: (patch, options) => change(() => diagramUpdate(model, view, selection, patch), 'Properties saved.', undefined, options),
    select,
    startReconnect: surface.startReconnect,
    remove: () => remove(),
    open: openScope,
    positionOf: surface.positionOf,
    place: surface.place,
    nudge: surface.moveBy,
    customizeConnector() {
      change(() => diagramUpdate(model, view, selection, { customize: true }), 'Connector type customized.');
    },
    // The rule list of a component type (diagram-properties-rules.mjs): each action is one edit of the selected
    // element's type, committed like any other edit, with the selection kept.
    rules: {
      edit: (edit, notice) => Boolean(change(() => ({ model: edit(model, selectedTypeId()), select: selection }), notice)),
      openInDiagram(target) {
        properties.flush();
        const behavior = { kind: 'behavior', typeId: selectedTypeId() };
        if (target) revealProblem({ view: behavior, ...target });
        else openScope(behavior);
      },
      place() {
        properties.flush();
        addTool('topology', `type:${selectedTypeId()}`);
      },
      duplicate: duplicateType,
      // A component's type opens in Components, selected, where its responsibilities are edited.
      editInComponents() {
        properties.flush();
        host.showDiagramLocation({ view: { kind: 'library' }, kind: 'node', id: `type:${selectedTypeId()}` });
      },
    },
    report: announce,
    useTactic: host.useTactic,
    // Watch with a watchdog on the selected component, which stays selected so that the next choice is made there.
    watchWith: choice => change(() => ({
      ...diagramWatchWith(model, view, { componentId: selectedItem(graph, selection).record.id, choice }), select: selection,
    }), 'Watch saved.'),
    watchWithWatchdog: item => watchWithWatchdog({ view, kind: 'node', id: item.id }),
    inspection: host.getInspection,
    exercise,
    confirm: host.confirm,
    openDefinition: host.openDefinition,
    openReview: () => host.openView('review', { focus: true }),
    codeTarget,
    showCode,
    revealActions(item) {
      // A watchdog selected in Deployment is revealed in Availability, since the Architecture does not show it.
      const architecture = view.kind === 'topology' || counterpart('topology', item) ? 'topology' : 'availability';
      return [
        [`Reveal in ${architecture === 'topology' ? 'Architecture' : 'Availability'}`, architecture], ['Reveal in Deployment', 'deployment-diagram'],
      ].flatMap(([label, destination]) => {
        const target = counterpart(destination, item);
        return target ? [{ label, run: () => host.showDiagramLocation(target) }] : [];
      });
    },
  });

  /** Where the port `endpoint` ({ node, port }) of a shown element is defined, when it can be renamed there. */
  function portTarget({ node, port }) {
    const item = graph?.nodes.find(entry => entry.id === node);
    const record = item?.ports?.find(entry => entry.id === port);
    const open = item?.open;
    if (!record || open?.kind !== 'behavior' || item.readOnly) return null;
    const id = `${record.direction === 'input' ? 'input' : 'output'}:${port}`;
    return graphFor(open)?.nodes.some(entry => entry.id === id) ? { view: open, selection: { kind: 'node', id } } : null;
  }

  function graphFor(current, architecture = model) {
    const projected = availableDiagramSnapshot(architecture, current);
    // A pipeline stage draws the Architecture and Deployment its own way (editor-pipeline.mjs).
    const drawn = pipeline ? pipeline.graph(projected, current) : projected;
    // The replicas a tactic places can be moved only where a page's mission lets the student move them.
    const snapshot = exercise?.movesReplicas?.() ? drawn : readOnlyReplicas(drawn);
    return snapshot?.palette && exercise ? { ...snapshot, palette: offered(snapshot.palette, architecture) } : snapshot;
  }

  function counterpart(key, item = selectedItem(graph, selection)) {
    const base = diagramViews.get(key);
    const sharedViews = ['topology', 'deployment', 'workload'];
    if (!base || sameDiagram({ ...view, assembly: undefined }, base) || !sharedViews.includes(view.kind) || !sharedViews.includes(base.kind) ||
        !['instance', 'assembly'].includes(item?.kind) || (view.assembly && base.kind === 'workload')) return null;
    const destination = view.assembly ? { ...base, assembly: view.assembly } : base;
    const target = { view: destination, kind: 'node', id: item.id };
    // A watchdog has no counterpart in the Architecture, which does not show it.
    if (destination.kind === 'topology' && !isAvailabilityView(destination)
      && isMonitoringElement(model, diagramScope(model, destination), target)) return null;
    return target;
  }

  /** The Code view target of a diagram item in the current view, or null when it would show no code. */
  function codeTarget(item) {
    const target = codeTargetOf(item, view);
    return target && code.canShow(target) ? target : null;
  }

  function showCode(target) {
    properties.flush();
    surface.cancel();
    codeOpener = root.ownerDocument.activeElement;
    code.open(target);
  }

  /** Leave the Code view for a diagram; focus goes wherever the caller moves it next. */
  function closeCode() {
    if (!code.isOpen()) return;
    code.close();
    codeOpener = undefined;
    codeReturnView = undefined;
  }

  function renderSurface() {
    const positions = positionsFor(model, graph.key);
    resetLayoutButton.setAttribute('aria-disabled', String(Object.keys(positions).length === 0));
    const topLevel = view.assembly === undefined && ['topology', 'deployment'].includes(view.kind);
    const rows = combineRows(overlayRows(graph, view, { model, active: activeOverlays, ...currentRun }),
      topLevel ? appliedTacticRows(host.getInspection()) : new Map());
    if (resultsPending) {
      for (const [node, list] of rows) rows.set(node, list.map(row => (row.kind === 'results' ? { ...row, pending: true } : row)));
    }
    surface.update(graph, { positions, selection, marks: marksForView(problems, view), rows });
    host.drawn?.(root.querySelector('[data-studio-viewport]'), graph);
  }

  function renderSelection() {
    propertiesPanel.hidden = !selection;
    settings.setAttribute('aria-pressed', String(Boolean(graph.settings && selection?.id === graph.settings)));
    renderSurface();
    properties.update(graph, selection, view, model);
    propertiesDrawer.update(Boolean(selection));
    contextMenu.update(graph, selection, view, model);
    placeSelectionToolbar();
    revealSelection();
  }

  /** Show the selection toolbar beside the selected card, where the camera now shows it. */
  function placeSelectionToolbar() {
    if (!graph) return;
    const id = selection?.kind === 'node' ? selection.id : undefined;
    const box = id && surface.boxOnScreen(id);
    shownBox = box ? boxKey(box) : '';
    selectionToolbar.update({ selection, graph, box,
      frame: get('viewport').getBoundingClientRect(), obstacles: surface.currentObstacles() });
    followSelectedCard();
  }

  // The toolbar follows its card wherever the card goes, not only when the camera moves: a dragged card, a card the
  // layout moved, a card that grew. While a component is selected its box is checked once a frame, and the toolbar
  // is placed again when it changed, so it never comes to cover the card it belongs to.
  let shownBox = '';
  let following = 0;
  const boxKey = box => [box.left, box.top, box.width, box.height].map(Math.round).join(',');
  function followSelectedCard() {
    if (following || selection?.kind !== 'node') return;
    const tick = () => {
      following = 0;
      if (selection?.kind !== 'node' || !graph) return;
      const box = surface.boxOnScreen(selection.id);
      if ((box ? boxKey(box) : '') !== shownBox) placeSelectionToolbar();
      following = requestAnimationFrame(tick);
    };
    following = requestAnimationFrame(tick);
  }

  /**
   * Bring a newly selected node clear of the panels now, and again once the panels are measured with the Properties
   * card it opened (setObstacles), so the selection never ends under the card (spec section 6).
   */
  function revealSelection() {
    const id = selection?.kind === 'node' ? selection.id : undefined;
    if (id === revealed) return;
    revealed = id;
    pendingReveal = id;
    settling = Boolean(id);
    if (id) surface.reveal(id, { fresh: true });
  }

  /** The component type of the selected element: the type itself in Components, a component's type elsewhere. */
  function selectedTypeId() {
    const item = selectedItem(graph, selection);
    return item.kind === 'type' ? item.record.id : item.record.type;
  }

  /** Duplicate the type selected in Components; focus goes to the copy's card. */
  function duplicateType() {
    const result = change(() => diagramUpdate(model, view, selection, { duplicate: true }), 'Component type duplicated.');
    if (result) surface.focusItem(result.select.id);
  }

  /** Open a diagram view and add a palette tool there, as a click on the tool would; an unavailable tool explains why instead. */
  function addTool(key, toolId) {
    host.openView(key);
    dsl.showDiagram();
    if (graph.palette?.some(tool => tool.id === toolId && !tool.disabled)) surface.placeTool(toolId);
    else revealProblem({ view, tool: toolId });
  }

  function duplicateComponent(item) {
    const result = change(() => duplicateDiagramComponent(model, view, item.record), 'Component duplicated.', surface.placementNear(item.id));
    if (result) surface.focusItem(result.select.id);
  }

  /** Focus the selected element's property `field`, expanding a collapsed Properties card first. */
  function focusField(field) {
    propertiesDrawer.expand();
    return properties.focusField(field);
  }

  function resetLayout() {
    if (!Object.keys(positionsFor(model, graph.key)).length) return;
    const { diagramLayout, ...design } = model;
    const layouts = { ...diagramLayout };
    delete layouts[graph.key];
    const next = Object.keys(layouts).length ? { ...design, diagramLayout: layouts } : design;
    surface.cancel();
    host.commit(next, { notice: 'Layout reset.' });
  }

  function draw({ focus = false, resetText = false } = {}) {
    const previousKey = graph?.key;
    graph = graphFor(view);
    while (!graph && ancestors.length) {
      ({ view, selection } = ancestors.pop());
      graph = graphFor(view);
    }
    if (!graph) {
      view = diagramViews.get('topology');
      graph = graphFor(view);
    }
    if (graph.key !== previousKey || resetText) propertiesDrawer.close();
    // Another view has other parts: its build bar starts with every box closed.
    if (previousKey !== undefined && graph.key !== previousKey) surface.closePalette();
    if (!selectedItem(graph, selection)) selection = null;
    title.textContent = graph.title;
    emptyCanvas.show(graph, view);
    placeEmptyCanvas();
    workloadPrerequisite.hidden = !graph.needsArchitecture;
    // Why Architecture comes first stays readable beside the button when context nodes take the canvas from the card.
    workloadReason.textContent = graph.needsArchitecture ? graph.description ?? '' : '';
    workloadReason.hidden = !graph.needsArchitecture || emptyCanvas.shown();
    // The contract is announced when it changes; an unchanged sentence is left alone so it is not read again.
    if (connectorContract.textContent !== (graph.contract ?? '')) connectorContract.textContent = graph.contract ?? '';
    connectorContract.hidden = !graph.contract;
    connectorPreset.hidden = !graph.preset;
    connectorPresetLine.textContent = graph.preset ?? '';
    // A monitoring connector's elements are fixed: its preset line says so, and there is nothing to customize.
    connectorCustomize.hidden = Boolean(graph.fixedElements);
    alternate.hidden = !graph.alternate;
    alternate.textContent = graph.alternate?.label ?? '';
    settings.hidden = !graph.settings;
    settings.textContent = graph.settingsLabel ?? 'Component settings';
    // The declared style and whether the design conforms, on the top-level Architecture only.
    styleButton.hidden = graph.key !== 'topology' || isAvailabilityView(view);
    if (!styleButton.hidden) styleButton.textContent = styleStatusText(styleStatus(model));
    notation.hidden = !notationHelp[graph.notation];
    notationDescription.textContent = notationHelp[graph.notation] ?? '';
    backButton.hidden = ancestors.length === 0;
    showBreadcrumb(ancestors.length > 0);
    const parentTitle = ancestors.at(-1)?.title;
    if (parentTitle) backButton.textContent = `Back to ${parentTitle}`;
    dsl.update(model, view, { reset: resetText });
    overlays.update({ view });
    renderSelection();
    if (focus && ancestors.length) title.focus();
  }

  /**
   * Inside an assembly or a behavior the scope title is the current crumb of a breadcrumb named Scope, after the
   * parent crumb, Back; at the top level there is no breadcrumb and the title is read by screen readers only.
   */
  function showBreadcrumb(nested) {
    crumbs.classList.toggle('studio-view-title-compact', !nested);
    if (nested) {
      crumbs.setAttribute('role', 'navigation');
      crumbs.setAttribute('aria-label', 'Scope');
    } else {
      crumbs.removeAttribute('role');
      crumbs.removeAttribute('aria-label');
    }
  }

  function select(next) {
    // A pipe chosen while a filter or a box waits for one takes it, rather than being selected.
    if (pipeline?.choosePipe(next)) return;
    if (next?.id === selection?.id && next?.kind === selection?.kind) return;
    properties.flush();
    selection = next;
    renderSelection();
    const item = selection && selectedItem(graph, selection);
    // A replica a tactic adds is reported as the component occurrence it is when the design runs.
    host.selected?.(item?.record?.id !== undefined ? { kind: item.kind === 'replica' ? 'instance' : item.kind, id: item.record.id } : null);
  }

  function remove(target = selection) {
    if (pipeline?.remove(selectedItem(graph, target))) return;
    if (!canRemoveDiagramItem(selectedItem(graph, target))) return;
    select(target);
    if (change(() => diagramRemove(model, view, selection), 'Element removed.')) {
      surface.cancel();
      get('viewport').focus({ preventScroll: true });
    }
  }

  /** Open the nested scope `next` (a behavior, a connector type, an assembly); its title takes focus unless `focus` is false. */
  function openScope(next, { focus = true } = {}) {
    // A fold of a pipeline stage opens in place.
    if (next?.kind === 'fold') {
      pipeline?.fold(next.id, next.open);
      return;
    }
    properties.flush();
    closeCode();
    if (!graphFor(next)) return;
    ancestors.push({ view, selection, title: graph.title });
    view = next;
    selection = null;
    surface.cancel();
    announce();
    draw({ focus });
    host.placeChanged();
  }

  /** The views from the top of the shown diagram to the open scope, as the view history names a scope. */
  const scopeChain = () => [...ancestors.map(entry => entry.view), view];
  const sameChain = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  /**
   * Return to the scope `key` (as `scope()` named it; null for the top of the shown diagram). A scope the student
   * came from is left up to it, as the breadcrumb does, with its selection; any other is opened from the top.
   */
  function restoreScope(key) {
    const chain = key === null ? [diagramViews.get(shownKey)] : JSON.parse(key);
    const open = scopeChain();
    properties.flush();
    closeCode();
    surface.cancel();
    announce();
    if (open.length >= chain.length && sameChain(open.slice(0, chain.length), chain)) {
      if (open.length === chain.length) return;
      ({ view, selection } = ancestors[chain.length - 1]);
      ancestors.splice(chain.length - 1);
      draw();
      return;
    }
    [view] = chain;
    selection = null;
    ancestors.splice(0);
    draw();
    for (const next of chain.slice(1)) openScope(next);
  }

  function change(action, notice, position, { historyGroup } = {}) {
    if (historyGroup === undefined) properties.flush();
    report('');
    const previous = selection;
    const previousView = view;
    try {
      const result = action();
      if (!result) return null;
      selection = result.select ?? null;
      // Clear moved entries when their authored node is renamed or deliberately removed.
      const inCurrentScope = graphFor(view, result.model);
      const renamedScope = !inCurrentScope && result.open?.kind === view.kind;
      if (renamedScope) view = result.open;
      const nextGraph = renamedScope ? graphFor(view, result.model) : inCurrentScope;
      const nextIds = new Set(nextGraph?.nodes.map(node => node.id));
      const removed = graph.nodes.filter(node => !nextIds.has(node.id));
      const movedBetweenDevices = graph.notation === 'deployment' ? graph.nodes.filter(node => {
        const next = nextGraph?.nodes.find(item => item.id === node.id);
        return node.containers && next && JSON.stringify(node.containers) !== JSON.stringify(next.containers);
      }) : [];
      let next = removePositions(result.model, graph.key, [...removed, ...movedBetweenDevices].map(node => node.id));
      if (renamedScope && next.diagramLayout?.[graph.key]) {
        const { [graph.key]: entries, ...other } = next.diagramLayout;
        next = { ...next, diagramLayout: { ...other, [nextGraph.key]: entries } };
      }
      if (selection?.kind === 'node' && nextIds.has(selection.id)) {
        const relocated = previous?.id && removed.some(node => node.id === previous.id) && surface.positionOf(previous.id);
        if (position || relocated) next = withPosition(next, nextGraph.key, selection.id, position ?? relocated);
      }
      // A command may name what it made, such as the connector type a first attachment chose.
      const message = result.notice ?? notice;
      if (!host.commit(next, { notice: message, historyGroup })) {
        selection = previous;
        view = previousView;
        return null;
      }
      announce(message);
      if (result.open && !renamedScope) openScope(result.open);
      return result;
    } catch (error) {
      selection = previous;
      view = previousView;
      report(error.message);
      return null;
    }
  }

  function report(message, target = selection, actions) {
    announce();
    host.report(message, target && { ...target, view }, actions);
  }

  backButton.addEventListener('click', () => {
    if (!ancestors.length) return;
    properties.flush();
    ({ view, selection } = ancestors.pop());
    surface.cancel();
    announce();
    draw({ focus: true });
    if (!ancestors.length) {
      const control = diagramViewKey(view);
      if (control) root.querySelector(`[data-studio-view="${control}"]`)?.focus();
    }
    host.placeChanged();
  });
  cancel.addEventListener('click', () => {
    surface.cancel({ focus: true });
    cancel.hidden = true;
  });
  createConnected.addEventListener('click', () => surface.chooseAttachment());
  settings.addEventListener('click', () => {
    select({ kind: 'node', id: graph.settings });
    // The settings are what the student asked for: on a phone their card opens at once, with focus on its heading.
    propertiesDrawer.expand({ focus: true });
  });
  styleButton.addEventListener('click', () => host.openStyles());
  alternate.addEventListener('click', () => {
    properties.flush();
    if (!graph.alternate) return;
    view = graph.alternate.view;
    selection = null;
    surface.cancel();
    announce();
    draw({ focus: true });
    host.placeChanged();
  });
  get('diagram-fit').addEventListener('click', surface.fit);
  resetLayoutButton.addEventListener('click', resetLayout);
  get('diagram-zoom-in').addEventListener('click', () => surface.zoom(1.2));
  get('diagram-zoom-out').addEventListener('click', () => surface.zoom(1 / 1.2));
  /** Focus the view's tool `tool` in the build bar, opening the box that holds it; false when it is unavailable. */
  function focusPaletteTool(tool) {
    return surface.focusPaletteTool(tool);
  }

  function revealProblem(target) {
    closeCode();
    if (!sameDiagram(view, target.view)) openScope(target.view);
    dsl.showDiagram();
    if (target.tool && focusPaletteTool(target.tool)) return;
    if (!target.id && target.view.kind === 'workload') {
      if (!workloadPrerequisite.hidden) {
        workloadPrerequisite.focus();
        return;
      }
      if (focusPaletteTool('workload')) return;
    }
    if (!target.id || !selectedItem(graph, target)) {
      title.focus();
      return;
    }
    if (target.rewire) {
      select({ kind: 'edge', id: target.rewire.edge });
      surface.resumeRewire(target.rewire, target);
      surface.focusTarget(target);
      return;
    }
    select({ kind: target.kind, id: target.id });
    if (target.startConnection) surface.beginAt({ node: target.id, port: target.port });
    if (target.milestone) propertiesDrawer.expand();
    if (target.milestone && properties.focusMilestone(target.milestone)) return;
    surface.focusTarget(target);
  }

  /**
   * Open the component at `target` in the Availability view of its scope with the field Watch with a watchdog focused,
   * where watchdogs are shown and chosen (spec section 6).
   */
  function watchWithWatchdog(target, options) {
    host.showDiagramLocation({ ...target, view: availabilityViewOf(target.view) }, options);
    focusField(watchWithField);
  }

  /** The component occurrence selected in an Architecture, Availability or Deployment diagram, with its scope's topology view. */
  function selectedComponent() {
    const item = graph && selectedItem(graph, selection);
    if (item?.kind !== 'instance' || !['topology', 'deployment'].includes(view.kind)) return null;
    return { id: item.record.id, view: { kind: 'topology', ...(view.assembly !== undefined && { assembly: view.assembly }) } };
  }

  connectorCustomize.addEventListener('click', () => {
    if (change(() => diagramUpdate(model, view, { kind: 'node', id: graph.settings }, { customize: true }), 'Connector type customized.')) {
      title.focus();
    }
  });
  // A workload needs a component: offer the first type to place, or New component while the design has no type.
  workloadPrerequisite.addEventListener('click', () => {
    host.openView('topology');
    const first = firstComponentType(model);
    focusPaletteTool(first ? `type:${first.id}` : 'component');
  });
  for (const button of root.querySelectorAll('[data-studio-diagram-pan]')) {
    button.addEventListener('click', () => surface.panBy(...panOffset[button.dataset.studioDiagramPan]));
  }
  // More canvas actions opens over the canvas: Escape (returning focus to it) or a press elsewhere closes it.
  const canvasMore = get('canvas-more');
  canvasMore.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !canvasMore.open) return;
    event.preventDefault();
    canvasMore.open = false;
    canvasMore.querySelector('summary').focus();
  });
  root.ownerDocument.addEventListener('pointerdown', event => {
    if (canvasMore.open && !canvasMore.contains(event.target)) canvasMore.open = false;
  });
  /** Centre the empty-canvas card in the part of the canvas the panels leave free (the whole board when none is). */
  function placeEmptyCanvas() {
    const frame = board.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const free = surface.freeArea();
    const covered = free.width * free.height === 0;
    emptyCanvas.placeIn(covered ? { top: 0, right: 0, bottom: 0, left: 0 } : {
      top: free.top - frame.top,
      right: frame.right - (free.left + free.width),
      bottom: frame.bottom - (free.top + free.height),
      left: free.left - frame.left,
    });
  }

  return {
    counterpart,
    /** The floating panels moved: keep the canvas's work, and its empty-canvas card, clear of `rects` (client px). */
    setObstacles(rects) {
      surface.setObstacles(rects);
      placeEmptyCanvas();
      if (pendingReveal) surface.reveal(pendingReveal);
      else if (revealed && settling) surface.keepClear(revealed);
      pendingReveal = undefined;
      placeSelectionToolbar();
    },
    closePropertiesDrawer: propertiesDrawer.close,
    hasUnappliedText: dsl.hasDraft,
    /** Show the current scope as a diagram, not as text. */
    showDiagram: dsl.showDiagram,
    flushProperties: properties.flush,
    cancelGesture: surface.cancel,
    /** Set the canvas's zoom, as a share of 100 % from the zoom it shows now, or fit the drawing (`'fit'`). */
    /** Fit the whole drawing into the free part of the canvas, as Fit does, without moving focus. */
    fit() {
      surface.fit();
    },
    /** A pipeline stage's fit: the whole drawing, or `least` zoom from card `start` on (diagram-surface.mjs fitReadable). */
    fitReadable: options => surface.fitReadable(options),
    zoomTo(value) {
      if (value === 'fit') surface.fit();
      else surface.zoom(value);
    },
    markProblems(next) {
      if (problems === next) return;
      problems = next;
      if (graph) renderSurface();
    },
    revealProblem,
    addTool,
    /**
     * Add a watchdog of the kind `method` ('ping-echo' or 'heartbeat') in the Availability view, as the tactic catalog
     * does: on the selected component's host, watching it, or unconnected when no component is selected.
     */
    addWatchdog(method) {
      const component = selectedComponent();
      host.showDiagramLocation({ view: availabilityViewOf(component?.view ?? diagramViews.get('topology')) });
      const result = change(() => diagramWatchWith(model, view, { componentId: component?.id, choice: `new:${method}` }), 'Watchdog added.');
      if (result) surface.focusItem(result.select.id);
    },
    watchWithWatchdog,
    /** Hold the run that the Results overlay describes; its results are current until clearResults. */
    showResults(run) {
      currentRun = run;
      resultsPending = false;
      overlays.update({ resultsCurrent: true });
      if (graph) renderSurface();
    },
    /** Results went stale or the design was replaced: drop the run; a checked Results overlay stays checked. */
    clearResults() {
      currentRun = undefined;
      resultsPending = false;
      overlays.clearResults();
      if (graph) renderSurface();
    },
    /**
     * The results are being updated (an Auto-run): keep the last run's rows where they are, each as an "Updating…"
     * placeholder that holds its size, until showResults or clearResults.
     */
    pendResults() {
      if (!currentRun) return;
      resultsPending = true;
      if (graph) renderSurface();
    },
    /**
     * Open the Code view from another panel (`returnView`, such as `design`): it takes the canvas area, and Back from
     * its first step returns to that panel and the control that opened it.
     */
    showCodeFrom(target, returnView) {
      const opener = root.ownerDocument.activeElement;
      host.openView('topology');
      showCode(target);
      codeOpener = opener;
      codeReturnView = returnView;
    },
    assistantView() {
      const item = selectedItem(graph, selection);
      return { projection: { ...view }, selection: item ? {
        ...selection, elementKind: item.kind, label: item.label, recordId: item.record?.id,
      } : null };
    },
    /** The selected element and its view, or null. */
    selection: () => {
      const item = graph && selectedItem(graph, selection);
      return item ? { view, item } : null;
    },
    /**
     * After revealProblem has selected an element: focus its property `field`, first setting it to `value` as
     * one undoable edit when a value is given. The status line names the change.
     */
    changeProperty({ field, value }) {
      if (value !== undefined) {
        const label = properties.fieldLabel(field) ?? field;
        change(() => diagramUpdate(model, view, selection, { [field]: value }), `${label} set to ${value}.`);
      }
      focusField(field);
    },
    /** Turn one overlay on, as Show on diagram does for Results. */
    showOverlay: kind => overlays.show(kind),
    /** Switch overlay `kind` on or off, as its checkbox does. */
    setOverlay: (kind, on) => overlays.set(kind, on),
    /** Open the nested scope `next` inside the shown diagram, as its card's Open does, without moving focus. */
    enterScope: next => openScope(next, { focus: false }),
    /**
     * Select the element `target` ({ kind, id }) of the shown diagram and bring it into view, or clear the selection
     * (null), without moving focus; false when the diagram does not show it.
     */
    selectQuietly(target) {
      if (target && (!graph || !selectedItem(graph, target))) return false;
      select(target && { kind: target.kind, id: target.id });
      return true;
    },
    /** The element that draws `target` ({ kind, id, port? }) on the canvas, brought into view; null when not drawn. */
    elementFor: target => (graph ? surface.showTarget(target) : null),
    lineFor: id => (graph ? surface.lineFor(id) : null),
    /** What the open diagram view shows, for About this view; '' for a view without a description. */
    description: () => emptyCanvas.description(),
    /** Draw the open diagram again, as it is (a pipeline stage's fold opened, a drag put back). */
    redraw() {
      if (graph) draw();
    },
    update(next, { reset = false, layoutOnly = false, problems: updatedProblems = problems } = {}) {
      model = next;
      problems = updatedProblems;
      if (reset) {
        shownKey = 'topology';
        view = diagramViews.get('topology');
        selection = null;
        ancestors.splice(0);
        announce();
      }
      if (reset) closeCode();
      if (layoutOnly && graph) {
        renderSurface();
      } else {
        draw({ resetText: reset });
      }
      code.refresh();
    },
    /**
     * The nested scope open in the shown diagram, for the view history: `{ key, title }`, where `key` names it for
     * restoreScope; null at the top of the diagram.
     */
    scope() {
      const chain = scopeChain();
      if (chain.length === 1 && sameChain(chain, [diagramViews.get(shownKey)])) return null;
      return { key: JSON.stringify(chain), title: graph.title, kind: view.kind };
    },
    restoreScope,
    popupPresentation() {
      const text = dsl.isTextShown();
      const target = code.target();
      return selection || text || target ? { selection, text, code: target } : undefined;
    },
    restorePopupPresentation(presentation) {
      if (selectedItem(graph, presentation.selection)) {
        select(presentation.selection);
        propertiesDrawer.expand();
      }
      if (presentation.text) dsl.showText();
      if (presentation.code && code.canShow(presentation.code)) showCode(presentation.code);
    },
    /** Whether every view in the scope `key` (as `scope()` named it) still exists in the design. */
    scopeExists: key => JSON.parse(key).every(scope => Boolean(graphFor(scope))),
    show(key) {
      const next = diagramViews.get(key);
      if (!next) return;
      shownKey = key;
      closeCode();
      if (!sameDiagram(view, next) || ancestors.length) {
        view = next;
        selection = null;
        ancestors.splice(0);
      }
      surface.cancel();
      announce();
      draw();
    },
  };
}

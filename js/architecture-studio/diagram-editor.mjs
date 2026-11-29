import { diagramAdd, diagramConnect, diagramConnectionIssue, diagramCreateAttached, diagramCreationChoices, diagramRemove, diagramSnapshot, diagramUpdate } from './diagram-model.mjs';
import { canRemoveDiagramItem, mountDiagramProperties } from './diagram-properties.mjs';
import { mountDiagramContextMenu } from './diagram-context-menu.mjs';
import { duplicateDiagramComponent } from './diagram-component-actions.mjs';
import { prepareDiagramReconnection } from './diagram-reconnect.mjs';
import { mountDiagramSurface } from './diagram-surface.mjs';
import { diagramCoordinateLimit } from './diagram-surface-layout.mjs';
import { mountStudioCanvasMode } from './editor-canvas-mode.mjs';
import { mountStudioDsl } from './editor-dsl.mjs';
import { marksForView } from './diagram-issues.mjs';

export const diagramViews = new Map([
  ['topology', { kind: 'topology' }],
  ['deployment-diagram', { kind: 'deployment' }],
  ['workload-diagram', { kind: 'workload' }],
  ['library', { kind: 'library' }],
]);

const panOffset = { left: [140, 0], right: [-140, 0], up: [0, 140], down: [0, -140] };

const notationHelp = {
  component: 'Squares mark typed event ports. Inputs on the left accept events. Outputs on the right emit them. Dashed wires bind an assembly’s public ports to its parts. Other wire captions name Studio delivery modes. A caption can apply to several branches, each of which can be selected. On a selected wire, the round grip moves the source and the diamond grip moves the destination. A named connector box owns its typed roles and the attachments drawn to them.',
  deployment: 'A three-dimensional node represents a physical host. The occurrences inside it share its processing lanes and failure process. Network links between physical hosts show propagation delay and bandwidth with arrows indicating direction. In shared definitions, a host role stands in for an eventual physical placement.',
  activity: 'Rounded rectangles represent actions. Event shapes show inputs and emissions. Observation links record events. Percentages annotate simulation outcomes.',
  state: 'A solid dot marks the initial state. A transition label gives its trigger, any guard in brackets, and any effect after the slash. Percentages annotate simulation outcomes.',
};

function positionsFor(model, key) {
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
  const title = get('diagram-title');
  const description = get('diagram-description');
  const workloadPrerequisite = get('workload-prerequisite');
  const status = get('diagram-status');
  const backButton = get('diagram-back');
  const resetLayoutButton = get('diagram-reset-layout');
  const zoom = get('diagram-zoom');
  const cancel = get('diagram-cancel');
  const createConnected = get('diagram-connect-new');
  const paletteFrame = get('diagram-add');
  const palette = get('palette');
  const paletteToggle = get('palette-toggle');
  const alternate = get('diagram-alternate');
  const settings = get('diagram-settings');
  const commands = get('diagram-commands');
  const compact = root.ownerDocument.defaultView.matchMedia('(max-width: 680px)');
  const setControlsDisclosure = () => {
    commands.open = !compact.matches;
    closePalette();
  };
  compact.addEventListener('change', setControlsDisclosure);
  setControlsDisclosure();
  const notation = get('notation');
  const notationDescription = get('notation-description');
  const heading = title.parentElement;
  const propertiesPanel = get('properties-panel');
  const canvasMode = mountStudioCanvasMode(root);
  let view = diagramViews.get('topology');
  let model;
  let graph;
  let selection = null;
  let problems = [];
  const ancestors = [];

  const announce = message => { status.textContent = message ?? ''; };
  const dsl = mountStudioDsl(root, next => host.commit(next, { notice: 'Text applied.' }), () => properties.flush());
  const surface = mountDiagramSurface(get('viewport'), {
    select,
    remove,
    open: openScope,
    connect: (from, to) => change(() => diagramConnect(model, view, from, to), 'Connection saved.'),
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
    allocate: (sources, to, position) => change(() => {
      let reallocated = model;
      for (const from of sources) reallocated = diagramConnect(reallocated, view, from, to).model;
      return { model: reallocated, select: { kind: 'node', id: sources[0].node } };
    }, 'Allocation saved.', position),
    connectionIssue: (from, to) => diagramConnectionIssue(model, view, from, to),
    prepareReconnect: (id, end) => prepareDiagramReconnection(model, view, graph, id, end),
    reconnect: (move, endpoint) => change(() => move(endpoint), 'Connection moved.'),
    position: (id, point) => {
      cancel.hidden = true;
      return host.commit(withPosition(model, graph.key, id, point), { notice: 'Diagram position saved.' });
    },
    add: (toolId, position) => {
      const result = change(() => diagramAdd(model, view, toolId, selection), 'Element added.', position);
      if (result) closePalette();
      return result?.select?.id;
    },
    attachmentChoices: endpoint => diagramCreationChoices(model, view, endpoint),
    createAttached: (endpoint, choice, position) => change(() => diagramCreateAttached(model, view, endpoint, choice),
      'Element connected.', position)?.select?.id,
    announce,
    onInteraction: state => {
      cancel.hidden = !state;
      createConnected.hidden = state !== 'connecting';
    },
    onZoom: scale => {
      const percent = scale * 100;
      zoom.textContent = `${percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`;
    },
  });
  surface.attachPalette(palette);
  const contextMenu = mountDiagramContextMenu({ menu: get('component-menu'), toggle: get('component-actions'), viewport: get('viewport') }, {
    select, cancel: surface.cancel, placementAt: surface.placementAt, add: surface.addAt,
    remove: () => remove(),
    duplicate(item) {
      const result = change(() => duplicateDiagramComponent(model, view, item.record), 'Component duplicated.', surface.placementNear(item.id));
      if (result) surface.focusItem(result.select.id);
    },
    changeType(item, type) {
      const result = change(() => diagramUpdate(model, view, { kind: 'node', id: item.id }, { type }), 'Component type changed.');
      if (result) surface.focusItem(result.select.id);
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
    report: announce,
    confirm: host.confirm,
    openDefinition: host.openDefinition,
    revealActions(item) {
      return [
        ['Reveal in Architecture', 'topology'], ['Reveal in Deployment', 'deployment-diagram'],
      ].flatMap(([label, destination]) => {
        const target = counterpart(destination, item);
        return target ? [{ label, run: () => host.showDiagramLocation(target) }] : [];
      });
    },
  });

  function graphFor(current, architecture = model) {
    if ((current.assembly && !architecture.assemblyLibrary?.some(item => item.id === current.assembly)) ||
      (current.kind === 'behavior' && !architecture.types.some(type => type.id === current.typeId))) return null;
    return diagramSnapshot(architecture, current);
  }

  function counterpart(key, item = selectedItem(graph, selection)) {
    const base = diagramViews.get(key);
    const sharedViews = ['topology', 'deployment', 'workload'];
    if (!base || view.kind === base.kind || !sharedViews.includes(view.kind) || !sharedViews.includes(base.kind) ||
        !['instance', 'assembly'].includes(item?.kind) || (view.assembly && base.kind === 'workload')) return null;
    const destination = view.assembly ? { ...base, assembly: view.assembly } : base;
    return { view: destination, kind: 'node', id: item.id };
  }

  function renderSurface() {
    const positions = positionsFor(model, graph.key);
    resetLayoutButton.setAttribute('aria-disabled', String(Object.keys(positions).length === 0));
    surface.update(graph, { positions, selection, marks: marksForView(problems, view) });
  }

  function renderSelection() {
    propertiesPanel.hidden = !selection;
    settings.setAttribute('aria-pressed', String(Boolean(graph.settings && selection?.id === graph.settings)));
    renderSurface();
    properties.update(graph, selection, view, model);
    canvasMode.update(Boolean(selection));
    contextMenu.update(graph, selection, view, model);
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

  function closePalette() {
    if (paletteToggle.getAttribute('aria-expanded') !== 'true') return;
    if (palette.contains(root.ownerDocument.activeElement)) paletteToggle.focus({ preventScroll: true });
    paletteToggle.setAttribute('aria-expanded', 'false');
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
    if (graph.key !== previousKey || resetText) canvasMode.closeProperties();
    if (!selectedItem(graph, selection)) selection = null;
    title.textContent = graph.title;
    description.textContent = graph.description ?? '';
    workloadPrerequisite.hidden = graph.key !== 'workload' || !graph.description;
    const toolCount = graph.palette?.length ?? 0;
    if (graph.key !== previousKey || toolCount < 2) closePalette();
    paletteToggle.hidden = toolCount < 2;
    paletteFrame.hidden = toolCount === 0;
    alternate.hidden = !graph.alternate;
    alternate.textContent = graph.alternate?.label ?? '';
    settings.hidden = !graph.settings;
    settings.textContent = graph.settingsLabel ?? 'Component settings';
    notation.hidden = !notationHelp[graph.notation];
    notationDescription.textContent = notationHelp[graph.notation] ?? '';
    backButton.hidden = ancestors.length === 0;
    heading.classList.toggle('studio-view-title-compact', ancestors.length === 0);
    const parentTitle = ancestors.at(-1)?.title;
    if (parentTitle) backButton.textContent = `Back to ${parentTitle}`;
    dsl.update(model, view, { reset: resetText });
    renderSelection();
    if (focus && ancestors.length) title.focus();
  }

  function select(next) {
    if (next?.id === selection?.id && next?.kind === selection?.kind) return;
    properties.flush();
    selection = next;
    renderSelection();
  }

  function remove(target = selection) {
    if (!canRemoveDiagramItem(selectedItem(graph, target))) return;
    select(target);
    if (change(() => diagramRemove(model, view, selection), 'Element removed.')) {
      surface.cancel();
      get('viewport').focus({ preventScroll: true });
    }
  }

  function openScope(next) {
    properties.flush();
    if (!graphFor(next)) return;
    ancestors.push({ view, selection, title: graph.title });
    view = next;
    selection = null;
    surface.cancel();
    announce();
    draw({ focus: true });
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
      if (!host.commit(next, { notice, historyGroup })) {
        selection = previous;
        view = previousView;
        return null;
      }
      announce(notice);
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
      const control = [...diagramViews].find(([, item]) => item.kind === view.kind)?.[0];
      if (control) root.querySelector(`[data-studio-view="${control}"]`)?.focus();
    }
  });
  cancel.addEventListener('click', () => {
    surface.cancel({ focus: true });
    cancel.hidden = true;
  });
  paletteToggle.addEventListener('click', () => {
    paletteToggle.setAttribute('aria-expanded', String(paletteToggle.getAttribute('aria-expanded') !== 'true'));
  });
  createConnected.addEventListener('click', () => surface.chooseAttachment());
  settings.addEventListener('click', () => select({ kind: 'node', id: graph.settings }));
  alternate.addEventListener('click', () => {
    properties.flush();
    if (!graph.alternate) return;
    view = graph.alternate.view;
    selection = null;
    surface.cancel();
    announce();
    draw({ focus: true });
  });
  get('diagram-fit').addEventListener('click', surface.fit);
  resetLayoutButton.addEventListener('click', resetLayout);
  get('diagram-zoom-in').addEventListener('click', () => surface.zoom(1.2));
  get('diagram-zoom-out').addEventListener('click', () => surface.zoom(1 / 1.2));
  function focusPaletteTool(tool) {
    const button = palette.querySelector(`[data-diagram-tool="${CSS.escape(tool)}"]:not(:disabled)`);
    if (!button) return false;
    if (compact.matches && button !== palette.firstElementChild && !paletteToggle.hidden) paletteToggle.setAttribute('aria-expanded', 'true');
    button.focus();
    return true;
  }

  workloadPrerequisite.addEventListener('click', () => {
    host.openView('topology');
    focusPaletteTool('component');
  });
  for (const button of root.querySelectorAll('[data-studio-diagram-pan]')) {
    button.addEventListener('click', () => surface.panBy(...panOffset[button.dataset.studioDiagramPan]));
  }
  return {
    counterpart,
    exitCanvasMode: canvasMode.exit,
    hasUnappliedText: dsl.hasDraft,
    flushProperties: properties.flush,
    cancelGesture: surface.cancel,
    markProblems(next) {
      if (problems === next) return;
      problems = next;
      if (graph) renderSurface();
    },
    revealProblem(target) {
      if (view.kind !== target.view.kind || view.assembly !== target.view.assembly || view.typeId !== target.view.typeId) {
        openScope(target.view);
      }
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
      if (target.milestone && properties.focusMilestone(target.milestone)) return;
      surface.focusTarget(target);
    },
    update(next, { reset = false, layoutOnly = false, problems: updatedProblems = problems } = {}) {
      model = next;
      problems = updatedProblems;
      if (reset) {
        view = diagramViews.get('topology');
        selection = null;
        ancestors.splice(0);
        announce();
      }
      if (layoutOnly && graph) {
        renderSurface();
      } else {
        draw({ resetText: reset });
      }
    },
    show(key) {
      const next = diagramViews.get(key);
      if (!next) return;
      if (view.kind !== next.kind || ancestors.length) {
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

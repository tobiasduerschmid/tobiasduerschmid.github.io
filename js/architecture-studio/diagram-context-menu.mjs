import { componentTypeChoices } from './diagram-component-actions.mjs';
import { tacticsFor, watchOfferFor } from './tactic-catalog.mjs';
import { codeTargetLabel } from './code-targets.mjs';
import { startInlineRename } from './diagram-inline-rename.mjs';
import { contextMenuKey, mountStudioContextMenu } from './editor-context-menu.mjs';

/** Context actions on authored component occurrences. The editor still owns selection and one-step commits. */
export function mountDiagramContextMenu({ menu, toggle, viewport }, host) {
  const { open, submenu, close } = mountStudioContextMenu(menu, toggle);
  let scene;

  const instance = id => scene?.view.kind === 'topology' && scene.graph.nodes.find(item => item.id === id && item.kind === 'instance');
  const controlFor = id => [...viewport.querySelectorAll('[data-diagram-select-node]')].find(control => control.dataset.diagramSelectNode === id);
  const edgeControlFor = id => [...viewport.querySelectorAll('[data-diagram-edge]')].find(control => control.dataset.diagramEdge === id && control.matches('button'));
  /** Any element of the shown diagram: a node by its id, or a connector (edge). */
  const element = (kind, id) => scene && (kind === 'edge' ? scene.graph.edges : scene.graph.nodes).find(item => item.id === id);
  const elementControl = (kind, id) => (kind === 'edge' ? edgeControlFor(id) : controlFor(id));

  /** Rename the element in place, over its label, when it has a name to change. */
  function rename(kind, id) {
    const item = element(kind, id);
    const control = elementControl(kind, id);
    if (!item || !control || !host.canRename({ kind, id })) return false;
    close(false);
    host.select({ kind, id });
    startInlineRename({
      control, value: host.nameOf({ kind, id }), name: `New name for ${item.label}`,
      commit: next => host.rename({ kind, id }, next),
      done: () => (elementControl(kind, host.selection()?.id ?? id) ?? control).focus?.({ preventScroll: true }),
    });
    return true;
  }

  function chooseType(item) {
    const choices = componentTypeChoices(scene.model, scene.view, item.record).map(choice => ({
      label: choice.id, issue: choice.issue,
      run: () => host.changeType(item, choice.id),
    }));
    submenu(`Component types for ${item.label}`, choices.length ? choices : [{ label: 'No other component types', issue: 'Create a type in Components first.' }]);
  }

  function chooseTactic(item, offers) {
    submenu(`Tactics for ${item.label}`, offers.map(({ tactic, label }) => ({ label, run: () => host.useTactic(tactic, item) })));
  }

  function openComponent(item, point, returnTo) {
    host.cancel();
    host.select({ kind: 'node', id: item.id });
    const offers = tacticsFor(item, scene.view, scene.model).filter(({ tactic }) => host.offersTactic(tactic));
    const watch = host.offersWatchdogs() ? watchOfferFor(item, scene.view) : null;
    const code = host.codeTarget(item);
    open(`Actions for ${item.label}`, [
      { label: 'Duplicate', run: () => host.duplicate(item) },
      { label: 'Change component type', more: true, run: () => chooseType(item) },
      ...(offers.length ? [{ label: 'Apply tactic', more: true, run: () => chooseTactic(item, offers) }] : []),
      ...(watch ? [{ label: watch.label, run: () => host.watchWithWatchdog(item) }] : []),
      ...(code ? [{ label: 'Code', name: `Show ${codeTargetLabel(code, scene.model)} as code`, run: () => host.showCode(code) }] : []),
      ...(host.canRename({ kind: 'node', id: item.id }) ? [{ label: 'Rename', run: () => rename('node', item.id) }] : []),
      ...(host.canRemove({ kind: 'node', id: item.id }) ? [{ label: 'Delete', run: host.remove }] : []),
    ], { returnTo, point });
  }

  /** A port's own menu: rename the port where its component type defines it. */
  function openPort(hit, point) {
    host.cancel();
    host.select({ kind: 'node', id: hit.node });
    open(`Actions for port ${hit.port}`, [
      { label: 'Rename', run: () => renamePort(hit) },
      ...(host.propertiesShown() ? [] : [{ label: 'Show properties', run: () => host.showProperties({ kind: 'node', id: hit.node }) }]),
    ], { returnTo: () => hit.control, point });
    return true;
  }

  function renamePort({ node, port, control }) {
    if (!host.canRenamePort({ node, port })) return false;
    close(false);
    startInlineRename({
      control, value: port, name: `New name for port ${port}`,
      commit: next => host.renamePort({ node, port }, next),
      done: () => {
        const after = [...viewport.querySelectorAll('[data-diagram-port]')].find(item => JSON.parse(item.dataset.diagramPort)[0] === node);
        (control.isConnected ? control : after ?? controlFor(node))?.focus?.({ preventScroll: true });
      },
    });
    return true;
  }

  /**
   * Any other element's menu (a node of any view, or a connector): open it, rename it, show its properties, show its
   * code, delete it — whichever applies.
   */
  function openElement(kind, id, point, returnTo) {
    const item = element(kind, id);
    if (!item) return false;
    host.cancel();
    host.select({ kind, id });
    const code = kind === 'node' && host.codeTarget(item);
    const content = item.openLabel ?? ({ behavior: 'behavior', topology: 'assembly' })[item.open?.kind] ?? 'details';
    // A connector is named as its control is (for example "Queued: decoder2.decoded to forwarder.forward").
    const control = elementControl(kind, id);
    const name = kind === 'edge' ? (control?.getAttribute('aria-label') ?? control?.textContent.trim() ?? item.label) : item.label;
    open(`Actions for ${name}`, [
      ...(item.open ? [{ label: `Open ${content}`, run: () => host.openNested(item) }] : []),
      ...(host.canRename({ kind, id }) ? [{ label: 'Rename', run: () => rename(kind, id) }] : []),
      ...(host.propertiesShown() ? [] : [{ label: 'Show properties', run: () => host.showProperties({ kind, id }) }]),
      ...(code ? [{ label: 'Code', name: `Show ${codeTargetLabel(code, scene.model)} as code`, run: () => host.showCode(code) }] : []),
      ...(host.canRemove({ kind, id }) ? [{ label: 'Delete', run: () => host.removeTarget({ kind, id }) }] : []),
    ], { returnTo, point });
    return true;
  }

  /**
   * The canvas menu at the pointer: its *Add component here* list of the view's available parts, directly with
   * `direct` (a double-click), else behind the Canvas actions menu (a right-click).
   */
  function openCanvas(event, { direct = false } = {}) {
    const tools = (scene.graph.palette ?? []).filter(tool => !tool.choices && !tool.disabled);
    if (direct && !tools.length) return;
    host.cancel();
    const place = host.placementAt(event);
    const origin = { returnTo: () => viewport, point: { x: event.clientX, y: event.clientY } };
    const parts = tools.map(tool => ({ label: tool.label, run: () => host.add(tool.id, place) }));
    if (!parts.length) parts.push({ label: 'Nothing to add', issue: 'This view has no parts to add.' });
    if (direct) open('Add component here', parts, origin);
    else open('Canvas actions', [{ label: 'Add component here', more: true, run: () => submenu('Add component here', parts) }], origin);
  }

  const onOpenCanvas = target => !target.closest('[data-diagram-node], button, [data-diagram-edge]');

  function selected() {
    return scene?.selection?.kind === 'node' && instance(scene.selection.id);
  }

  toggle.addEventListener('click', () => {
    if (!menu.hidden) return close();
    const item = selected();
    if (item) openComponent(item, null, () => toggle);
  });

  /** The element a pointer or focus target belongs to: a connector, or a node (a port belongs to its node). */
  function targetOf(target) {
    const port = target.closest('[data-diagram-port]');
    if (port) {
      const [node, id] = JSON.parse(port.dataset.diagramPort);
      if (id !== null && host.canRenamePort({ node, port: id })) return { kind: 'port', node, port: id, control: port };
    }
    const edge = target.closest('[data-diagram-edge]');
    if (edge && !target.closest('[data-diagram-node]')) return { kind: 'edge', id: edge.dataset.diagramEdge };
    const card = target.closest('[data-diagram-node]');
    return card ? { kind: 'node', id: card.dataset.diagramNode } : null;
  }

  function openFor(target, point) {
    const hit = targetOf(target);
    if (!hit) return false;
    if (hit.kind === 'port') return openPort(hit, point);
    const item = hit.kind === 'node' && instance(hit.id);
    if (item) {
      openComponent(item, point, () => controlFor(item.id));
      return true;
    }
    return openElement(hit.kind, hit.id, point, () => elementControl(hit.kind, hit.id) ?? viewport);
  }

  // Every element and bare canvas open the Studio's own menu; the browser's menu stays only in text fields.
  viewport.addEventListener('contextmenu', event => {
    if (!scene || event.defaultPrevented || event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    const point = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
    if (!openFor(event.target, point) && onOpenCanvas(event.target)) openCanvas(event);
  });

  // A double-click on a name (an element's, a connector's, or a port) renames it in place, as Rename and F2 do.
  viewport.addEventListener('dblclick', event => {
    if (!scene || event.defaultPrevented) return;
    const named = event.target.closest('[data-diagram-select-node], [data-diagram-port], button[data-diagram-edge]');
    const hit = named && targetOf(named);
    if (!hit) return;
    if (hit.kind === 'port' ? renamePort(hit) : rename(hit.kind, hit.id)) event.preventDefault();
  });

  // A double-click on open canvas offers the view's parts right there (spec section 3, faster paths).
  viewport.addEventListener('dblclick', event => {
    if (!scene || event.defaultPrevented || !onOpenCanvas(event.target)) return;
    event.preventDefault();
    openCanvas(event, { direct: true });
  });

  viewport.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'F2' && !event.shiftKey) {
      const hit = targetOf(event.target);
      if (hit && (hit.kind === 'port' ? renamePort(hit) : rename(hit.kind, hit.id))) event.preventDefault();
      return;
    }
    if (!contextMenuKey(event)) return;
    if (openFor(event.target, null)) event.preventDefault();
  });

  return {
    update(graph, selection, view, model) {
      if (scene?.model !== model || scene.graph.key !== graph.key || scene.selection?.id !== selection?.id) close(false);
      scene = { graph, selection, view, model };
      const item = selected();
      toggle.hidden = !item;
      if (item) toggle.setAttribute('aria-label', `Actions for ${item.label}`);
    },
  };
}

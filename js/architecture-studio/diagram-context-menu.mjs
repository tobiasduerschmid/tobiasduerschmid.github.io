import { componentTypeChoices } from './diagram-component-actions.mjs';
import { tacticsFor, watchOfferFor } from './tactic-catalog.mjs';
import { codeTargetLabel } from './code-targets.mjs';
import { startInlineRename } from './diagram-inline-rename.mjs';

function menuButton(document, { label, name, issue }) {
  const option = document.createElement('button');
  option.type = 'button';
  option.tabIndex = -1;
  option.setAttribute('role', 'menuitem');
  option.textContent = label;
  if (name) option.setAttribute('aria-label', name);
  if (issue) {
    option.setAttribute('aria-disabled', 'true');
    const reason = document.createElement('span');
    reason.className = 'studio-component-menu-note';
    reason.textContent = ` ${issue}`;
    option.append(reason);
  }
  return option;
}

function below(element) {
  const bounds = element.getBoundingClientRect();
  return { x: bounds.left, y: bounds.bottom + 4 };
}

/** Context actions on authored component occurrences. The editor still owns selection and one-step commits. */
export function mountDiagramContextMenu({ menu, toggle, viewport }, host) {
  const document = menu.ownerDocument;
  const window = document.defaultView;
  let scene;
  let opener;
  let anchor;
  let options = [];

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

  function close(restoreFocus = true) {
    if (menu.hidden) return;
    menu.hidePopover?.();
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) opener?.()?.focus({ preventScroll: true });
    options = [];
    opener = null;
  }

  function focusOption(index) {
    const option = options[index];
    for (const item of options) item.tabIndex = item === option ? 0 : -1;
    option.focus({ preventScroll: true });
    option.scrollIntoView({ block: 'nearest' });
  }

  function open(label, entries) {
    const opening = menu.hidden;
    options = entries.map(entry => {
      const option = menuButton(document, entry);
      option.addEventListener('click', () => {
        if (entry.issue) return;
        if (!entry.more) close();
        entry.run();
      });
      return option;
    });
    menu.setAttribute('aria-label', label);
    menu.replaceChildren(...options);
    menu.hidden = false;
    if (opening) menu.showPopover?.();
    const bounds = menu.getBoundingClientRect();
    const margin = 8;
    const clamp = (coordinate, room) => Math.max(margin, Math.min(coordinate, room - margin));
    menu.style.setProperty('--studio-menu-x', `${clamp(anchor.x, window.innerWidth - bounds.width)}px`);
    menu.style.setProperty('--studio-menu-y', `${clamp(anchor.y, window.innerHeight - bounds.height)}px`);
    const first = entries.findIndex(item => !item.issue);
    focusOption(Math.max(0, first));
  }

  function chooseType(item) {
    const choices = componentTypeChoices(scene.model, scene.view, item.record).map(choice => ({
      label: choice.id, issue: choice.issue,
      run: () => host.changeType(item, choice.id),
    }));
    open(`Component types for ${item.label}`, choices.length ? choices : [{ label: 'No other component types', issue: 'Create a type in the library first.' }]);
  }

  function chooseTactic(item, offers) {
    open(`Tactics for ${item.label}`, offers.map(({ tactic, label }) => ({ label, run: () => host.useTactic(tactic, item) })));
  }

  function openComponent(item, point, returnTo) {
    host.cancel();
    host.select({ kind: 'node', id: item.id });
    opener = returnTo;
    anchor = point ?? below(returnTo());
    if (returnTo() === toggle) toggle.setAttribute('aria-expanded', 'true');
    const offers = tacticsFor(item, scene.view, scene.model);
    const watch = watchOfferFor(item, scene.view);
    const code = host.codeTarget(item);
    open(`Actions for ${item.label}`, [
      { label: 'Duplicate', run: () => host.duplicate(item) },
      { label: 'Change component type', more: true, run: () => chooseType(item) },
      ...(offers.length ? [{ label: 'Apply tactic', more: true, run: () => chooseTactic(item, offers) }] : []),
      ...(watch ? [{ label: watch.label, run: () => host.watchWithWatchdog(item) }] : []),
      ...(code ? [{ label: 'Code', name: `Show ${codeTargetLabel(code, scene.model)} as code`, run: () => host.showCode(code) }] : []),
      ...(host.canRename({ kind: 'node', id: item.id }) ? [{ label: 'Rename', run: () => rename('node', item.id) }] : []),
      { label: 'Delete', run: host.remove },
    ]);
  }

  /** A port's own menu: rename the port where its component type defines it. */
  function openPort(hit, point) {
    host.cancel();
    host.select({ kind: 'node', id: hit.node });
    opener = () => hit.control;
    anchor = point ?? below(hit.control);
    open(`Actions for port ${hit.port}`, [
      { label: 'Rename', run: () => renamePort(hit) },
      ...(host.propertiesShown() ? [] : [{ label: 'Show properties', run: () => host.showProperties({ kind: 'node', id: hit.node }) }]),
    ]);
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
    opener = returnTo;
    anchor = point ?? below(returnTo());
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
    ]);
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
    opener = () => viewport;
    anchor = { x: event.clientX, y: event.clientY };
    const parts = tools.map(tool => ({ label: tool.label, run: () => host.add(tool.id, place) }));
    const addHere = () => open('Add component here', parts.length ? parts : [{ label: 'Nothing to add', issue: 'This view has no parts to add.' }]);
    if (direct) addHere();
    else open('Canvas actions', [{ label: 'Add component here', more: true, run: addHere }]);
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
    if (!(event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) return;
    if (openFor(event.target, null)) event.preventDefault();
  });

  menu.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Escape') {
      if (event.key === 'Escape') event.preventDefault();
      close();
      return;
    }
    const index = options.indexOf(document.activeElement);
    const focus = { ArrowUp: (index - 1 + options.length) % options.length, ArrowDown: (index + 1) % options.length,
      Home: 0, End: options.length - 1 };
    if (!Object.hasOwn(focus, event.key)) return;
    event.preventDefault();
    focusOption(focus[event.key]);
  });

  document.addEventListener('pointerdown', event => {
    if (!menu.contains(event.target) && !toggle.contains(event.target)) close(false);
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

import { componentTypeChoices } from './diagram-component-actions.mjs';
import { tacticsFor, watchOfferFor } from './tactic-catalog.mjs';
import { codeTargetLabel } from './code-targets.mjs';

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
      { label: 'Delete', run: host.remove },
    ]);
  }

  function openCanvas(event) {
    host.cancel();
    const place = host.placementAt(event);
    opener = () => viewport;
    anchor = { x: event.clientX, y: event.clientY };
    // What the palette of this view offers: the Availability view adds watchdogs only, the Architecture no watchdog.
    const tools = scene.graph.palette ?? [];
    const offered = id => tools.some(tool => tool.id === id && !tool.disabled);
    open('Canvas actions', [{ label: 'Add component here', more: true, run: () => open('Add component here', [
      ...scene.model.types.filter(type => offered(`type:${type.id}`)).map(type => ({ label: type.id, run: () => host.add(`type:${type.id}`, place) })),
      ...(offered('component') ? [{ label: 'New component type', run: () => host.add('component', place) }] : []),
      ...tools.filter(tool => tool.group === 'Watchdogs').map(tool => ({ label: tool.label, run: () => host.add(tool.id, place) })),
    ]) }]);
  }

  function selected() {
    return scene?.selection?.kind === 'node' && instance(scene.selection.id);
  }

  toggle.addEventListener('click', () => {
    if (!menu.hidden) return close();
    const item = selected();
    if (item) openComponent(item, null, () => toggle);
  });

  viewport.addEventListener('contextmenu', event => {
    if (scene?.view.kind !== 'topology' || event.defaultPrevented) return;
    const card = event.target.closest('[data-diagram-node]');
    const item = card && instance(card.dataset.diagramNode);
    if (item) {
      event.preventDefault();
      const point = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
      openComponent(item, point, () => controlFor(item.id));
    } else if (!card && !event.target.closest('button, [data-diagram-edge]')) {
      event.preventDefault();
      openCanvas(event);
    }
  });

  viewport.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        !(event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) return;
    const item = instance(event.target.closest('[data-diagram-node]')?.dataset.diagramNode);
    if (!item) return;
    event.preventDefault();
    openComponent(item, null, () => controlFor(item.id));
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

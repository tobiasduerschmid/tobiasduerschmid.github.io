import { diagramSnapshot } from './diagram-model.mjs';
import { availabilityViewOf, isMonitoringElement } from './monitoring-filter.mjs';
import { withArticle } from './event-type-edits.mjs';

const resultLimit = 24;
const kinds = {
  instance: 'Component', assembly: 'Assembly', type: 'Component type', host: 'Device', 'host-role': 'Host role',
  'connector-instance': 'Connector', 'connector-type': 'Connector type', connection: 'Connection',
  'connector-attachment': 'Attachment', 'network-link': 'Device link', input: 'Input', output: 'Output',
  'workload-target': 'Workload input', 'workload-completion': 'Workload completion', 'workload-assertion': 'Output check',
  'state-change': 'State change', 'network-settings': 'Network settings', 'event-type': 'Event type', generalization: 'Generalization',
};

function locationsIn(model, view, scope) {
  const { nodes, edges } = diagramSnapshot(model, view);
  const names = new Map(nodes.map(item => [item.id, item.label]));
  const entries = [];
  const add = (name, kind, item, selection, detail) => {
    const caption = [kind, scope, detail].filter(Boolean).join(' · ');
    entries.push({
      name, caption, target: { view, id: item.id, ...selection },
      text: [name, caption, item.record.id, item.label].filter(Boolean).join(' ').toLowerCase(),
    });
  };

  for (const item of nodes) {
    if (item.readOnly || (view.kind === 'workload' && ['instance', 'assembly'].includes(item.kind))) continue;
    const selection = { kind: 'node' };
    add(item.label, kinds[item.kind] ?? item.kind, item, selection, item.detail);
    for (const port of item.ports) {
      if (port.editOnly || port.display || !port.event || view.kind === 'behavior') continue;
      const kind = item.kind === 'connector-instance' ? 'Connector role' : 'Port';
      add(`${item.label}.${port.id}`, kind, item, { ...selection, port: port.id }, port.event);
    }
  }

  const address = ({ node, port }) => `${names.get(node)}.${port}`;
  for (const item of edges) {
    if (item.readOnly || item.presentation === 'containment') continue;
    // A generalization reads as the sentence it states, TimedOut is a Failed.
    const name = item.kind === 'generalization' ? `${item.record.type} is ${withArticle(item.record.parent)}` : `${address(item.from)} → ${address(item.to)}`;
    add(name, kinds[item.kind] ?? item.kind, item, { kind: 'edge' }, item.record.id);
  }
  return entries;
}

/** What only the Availability view of a scope shows: its watchdogs, monitoring connectors, their lines and ports. */
function monitoringLocationsIn(model, view, name, scope) {
  return locationsIn(model, availabilityViewOf(view), name).filter(entry => isMonitoringElement(model, scope, entry.target));
}

function designLocations(model) {
  const scopes = [
    [{ kind: 'library' }, 'Components'], [{ kind: 'topology' }, 'Architecture'], [{ kind: 'deployment' }, 'Deployment'],
    [{ kind: 'workload' }, 'Workloads'],
  ];
  const monitoring = [[{ kind: 'topology' }, 'Availability', model]];
  for (const definition of model.assemblyLibrary ?? []) {
    const { id, label } = definition;
    const name = label?.trim() || id;
    scopes.push([{ kind: 'topology', assembly: id }, `${name} · Architecture`],
      [{ kind: 'deployment', assembly: id }, `${name} · Deployment roles`]);
    monitoring.push([{ kind: 'topology', assembly: id }, `${name} · Availability`, definition]);
  }
  for (const { id } of model.types) scopes.push([{ kind: 'behavior', typeId: id }, `${id} · Behavior`]);
  return [...scopes.flatMap(([view, name]) => locationsIn(model, view, name)),
    ...monitoring.flatMap(([view, name, scope]) => monitoringLocationsIn(model, view, name, scope))];
}

function matchLocations(entries, query) {
  const terms = query.split(/\s+/);
  const rank = ({ name }) => {
    const label = name.toLowerCase();
    if (label === query) return 0;
    if (label.startsWith(query)) return 1;
    return terms.every(term => label.includes(term)) ? 2 : 3;
  };
  return entries.filter(({ text }) => terms.every(term => text.includes(term))).sort((a, b) => rank(a) - rank(b));
}

/** The Studio view (a `data-studio-view` id) that draws a diagram view of a found location. */
function studioViewOfLocation(view) {
  if (view.kind === 'topology') return view.concern ? 'availability' : 'topology';
  if (view.kind === 'deployment') return 'deployment-diagram';
  if (view.kind === 'workload') return 'workload-diagram';
  return 'library';
}

/**
 * Search authored diagram locations and pass the chosen target to the shared reveal operation. Every `[data-studio-find]`
 * button opens the search (the run panel's, and the Menu's on a phone); closed without a choice, it returns focus to
 * the button that opened it, or to another that is on screen when that one is not. Only locations in a view `showsView`
 * accepts are listed (an embedding page's mission may hide views).
 */
export function mountStudioFind(root, { readModel, reveal, beforeOpen, showsView = () => true }) {
  const openers = [...root.querySelectorAll('[data-studio-find]')];
  const dialog = root.querySelector('[data-studio-find-dialog]');
  const form = dialog.querySelector('form');
  const query = form.querySelector('input');
  const status = form.querySelector('[role="status"]');
  const list = form.querySelector('ul');
  const document = root.ownerDocument;
  let entries = [];
  let matches = [];
  let chosen = false;
  let invoker = openers[0];
  const laidOut = element => element.isConnected && element.getClientRects().length > 0;

  function choose(entry) {
    chosen = true;
    dialog.close();
    reveal(entry.target);
  }

  function render() {
    const text = query.value.trim().toLowerCase();
    matches = text ? matchLocations(entries, text) : [];
    list.replaceChildren(...matches.slice(0, resultLimit).map(entry => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const name = document.createElement('strong');
      name.textContent = entry.name;
      const caption = document.createElement('span');
      caption.textContent = entry.caption;
      button.append(name, caption);
      button.addEventListener('click', () => choose(entry));
      row.append(button);
      return row;
    }));
    if (!text) status.textContent = '';
    else if (!matches.length) status.textContent = 'No matching elements.';
    else if (matches.length > resultLimit) status.textContent = `Showing ${resultLimit} of ${matches.length} matches. Add more search terms to narrow the list.`;
    else status.textContent = `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}.`;
  }

  function open(from) {
    if (dialog.open) return;
    invoker = from;
    beforeOpen();
    chosen = false;
    entries = designLocations(readModel()).filter(entry => showsView(studioViewOfLocation(entry.target.view)));
    query.value = '';
    render();
    dialog.showModal();
    query.focus();
  }

  for (const opener of openers) opener.addEventListener('click', () => open(opener));
  dialog.querySelector('[data-studio-find-close]').addEventListener('click', () => dialog.close());
  query.addEventListener('input', render);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (matches.length) choose(matches[0]);
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!chosen) (laidOut(invoker) ? invoker : openers.find(laidOut) ?? invoker).focus();
  });
  // The book's links and switches in the Menu are page controls: Control+K there is the browser's.
  root.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey ||
        event.ctrlKey === event.metaKey || event.key.toLowerCase() !== 'k' || event.target.isContentEditable ||
        event.target.closest('input, textarea, select, [role="textbox"], dialog[open], [data-assistant-chat], [data-assistant-preview], [data-studio-menu-book]')) return;
    event.preventDefault();
    open(event.target);
  });
}

// Renders the tactic catalog as cards grouped by quality and category, each category a disclosure that names its
// count. Each card states the approach, what the tactic promotes and inhibits, and how the Studio expresses it,
// with its action: use a recorded tactic, show where its property is changed, or add a watchdog of a kind. The host
// decides what those actions do, and which category fits where the student came from.
import { tacticCatalog } from './tactic-catalog.mjs';

function element(document, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function groupBy(entries, key) {
  const groups = new Map();
  for (const entry of entries) groups.set(entry[key], [...groups.get(entry[key]) ?? [], entry]);
  return groups;
}

function studioText(entry) {
  return entry.studio.kind === 'none' ? `${entry.inStudio} ${entry.studio.reason}` : entry.inStudio;
}

const watchdogLabels = { 'ping-echo': 'Add a ping/echo watchdog', heartbeat: 'Add a heartbeat watchdog' };

/** The card's actions as `[label, run]` pairs: one per watchdog kind it adds, or its one rewrite or property action. */
function actionsOf(entry, host) {
  const { studio } = entry;
  if (studio.kind === 'watchdog') {
    return (studio.method ? [studio.method] : Object.keys(watchdogLabels)).map(method => [watchdogLabels[method], () => host.watch(method)]);
  }
  // On an exercise page, a tactic the exercise does not offer is described and cannot be used.
  if (studio.kind === 'rewrite' && !(host.offersTactic?.(studio.tactic) ?? true)) return [];
  const action = { rewrite: ['Use this tactic', host.use], property: ['Show where to change it', host.locate] }[studio.kind];
  return action ? [[action[0], () => action[1](entry)]] : [];
}

function card(document, entry, host) {
  const item = element(document, 'li', undefined, 'studio-tactic-card');
  const heading = element(document, 'h4', entry.name);
  heading.id = `architecture-studio-tactic-${entry.id}`;
  item.setAttribute('aria-labelledby', heading.id);
  const facts = element(document, 'dl');
  for (const [term, value] of [['Approach', entry.approach], ['Promotes', entry.promotes], ['Inhibits', entry.inhibits], ['In the Studio', studioText(entry)]]) {
    facts.append(element(document, 'dt', term), element(document, 'dd', value));
  }
  item.append(heading, facts);
  const buttons = actionsOf(entry, host).map(([label, run]) => {
    const button = element(document, 'button', label);
    button.type = 'button';
    button.setAttribute('aria-label', `${label}: ${entry.name}`);
    button.addEventListener('click', run);
    return button;
  });
  if (buttons.length) {
    const actions = element(document, 'div', undefined, 'studio-actions studio-tactic-actions');
    actions.append(...buttons);
    item.append(actions);
  }
  return item;
}

function category(document, quality, name, members, host) {
  const disclosure = element(document, 'details', undefined, 'studio-tactic-category');
  disclosure.dataset.studioTacticCategory = `${quality}: ${name}`;
  const summary = element(document, 'summary', name);
  summary.append(' ', element(document, 'span', `· ${members.length} ${members.length === 1 ? 'tactic' : 'tactics'}`, 'studio-tactic-count'));
  const list = element(document, 'ul', undefined, 'studio-tactic-cards');
  list.setAttribute('aria-label', `${quality}: ${name}`);
  list.append(...members.map(entry => card(document, entry, host)));
  disclosure.append(summary, list);
  return disclosure;
}

/**
 * Fill `container` with the catalog. `host.use(entry)` runs a recorded tactic; `host.locate(entry)` opens its
 * property; `host.watch(method)` adds a watchdog of that kind, 'ping-echo' or 'heartbeat'. Returns `{ openCategory(fit) }`, which opens the category `fit` names (`{ quality, category }`) and
 * closes the others; a null `fit` closes them all.
 */
export function renderTacticCatalog(container, host) {
  const document = container.ownerDocument;
  const sections = [...groupBy(tacticCatalog, 'quality')].map(([quality, entries]) => {
    const section = element(document, 'section', undefined, 'studio-tactic-quality');
    section.append(element(document, 'h3', quality));
    for (const [name, members] of groupBy(entries, 'category')) section.append(category(document, quality, name, members, host));
    return section;
  });
  container.replaceChildren(...sections);
  return {
    openCategory(fit) {
      const wanted = fit && `${fit.quality}: ${fit.category}`;
      for (const disclosure of container.querySelectorAll('[data-studio-tactic-category]')) {
        disclosure.open = disclosure.dataset.studioTacticCategory === wanted;
      }
    },
  };
}

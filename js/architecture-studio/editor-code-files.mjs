// The Code view's file list: renders the folders and files of code-files.mjs as nested lists beside the code. Folders
// are disclosures; a file is a button that opens its class, with a second button that shows or hides its members; a
// member is a button that opens its element. The entry the view shows is marked current, and the folders and file
// that hold it are open; whether any other folder or file is open is the student's choice while the page is open.
import { codeTargetKey } from './code-targets.mjs';

/** @typedef {import('./code-files.mjs').CodeFolder} CodeFolder */
/** @typedef {import('./code-files.mjs').CodeFile} CodeFile */

/** The folders open before the student opens or closes any. */
const openAtFirst = new Set(['Your design']);

function element(document, tag, className, text) {
  const created = document.createElement(tag);
  if (className) created.className = className;
  if (text !== undefined) created.textContent = text;
  return created;
}

const holds = (entry, key) => (entry.kind === 'folder'
  ? entry.children.some(child => holds(child, key))
  : codeTargetKey(entry.target) === key || entry.members.some(member => codeTargetKey(member.target) === key));

/**
 * Mount the file list in its container.
 * @param {HTMLElement} container The `[data-studio-code-files]` navigation.
 * @param {{ open: (target: import('./code-targets.mjs').CodeTarget) => void }} host `open` shows a target's code.
 */
export function mountCodeFiles(container, host) {
  const document = container.ownerDocument;
  const heading = element(document, 'h4', 'studio-code-files-title', 'Files');
  heading.id = `${container.id}-title`;
  container.setAttribute('aria-labelledby', heading.id);
  const list = element(document, 'ul', 'studio-code-tree');
  container.replaceChildren(heading, list);
  // Folders by path and files by target, whether the student left them open.
  const openFolders = new Map();
  const openFiles = new Map();
  const entryTargets = new WeakMap();

  function entryButton(name, target, currentKey, detail) {
    const button = element(document, 'button', 'studio-code-entry', name);
    button.type = 'button';
    if (detail) button.append(' ', element(document, 'span', 'studio-code-entry-detail', detail));
    if (codeTargetKey(target) === currentKey) button.setAttribute('aria-current', 'true');
    entryTargets.set(button, target);
    return button;
  }

  /** @param {CodeFile} file */
  function fileItem(file, currentKey) {
    const item = element(document, 'li', 'studio-code-file');
    const key = codeTargetKey(file.target);
    item.append(entryButton(file.name, file.target, currentKey));
    if (!file.members.length) return item;
    const members = element(document, 'ul', 'studio-code-members');
    members.id = `${container.id}-members-${key.replace(/[^\w-]/g, '_')}`;
    members.append(...file.members.map(member => {
      const row = element(document, 'li');
      row.append(entryButton(member.name, member.target, currentKey, member.detail));
      return row;
    }));
    const expanded = holds(file, currentKey) || (openFiles.get(key) ?? false);
    members.hidden = !expanded;
    const toggle = element(document, 'button', 'studio-code-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', `Members of ${file.name}`);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-controls', members.id);
    toggle.addEventListener('click', () => {
      members.hidden = !members.hidden;
      toggle.setAttribute('aria-expanded', String(!members.hidden));
      openFiles.set(key, !members.hidden);
    });
    item.prepend(toggle);
    item.append(members);
    return item;
  }

  /** @param {CodeFolder} folder */
  function folderItem(folder, path, currentKey) {
    const item = element(document, 'li', 'studio-code-folder');
    const details = element(document, 'details');
    details.open = holds(folder, currentKey) || (openFolders.get(path) ?? openAtFirst.has(path));
    details.addEventListener('toggle', () => openFolders.set(path, details.open));
    const children = element(document, 'ul');
    children.append(...folder.children.map(child => (child.kind === 'folder'
      ? folderItem(child, `${path}/${child.name}`, currentKey) : fileItem(child, currentKey))));
    details.append(element(document, 'summary', '', folder.name), children);
    item.append(details);
    return item;
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('button.studio-code-entry');
    if (button && entryTargets.has(button)) host.open(entryTargets.get(button));
  });

  return {
    /**
     * Show `tree` with the entry of `current` marked and the folders and file that hold it open, and scroll the list,
     * never the page, so that the entry is in view.
     * @param {CodeFolder[]} tree
     * @param {import('./code-targets.mjs').CodeTarget} current
     */
    render(tree, current) {
      const currentKey = codeTargetKey(current);
      list.replaceChildren(...tree.map(folder => folderItem(folder, folder.name, currentKey)));
      const entry = list.querySelector('[aria-current="true"]');
      if (!entry) return;
      const shown = container.getBoundingClientRect();
      const { top, bottom } = entry.getBoundingClientRect();
      if (top < shown.top || bottom > shown.bottom) container.scrollTop += top - shown.top - shown.height / 3;
    },
  };
}

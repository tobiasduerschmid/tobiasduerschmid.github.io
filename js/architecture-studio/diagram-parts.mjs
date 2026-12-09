import { locatePart, partsHierarchy } from './parts-hierarchy.mjs';
import { diagramIcon, diagramTool, diagramToolChoice } from './diagram-surface-markup.mjs';
import { phoneQuery } from './editor-panels.mjs';
import { closesFirst, studioEscape } from './escape-order.mjs';
import { keepTabInside, setModal } from './sheet-focus.mjs';

/**
 * The build bar and its parts boxes (spec section 3). The bar shows the current view's part categories: a category of
 * one or two plain tools shows them on the bar; any other opens its box beside the bar, with the category's choices
 * first, then its parts, and a row for each nested group (the Connector catalog, New component type), which opens a
 * nested box beside it. A box with nothing of its own to place yet says so above its nested rows (the category's
 * note). *Search* opens the box with a field that filters every part of the view by label.
 *
 * Boxes stay open after a part is placed. A box closes with its × button, with Esc wherever focus is (the innermost
 * first, focus back to the button that opened it) or when another category opens. This module owns what the bar and the boxes show and
 * which box is open; the host places, drags and chooses: `host = { place(toolId), drag(event, toolId),
 * choose(choiceId, value), chosen(choiceId) }`.
 *
 * On a phone (phoneQuery) the bar is one *Add* button that opens the parts as a bottom sheet, one level at a time:
 * *Add to <view>* lists the categories as rows (a category of one or two plain tools lists its tools directly) and
 * *Search*; a category's row shows its parts in the sheet, with *Back*; a nested row likewise. Focus moves to each
 * level's heading; *Back* and Esc lead up one level, focus on the row that led down; at the first level Esc and ×
 * close the sheet onto *Add*. Placing a part closes the sheet. The sheet is a modal dialog: Tab stays inside it.
 * Turning the phone across the boundary closes every box, and focus inside one goes to the opener's counterpart on the
 * new layout (the category's bar button, or *Add*).
 *
 * `container` holds the bar (`[data-studio-float="build"]`, labelled "Add to <view>") with its *Add* button
 * (`[data-studio-parts-add]`), its category list (`[data-studio-build-categories]`) and its *Search* button
 * (`[data-studio-parts-search]`), and the two boxes (`[data-studio-parts-box="category"]` and `="nested"`), each with a
 * *Back* button (`[data-studio-parts-back]`), a title (`[data-studio-parts-title]`), a close button
 * (`[data-studio-parts-close]`) and a list (`[data-studio-parts-list]`); the category box also holds the search field
 * (`[data-studio-parts-search-field]`, `[data-studio-parts-query]`, `[data-studio-parts-matches]`).
 */

const searchId = 'search';
const searchHeading = 'Search';
/** The sheet's first level, which lists the categories (phone only). */
const rootId = 'add';
const categoryIcons = {
  components: 'M7 3h14v15H7z M3 6.5h7v3H3z M3 11.5h7v3H3z',
  connectors: 'M3 10.5h15 M15 6.5l4 4-4 4 M3 10.5a1.5 1.5 0 1 0 0 .1',
  'public-ports': 'M14 4h8v13h-8z M2 10.5h12m-4-4 4 4-4 4',
  watchdogs: 'M12 2.5l8 3v5.5c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V5.5z',
};
const defaultCategoryIcon = 'M3 3h7v7H3z M14 3h7v7h-7z M3 12h7v7H3z M14 12h7v7h-7z';

const domId = text => text.replace(/[^A-Za-z0-9-]/g, '-');

export function mountDiagramParts(container, host) {
  const document = container.ownerDocument;
  const bar = container.querySelector('[data-studio-float="build"]');
  const categoryList = container.querySelector('[data-studio-build-categories]');
  const searchButton = container.querySelector('[data-studio-parts-search]');
  const addButton = container.querySelector('[data-studio-parts-add]');
  const phone = document.defaultView.matchMedia(phoneQuery);
  const sheet = () => phone.matches;
  const box = container.querySelector('[data-studio-parts-box="category"]');
  const nestedBox = container.querySelector('[data-studio-parts-box="nested"]');
  const searchField = box.querySelector('[data-studio-parts-search-field]');
  const query = box.querySelector('[data-studio-parts-query]');
  const matches = box.querySelector('[data-studio-parts-matches]');
  const part = (element, name) => element.querySelector(`[data-studio-parts-${name}]`);

  let hierarchy = partsHierarchy([]);
  let tools = [];
  let signature;
  // The open category box (a category id, 'search', or on a phone 'add') and the label of the open nested box.
  let open = null;
  let nested = null;
  // What each box shows now, so show() rebuilds a box only when that changes.
  let shownBox = null;
  let shownNested = null;

  const openCategory = () => hierarchy.categories.find(item => item.id === open);
  const openNested = () => openCategory()?.entries.find(entry => entry.kind === 'nested' && entry.label === nested);
  const opener = () => {
    if (sheet()) return open ? addButton : null;
    return open === searchId ? searchButton : categoryList.querySelector(`[data-studio-parts-category="${CSS.escape(open ?? '')}"]`);
  };
  const nestedOpener = () => box.querySelector(`[data-studio-parts-nested="${CSS.escape(nested ?? '')}"]`);
  /** The bar's name, "Add to <view>", which heads the sheet's first level. */
  const barName = () => bar.getAttribute('aria-labelledby').split(/\s+/)
    .map(id => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(' ');

  /** A part's row: its tool button and, as visible secondary text describing it, why it is unavailable and its note. */
  function partRow(tool, prefix) {
    const row = document.createElement('div');
    row.className = 'studio-parts-row';
    const button = diagramTool(document, tool);
    button.removeAttribute('aria-description');
    button.removeAttribute('title');
    row.append(button);
    const text = [typeof tool.disabled === 'string' ? tool.disabled : '', tool.note ?? ''].filter(Boolean).join(' ');
    if (text) {
      const note = document.createElement('span');
      note.className = 'studio-parts-note';
      note.id = `${prefix}-${domId(tool.id)}`;
      note.textContent = text;
      button.setAttribute('aria-describedby', note.id);
      row.append(note);
    }
    return row;
  }

  const choiceRow = item => diagramToolChoice(document, item, host.chosen(item.id));

  /** A box's note, such as No component types yet.: plain text read with the box, neither a part nor a stop for Tab. */
  function noteRow(text) {
    const note = document.createElement('p');
    note.className = 'studio-parts-empty';
    note.textContent = text;
    return note;
  }

  function nestedRow({ label, tools: entries }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'studio-parts-nested';
    button.dataset.studioPartsNested = label;
    button.setAttribute('aria-controls', nestedBox.id);
    const name = document.createElement('span');
    name.textContent = label;
    const count = document.createElement('span');
    count.className = 'studio-parts-count';
    count.textContent = String(entries.length);
    // The count is what the box holds; the name alone names the button.
    count.setAttribute('aria-hidden', 'true');
    button.append(name, count, diagramIcon(document, 'M9 5l6 5.5-6 5.5', 'studio-parts-chevron'));
    return button;
  }

  /** A row of the sheet's first level that shows a category's parts (or the search), with how many it holds. */
  function categoryRow(id, label, count) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'studio-parts-nested';
    button.dataset.studioPartsCategory = id;
    const name = document.createElement('span');
    name.textContent = label;
    button.append(name);
    if (count !== undefined) {
      const number = document.createElement('span');
      number.className = 'studio-parts-count';
      number.textContent = String(count);
      number.setAttribute('aria-hidden', 'true');
      button.append(number);
    }
    button.append(diagramIcon(document, 'M9 5l6 5.5-6 5.5', 'studio-parts-chevron'));
    return button;
  }

  const partCount = category => category.entries.reduce((sum, entry) => sum + (entry.kind === 'tool' ? 1 : entry.tools.length), 0);

  /** The sheet's first level: each category as a row, a direct category's tools as parts, then Search. */
  function rootRows() {
    const rows = hierarchy.categories.flatMap(category => (category.direct
      ? category.entries.map(entry => partRow(entry.tool, box.id))
      : [categoryRow(category.id, category.label, partCount(category))]));
    return tools.length ? [...rows, categoryRow(searchId, searchHeading)] : rows;
  }

  function categoryButton(category) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'studio-build-button';
    button.dataset.studioPartsCategory = category.id;
    button.setAttribute('aria-controls', box.id);
    button.append(diagramIcon(document, categoryIcons[category.id] ?? defaultCategoryIcon, 'studio-build-icon'),
      document.createTextNode(category.label));
    return button;
  }

  /** The bar's categories and tools; on a phone Add alone stands for them, so the bar holds none. */
  function renderBar() {
    categoryList.replaceChildren(...(sheet() ? [] : hierarchy.categories.flatMap(category => (category.direct
      ? category.entries.map(entry => diagramTool(document, entry.tool))
      : [categoryButton(category)]))));
    searchButton.hidden = !tools.length;
    addButton.hidden = !tools.length && !hierarchy.categories.length;
  }

  /** Fill a box with its heading and rows; `back` names the level its Back button leads to (a phone's sheet only). */
  function fill(target, heading, rows, back) {
    part(target, 'title').textContent = heading;
    const close = part(target, 'close');
    close.setAttribute('aria-label', `Close ${heading}`);
    close.title = `Close ${heading}`;
    const backButton = part(target, 'back');
    backButton.hidden = !back;
    if (back) {
      backButton.setAttribute('aria-label', `Back to ${back}`);
      backButton.title = `Back to ${back}`;
    }
    part(target, 'list').replaceChildren(...rows);
  }

  function searchRows() {
    const text = query.value.trim().toLowerCase();
    const found = tools.filter(tool => tool.label.toLowerCase().includes(text));
    const summary = !text ? '' : found.length ? `${found.length} ${found.length === 1 ? 'part matches' : 'parts match'}.` : 'No parts match.';
    if (matches.textContent !== summary) matches.textContent = summary;
    return found.map(tool => partRow(tool, `${box.id}-found`));
  }

  /**
   * Show the open boxes and mark which buttons opened them. A box's rows are built again only when what it shows
   * changed (another category, query or palette), so the focused row survives opening and closing a nested box.
   */
  function show() {
    const category = openCategory();
    if (open !== searchId && !(sheet() && open === rootId) && !category) open = null;
    if (!openNested()) nested = null;
    // On a phone the sheet shows one level: a nested box takes the category's place.
    box.hidden = !open || (sheet() && Boolean(nested));
    nestedBox.hidden = !nested;
    // A hidden box is no dialog: only the shown level of the phone's sheet is marked modal.
    for (const level of [box, nestedBox]) setModal(level, sheet() && !level.hidden);
    searchField.hidden = open !== searchId;
    const root = sheet() ? barName() : undefined;
    const boxContent = open && JSON.stringify([signature, open, open === searchId ? query.value : '', root]);
    if (boxContent && boxContent !== shownBox) {
      if (open === rootId) fill(box, root, rootRows());
      else if (open === searchId) fill(box, searchHeading, searchRows(), root);
      else {
        fill(box, category.heading, [
          ...(category.note ? [noteRow(category.note)] : []),
          ...category.choices.map(choiceRow),
          ...category.entries.map(entry => (entry.kind === 'tool' ? partRow(entry.tool, box.id) : nestedRow(entry))),
        ], root);
      }
    }
    shownBox = boxContent;
    const nestedContent = nested && JSON.stringify([signature, open, nested, root]);
    if (nestedContent && nestedContent !== shownNested) {
      fill(nestedBox, nested, openNested().tools.map(tool => partRow(tool, nestedBox.id)), root && category.heading);
    }
    shownNested = nestedContent;
    for (const button of [...categoryList.querySelectorAll('[data-studio-parts-category]'), searchButton, addButton]) {
      button.setAttribute('aria-expanded', String(button === opener()));
    }
    for (const button of box.querySelectorAll('[data-studio-parts-nested]')) {
      button.setAttribute('aria-expanded', String(button.dataset.studioPartsNested === nested));
    }
  }

  /** Focus a level of the phone's sheet: its heading, so the student hears where they are. */
  const focusLevel = target => part(target, 'title').focus({ preventScroll: true });

  function toggleBox(id) {
    // On a phone a category's row leads down from the first level; there is nothing to toggle.
    open = sheet() && open === rootId ? id : open === id ? null : id;
    nested = null;
    if (id === searchId) query.value = '';
    show();
    if (open === searchId) query.focus();
    else if (sheet() && open) focusLevel(box);
  }

  /** On a phone: lead up from a category to the first level, focus on the category's row. */
  function backToRoot() {
    const left = open;
    open = rootId;
    nested = null;
    show();
    box.querySelector(`[data-studio-parts-category="${CSS.escape(left)}"]`)?.focus();
  }

  /** Close the innermost open box; with `focus`, return focus to the button that opened it. Answers whether one was open. */
  function closeInnermost({ focus = false } = {}) {
    if (sheet() && open && open !== rootId && !nested) {
      backToRoot();
      return true;
    }
    const target = nested ? nestedOpener() : opener();
    if (!target) return false;
    if (nested) nested = null;
    else open = null;
    show();
    if (focus) target.focus();
    return true;
  }

  /** Close every box; focus inside one moves to the button that opened the outer box. */
  function closeAll() {
    const target = opener();
    const focusInBox = [box, nestedBox].some(element => element.contains(document.activeElement));
    open = null;
    nested = null;
    show();
    if (focusInBox) target?.focus({ preventScroll: true });
  }

  /** What has focus in the bar or a box, as a selector that finds it again after a render. */
  function focusedSelector() {
    const active = document.activeElement;
    if (!container.contains(active) || active === query) return null;
    const keys = ['diagramTool', 'diagramChoice', 'studioPartsCategory', 'studioPartsNested'];
    const key = keys.find(name => active.dataset[name] !== undefined);
    if (!key) return null;
    const attribute = key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
    return `[data-${attribute}="${CSS.escape(active.dataset[key])}"]`;
  }

  container.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target || !container.contains(target)) return;
    if (target.matches('[data-studio-parts-close]')) {
      const level = target.closest('[data-studio-parts-box]');
      if (sheet()) closeAll();
      else {
        if (level === box && nested) nested = null;
        closeInnermost({ focus: true });
      }
    } else if (target.matches('[data-studio-parts-back]')) closeInnermost({ focus: true });
    else if (target === addButton) {
      if (open) closeAll();
      else toggleBox(rootId);
    }
    else if (target.matches('[data-studio-parts-category]')) toggleBox(target.dataset.studioPartsCategory);
    else if (target === searchButton) toggleBox(searchId);
    else if (target.matches('[data-studio-parts-nested]')) {
      nested = nested === target.dataset.studioPartsNested ? null : target.dataset.studioPartsNested;
      show();
      if (sheet() && nested) focusLevel(nestedBox);
    } else if (target.matches('[data-diagram-tool]:not(:disabled)')) {
      host.place(target.dataset.diagramTool);
      // On a phone the sheet covers the canvas: it closes once the part is placed (and focused).
      if (sheet()) closeAll();
    }
  });
  container.addEventListener('pointerdown', event => {
    const id = event.target.closest('[data-diagram-tool]:not(:disabled)')?.dataset.diagramTool;
    if (id) host.drag(event, id);
  });
  container.addEventListener('change', event => {
    const choice = event.target.closest('[data-diagram-choice]');
    if (choice) host.choose(choice.dataset.diagramChoice, choice.value);
  });
  query.addEventListener('input', () => show());
  // Between the bar and the sheet every box closes and the bar is built again.
  phone.addEventListener('change', () => {
    const left = open;
    const hadFocus = [box, nestedBox, addButton, bar].some(element => element.contains(document.activeElement));
    open = null;
    nested = null;
    renderBar();
    show();
    if (!hadFocus) return;
    const counterpart = sheet() ? addButton
      : left === searchId ? searchButton
        : categoryList.querySelector(`[data-studio-parts-category="${CSS.escape(left ?? '')}"]`) ?? categoryList.querySelector('button');
    counterpart?.focus({ preventScroll: true });
  });
  container.addEventListener('keydown', event => {
    if (sheet() && open) keepTabInside(nested ? nestedBox : box, event);
  });
  // On the document, wherever focus is in the Studio (on a part just placed from the box, say), so an open box closes
  // before the full screen does; anything nearer to focus, another open thing holding focus, or a dialog goes first.
  const studio = container.closest('[data-architecture-studio]') ?? container;
  document.addEventListener('keydown', event => {
    if (!studioEscape(studio, event) || !closesFirst(studio, container)) return;
    if (closeInnermost({ focus: true })) event.preventDefault();
  });

  return {
    /** Show the parts of `palette` (the view's tools and choices); an unchanged palette is left as it is. */
    render(palette) {
      const next = JSON.stringify(palette);
      if (next === signature) return;
      signature = next;
      const focused = focusedSelector();
      hierarchy = partsHierarchy(palette);
      tools = palette.filter(item => !item.choices);
      renderBar();
      show();
      if (focused) container.querySelector(focused)?.focus({ preventScroll: true });
    },
    /** Focus the available tool `toolId`, opening the boxes that hold it. Answers whether there is one to focus. */
    focusTool(toolId) {
      const place = tools.some(tool => tool.id === toolId && !tool.disabled) && locatePart(hierarchy, toolId);
      if (!place) return false;
      const direct = hierarchy.categories.find(category => category.id === place.categoryId).direct;
      if (sheet()) {
        open = direct ? rootId : place.categoryId;
        nested = place.nested;
        show();
      } else if (!direct) {
        open = place.categoryId;
        nested = place.nested;
        show();
      }
      const button = container.querySelector(`[data-diagram-tool="${CSS.escape(toolId)}"]`);
      button?.focus();
      return Boolean(button);
    },
    close: closeAll,
  };
}

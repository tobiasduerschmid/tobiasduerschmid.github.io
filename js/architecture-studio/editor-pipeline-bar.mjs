/**
 * A pipeline stage's bar (editor-pipeline.mjs): one line at the stage's top, always inside its frame, holding the
 * palette's button, and (beside it, the legend and the prompt); the chosen box's or pipe's keys stand beside that box or
 * pipe on the canvas. The palette is a
 * list that lies over the canvas and scrolls inside the frame without moving the diagram: grouped, each entry with
 * what it does and costs, opened with focus on its first entry, closed when an entry is chosen or dragged out.
 *
 * mountStageBar(bar, host) with host = {
 *   entries() → [{ type, label, does?, cost?, group, store? }],
 *   groups() → [{ id, heading, line, collapsed? }]   the list's groups in order (pipeline-mission.mjs `groups`)
 *   choose(type)                     an entry chosen for placing (a pipe or a box is chosen next)
 *   drop(type, clientX, clientY)     an entry dragged and let go over the canvas
 *   act(action)                      'move' | 'connect' | 'remove' | 'fold' | 'open' on the selection
 *   pressItem(item)                  a waiting item's key pressed (a chosen queue's items, pipeline.pressItems)
 * } → { show(selection), openPalette(), closePalette(), paletteOpen() }
 * `selection` is { label, actions: [action], names?: { [action]: accessible name }, items?: [{ item, name }] } or null.
 */
const ACTION_WORDS = Object.freeze({ move: 'Move', connect: 'Connect', remove: 'Delete', fold: 'Fold', open: 'Open' });
const DRAG_START_PX = 6;

const element = (document, tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function mountStageBar(bar, host) {
  const document = bar.ownerDocument;
  const window = document.defaultView;
  const open = element(document, 'button', 'studio-stage-palette-button', 'Filters');
  open.type = 'button';
  open.setAttribute('aria-expanded', 'false');
  const actions = element(document, 'div', 'studio-stage-actions');
  actions.setAttribute('role', 'group');
  actions.hidden = true;
  const palette = element(document, 'div', 'studio-stage-palette');
  palette.id = 'studio-stage-palette';
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', 'Palette');
  palette.hidden = true;
  open.setAttribute('aria-controls', palette.id);
  bar.prepend(open);
  // The list lies over the canvas, under the bar: the canvas's board holds it, so it scrolls inside the frame. The chosen
  // part's keys stand there too, beside the part (place), right after the canvas in the tab order.
  const viewport = bar.closest('.architecture-studio').querySelector('[data-studio-viewport]');
  const board = viewport.parentElement;
  viewport.after(actions);
  board.append(palette);
  let anchor = null;
  /** The keys under the chosen part (above it when there is no room below), inside the canvas. */
  function place() {
    if (!anchor?.isConnected) actions.hidden = true;
    if (actions.hidden) return;
    const frame = viewport.getBoundingClientRect();
    const origin = board.getBoundingClientRect();
    const part = anchor.getBoundingClientRect();
    if (actions.classList.contains('has-items')) {
      placeItems(frame, origin, part);
      return;
    }
    const width = actions.offsetWidth;
    const height = actions.offsetHeight;
    const left = Math.max(frame.left + 4, Math.min(frame.right - width - 4, part.left));
    let top = part.bottom + 6;
    if (top + height > frame.bottom - 4) top = part.top - height - 6;
    top = Math.max(frame.top + 4, top);
    setAt(left - origin.left, top - origin.top);
  }
  function setAt(x, y) {
    actions.style.setProperty('--stage-actions-x', `${x}px`);
    actions.style.setProperty('--stage-actions-y', `${y}px`);
  }
  /**
   * A chosen queue's keys, ending at the right (the front at the receiver, as its cells run): under the tray or over it,
   * ending where it ends, else in the room left or right of it, at the canvas's top or bottom and against its outer edge;
   * wherever they cover no card and no line (else the least; a card counts more than a line), and of those the nearest.
   */
  function placeItems(frame, origin, part) {
    const cards = [...viewport.querySelectorAll('.studio-diagram-node')].map(card => card.getBoundingClientRect());
    const linePoints = [...viewport.querySelectorAll('path.studio-diagram-route')].flatMap(path => {
      const length = path.getTotalLength();
      const matrix = path.getScreenCTM();
      if (!matrix || !length) return [];
      return Array.from({ length: Math.ceil(length / 6) + 1 }, (_, index) => path.getPointAtLength(Math.min(length, index * 6)).matrixTransform(matrix));
    });
    const sized = width => {
      actions.style.setProperty('--stage-actions-width', `${Math.max(72, width)}px`);
      return { width: actions.offsetWidth, height: actions.offsetHeight };
    };
    const covered = ({ left, top, width, height }) => cards.reduce((sum, box) => sum
      + Math.max(0, Math.min(box.right, left + width) - Math.max(box.left, left)) * Math.max(0, Math.min(box.bottom, top + height) - Math.max(box.top, top)), 0)
      + 36 * linePoints.filter(point => point.x > left && point.x < left + width && point.y > top && point.y < top + height).length;
    const inFrame = ({ left, top, width, height }) => ({ width, height, left: Math.max(frame.left + 4, Math.min(frame.right - width - 4, left)),
      top: Math.max(frame.top + 4, Math.min(frame.bottom - height - 4, top)) });
    const tries = [];
    // Under or over the tray, ending where it ends: as wide as the tray, then wider (fewer lines) out to the canvas's left.
    for (const share of [1, 1.4, 1.8, 2.4]) {
      const room = Math.min(part.width * share, part.right - frame.left - 8);
      if (share > 1 && room <= part.width) break;
      const atTray = sized(room);
      tries.push({ ...atTray, left: part.right - atTray.width, top: part.bottom + 4, room }, { ...atTray, left: part.right - atTray.width, top: part.top - atTray.height - 4, room });
    }
    // Beside it, narrower and narrower from the canvas's outer edge, so the keys can stand clear of the cards near the tray.
    for (const [from, to, outer] of [[frame.left + 4, part.left - 8, 'left'], [part.right + 8, frame.right - 4, 'right']]) {
      for (const share of [1, .8, .65, .5]) {
        const room = (to - from) * share;
        if (room < 72) continue;
        const beside = sized(room);
        const left = outer === 'left' ? from : to - beside.width;
        tries.push({ ...beside, left, top: frame.bottom - beside.height - 4, room }, { ...beside, left, top: frame.top + 4, room });
      }
    }
    const placed = tries.map(found => ({ ...inFrame(found), room: found.room }));
    // Of the places that cover least, the nearest the tray.
    const distance = ({ left, top, width, height }) => Math.hypot(Math.max(0, part.left - (left + width), left - part.right), Math.max(0, part.top - (top + height), top - part.bottom));
    const best = placed.reduce((one, two) => {
      const [a, b] = [covered(one), covered(two)];
      return b < a - 0.5 || (Math.abs(a - b) <= 0.5 && distance(two) < distance(one)) ? two : one;
    });
    sized(best.room);
    setAt(best.left - origin.left, best.top - origin.top);
  }

  // The collapsed groups the student opened, kept while the list is closed and opened again.
  const openGroups = new Set();
  function renderPalette() {
    const entries = host.entries();
    const groups = host.groups().filter(group => entries.some(entry => entry.group === group.id));
    palette.replaceChildren(...groups.map((group, index) => {
      const section = element(document, 'section', 'studio-stage-palette-group');
      const heading = element(document, 'h3', '', group.collapsed ? undefined : group.heading);
      heading.id = `studio-stage-palette-group-${index}`;
      section.setAttribute('aria-labelledby', heading.id);
      section.append(heading);
      const list = element(document, 'ul');
      list.id = `studio-stage-palette-list-${index}`;
      const body = [list];
      if (group.line) body.unshift(element(document, 'p', 'studio-stage-palette-intro', group.line));
      // A group the page starts collapsed: its heading is a button that shows and hides its line and its entries.
      if (group.collapsed) {
        const toggle = element(document, 'button', 'studio-stage-palette-toggle', group.heading);
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', String(openGroups.has(group.id)));
        toggle.setAttribute('aria-controls', list.id);
        heading.append(toggle);
        const shown = open => {
          toggle.setAttribute('aria-expanded', String(open));
          for (const part of body) part.hidden = !open;
          if (open) openGroups.add(group.id); else openGroups.delete(group.id);
        };
        shown(openGroups.has(group.id));
        toggle.addEventListener('click', () => shown(toggle.getAttribute('aria-expanded') !== 'true'));
      }
      for (const entry of entries.filter(item => item.group === group.id)) {
        const item = element(document, 'li');
        const button = element(document, 'button', 'studio-stage-palette-entry');
        button.type = 'button';
        button.dataset.stageEntry = entry.type;
        const name = element(document, 'span', 'studio-stage-palette-name', entry.label);
        // A data store is not a filter: its entry shows the store's shape and says what it is.
        if (entry.store) {
          name.prepend(element(document, 'span', 'studio-stage-palette-store'));
          name.firstChild.setAttribute('aria-hidden', 'true');
        }
        button.append(name);
        const line = [entry.does, entry.cost].filter(Boolean).join(' · ');
        if (line) button.append(element(document, 'span', 'studio-stage-palette-line', line));
        if (entry.store) button.setAttribute('aria-label', `${entry.label}, a data store${line ? `: ${line}` : ''}`);
        item.append(button);
        list.append(item);
      }
      section.append(...body);
      return section;
    }));
  }

  function openPalette() {
    renderPalette();
    palette.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    palette.querySelector('button')?.focus({ preventScroll: true });
  }
  function closePalette({ focusBack = false } = {}) {
    if (palette.hidden) return;
    palette.hidden = true;
    open.setAttribute('aria-expanded', 'false');
    if (focusBack) open.focus({ preventScroll: true });
  }
  open.addEventListener('click', () => (palette.hidden ? openPalette() : closePalette()));
  palette.addEventListener('keydown', keydown => {
    const entries = [...palette.querySelectorAll('button')];
    const at = entries.indexOf(document.activeElement);
    if (keydown.key === 'Escape') {
      keydown.preventDefault();
      keydown.stopPropagation();
      closePalette({ focusBack: true });
    } else if (keydown.key === 'ArrowDown' || keydown.key === 'ArrowUp') {
      keydown.preventDefault();
      entries[(at + (keydown.key === 'ArrowDown' ? 1 : entries.length - 1)) % entries.length]?.focus();
    }
  });

  // An entry is chosen with a click or Enter, or dragged out over the canvas and let go there.
  let pressed = null;
  let ghost = null;
  palette.addEventListener('pointerdown', down => {
    const button = down.target.closest('[data-stage-entry]');
    if (!button || down.button !== 0) return;
    pressed = { type: button.dataset.stageEntry, x: down.clientX, y: down.clientY, label: button.querySelector('.studio-stage-palette-name').textContent };
  });
  window.addEventListener('pointermove', move => {
    if (!pressed) return;
    if (!ghost && Math.hypot(move.clientX - pressed.x, move.clientY - pressed.y) < DRAG_START_PX) return;
    if (!ghost) {
      ghost = element(document, 'div', 'studio-stage-ghost', pressed.label);
      ghost.setAttribute('aria-hidden', 'true');
      bar.closest('.architecture-studio').append(ghost);
      closePalette();
    }
    ghost.style.setProperty('translate', `${move.clientX + 8}px ${move.clientY + 8}px`);
  });
  window.addEventListener('pointerup', up => {
    if (!pressed) return;
    const { type } = pressed;
    pressed = null;
    if (!ghost) return;
    ghost.remove();
    ghost = null;
    host.drop(type, up.clientX, up.clientY);
  });
  palette.addEventListener('click', click => {
    const button = click.target.closest('[data-stage-entry]');
    if (!button) return;
    closePalette();
    host.choose(button.dataset.stageEntry);
  });

  const buttons = Object.fromEntries(Object.entries(ACTION_WORDS).map(([action, words]) => {
    const button = element(document, 'button', 'studio-stage-action', words);
    button.type = 'button';
    button.dataset.stageAction = action;
    button.addEventListener('click', () => host.act(action));
    actions.append(button);
    return [action, button];
  }));

  // A chosen queue's waiting items, each a full-size key named by its number only (pipeline.pressItems).
  const items = element(document, 'span', 'studio-stage-items');
  actions.append(items);
  let shownItems = '';
  function showItems(list) {
    const key = JSON.stringify(list.map(entry => [entry.item, entry.name]));
    if (key === shownItems) return;
    shownItems = key;
    const focused = items.contains(document.activeElement) ? document.activeElement.dataset.stageKeyItem : null;
    items.replaceChildren(...list.map(entry => {
      const button = element(document, 'button', 'studio-stage-action studio-stage-item-key', String(entry.item));
      button.type = 'button';
      button.dataset.stageKeyItem = String(entry.item);
      button.setAttribute('aria-label', entry.name);
      button.addEventListener('click', () => host.pressItem(entry.item));
      return button;
    }));
    // A key that stays (the queue moved on, its item is still waiting) keeps the focus.
    if (focused !== null) items.querySelector(`[data-stage-key-item="${CSS.escape(focused)}"]`)?.focus();
  }

  // A bar with nothing to show (no palette, no choice, no legend, no prompt) is not drawn: no empty pill over the stage.
  const settle = () => {
    const shown = [...bar.children].some(child => !child.hidden && window.getComputedStyle(child).display !== 'none');
    bar.classList.toggle('is-empty', !shown);
  };
  new window.MutationObserver(() => window.requestAnimationFrame(settle))
    .observe(bar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  window.requestAnimationFrame(settle);

  return {
    /** The chosen box's or pipe's actions, beside `part` (its card, or its pipe's line), or none. */
    show(selection, part) {
      // No keys without their part on the canvas (it folded away, or went): never a strip in empty space.
      actions.hidden = !selection || !(selection.actions.length || selection.items?.length) || !part?.isConnected;
      anchor = part ?? null;
      showItems(selection?.items ?? []);
      actions.classList.toggle('has-items', Boolean(selection?.items?.length));
      if (!selection) return;
      actions.setAttribute('aria-label', `${selection.label} actions`);
      for (const [action, button] of Object.entries(buttons)) {
        button.hidden = !selection.actions.includes(action);
        button.setAttribute('aria-label', selection.names?.[action] ?? `${ACTION_WORDS[action]} ${selection.label}`);
      }
      place();
    },
    /** Put the keys beside their part again (the stage was drawn anew, panned or zoomed). */
    place,
    /** Hide the keys for a while (a step that waits for a pipe or a box), or show them again. */
    pause(waiting) {
      actions.classList.toggle('is-waiting', waiting);
    },
    /** Whether the palette's button is offered (an edit that adds is open now). */
    offerPalette(on) {
      open.hidden = !on;
      if (!on) closePalette();
    },
    openPalette,
    closePalette,
    paletteOpen: () => !palette.hidden,
  };
}

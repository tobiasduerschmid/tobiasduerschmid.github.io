import { phoneQuery } from './editor-panels.mjs';

const gap = 6;

const overlaps = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width
  && a.top < b.top + b.height && b.top < a.top + a.height;

/**
 * Where the toolbar of `size` goes beside the card `box` (all client px): a row just above the card, else just below,
 * inside `frame` and clear of every rectangle in `obstacles`. In its row the toolbar is centred on the card, then kept
 * within the stretch between the panels at either side of the card, and it must still reach over part of the card.
 *
 * Returns `{ left, top }` when a row has room; otherwise `{ width }`, the widest such stretch, for the toolbar to wrap
 * into before it is placed again; or null when no row leaves any stretch beside the card.
 */
export function toolbarPlacement(box, size, frame, obstacles) {
  const centre = box.left + box.width / 2;
  /** The free stretch of the row at `top` that reaches over the card, or null. */
  const stretchAt = top => {
    if (top < frame.top + gap || top + size.height > frame.top + frame.height - gap) return null;
    let low = frame.left + gap;
    let high = frame.left + frame.width - gap;
    const band = { left: frame.left, top, width: frame.width, height: size.height };
    for (const rect of obstacles.filter(item => overlaps(band, item))) {
      if (rect.left + rect.width / 2 >= centre) high = Math.min(high, rect.left - gap);
      else low = Math.max(low, rect.left + rect.width + gap);
    }
    return high > low && low < box.left + box.width && high > box.left ? { top, low, high } : null;
  };
  const stretches = [stretchAt(box.top - gap - size.height), stretchAt(box.top + box.height + gap)].filter(Boolean);
  for (const { top, low, high } of stretches) {
    const left = Math.max(low, Math.min(centre - size.width / 2, high - size.width));
    if (left + size.width <= high && left < box.left + box.width && left + size.width > box.left) return { left, top };
  }
  return stretches.length ? { width: Math.max(...stretches.map(({ low, high }) => high - low)) } : null;
}

/**
 * The selection toolbar (spec section 4): the frequent actions of the selected component occurrence, beside its card
 * on the canvas. It holds *Open behavior* or *Open assembly* when the component has a nested view, *Duplicate*,
 * *Delete*, and the component's Actions menu button (diagram-context-menu.mjs owns that button and its menu).
 *
 * It sits above the card, or below it when the room above is under a panel or outside the canvas, and follows the card
 * as the camera moves: the editor calls `update` on every selection change and camera move. Its place is written to
 * `--studio-selection-x` and `--studio-selection-y` (px from its containing block). It is hidden for edges, for
 * elements other than component occurrences, while the card is out of sight, and when no free stretch beside the
 * card has room for it even wrapped (its actions stay in the card's Actions menu: right-click, Shift+F10).
 *
 * On a phone (phoneQuery) it docks across the canvas's top instead (css/architecture-studio-phone.css) and shows for
 * every selection, because it holds *Properties*, which opens the Properties sheet on demand
 * (editor-properties-drawer.mjs); the component actions show only for a component occurrence.
 *
 * @param {HTMLElement} element The `[data-studio-selection-toolbar]` group.
 * @param {{ openNested(item): void, duplicate(item): void, remove(item): void, canRemove?(item): boolean }} host The
 *   editor's commands; `item` is the selected graph node. *Delete* is left out for an item `canRemove` refuses (on an
 *   exercise page, a component the exercise keeps).
 */
export function mountSelectionToolbar(element, host) {
  const get = name => element.querySelector(`[data-studio-selection-${name}]`);
  const open = get('open');
  const actions = [get('duplicate'), get('delete')];
  const phone = element.ownerDocument.defaultView.matchMedia(phoneQuery);
  let item = null;

  open.addEventListener('click', () => item && host.openNested(item));
  get('duplicate').addEventListener('click', () => item && host.duplicate(item));
  get('delete').addEventListener('click', () => item && host.remove(item));

  /**
   * Place the toolbar beside `box` (client px), inside `frame` and off every rectangle in `obstacles`. Where its row
   * is too narrow, the toolbar wraps into the widest free stretch (--studio-selection-max-width) and is placed again;
   * where nothing has room it hides rather than sit under a panel. Returns whether it was placed.
   */
  function place(box, frame, obstacles) {
    element.style.removeProperty('--studio-selection-max-width');
    // In the page flow (a phone, a short window, a large text size) the toolbar is a row of its own: nothing to place.
    if (element.ownerDocument.defaultView.getComputedStyle(element).position !== 'absolute') return true;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const placement = toolbarPlacement(box, { width: element.offsetWidth, height: element.offsetHeight }, frame, obstacles);
      if (!placement) return false;
      if (placement.width === undefined) {
        const origin = element.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
        element.style.setProperty('--studio-selection-x', `${placement.left - origin.left}px`);
        element.style.setProperty('--studio-selection-y', `${placement.top - origin.top}px`);
        return true;
      }
      element.style.setProperty('--studio-selection-max-width', `${Math.floor(placement.width)}px`);
    }
    return false;
  }

  return {
    /**
     * Show the toolbar for `selection` in `graph`, beside `box` (the selected card's client rectangle, or null), within
     * `frame` (the canvas's client rectangle) and clear of `obstacles` (the floating panels' client rectangles).
     */
    update({ selection, graph, box, frame, obstacles = [] }) {
      const node = selection?.kind === 'node' && graph?.nodes.find(record => record.id === selection.id);
      const instance = node?.kind === 'instance' && graph.notation === 'component' ? node : null;
      const docked = phone.matches;
      item = docked || (box && frame && overlaps(box, frame)) ? instance : null;
      element.hidden = docked ? !selection : !item;
      if (element.hidden) return;
      element.setAttribute('aria-label', `${node ? node.label : 'Selection'} actions`);
      for (const button of actions) button.hidden = !item;
      if (item && host.canRemove && !host.canRemove(item)) get('delete').hidden = true;
      const nested = item?.open && ['behavior', 'topology'].includes(item.open.kind) ? item.open : null;
      open.hidden = !nested;
      if (nested) open.textContent = nested.kind === 'behavior' ? 'Open behavior' : 'Open assembly';
      if (docked) return;
      if (!place(box, frame, obstacles)) {
        item = null;
        element.hidden = true;
      }
    },
  };
}

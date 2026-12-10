/**
 * The floating panels (`[data-studio-float]`) that sit over the Studio's canvas.
 *
 * Measures every shown panel and reports the rectangles of those floating over the canvas, in CSS pixels of the client
 * coordinate space, to `onChange` whenever they move, resize, show or hide, so the canvas can keep its work clear of
 * them (fit, ensure visible, placement and drops). A panel open only for a moment, such as a parts box
 * (`data-studio-float-transient`), is reported with `transient: true`, so the camera need not move for it. Panels laid out in the page flow, as on a phone or a short window,
 * cover nothing and are not reported. A panel anchored to the drawing (`data-studio-float-anchored`, the selection
 * toolbar) moves with the camera and keeps clear of the others itself, so it is not reported either, except on a phone
 * (phoneQuery), where it docks across the canvas's top like any other panel. It is the one
 * writer of the workspace's `--studio-inset-top` (the lowest bottom edge of a top-row panel), `--studio-inset-bottom`
 * (the distance from the highest top edge of a bottom-row panel to the workspace's bottom; a panel that floats out of
 * its row over the workspace, as the guided tour's does, counts not there but in `--studio-cover-bottom`, how far it
 * reaches above the bottom row, see rowInsets), `--studio-inset-end` (the
 * distance from the floating Properties card's start edge to the workspace's end, 0 without it) and
 * `--studio-notation-block-size` (the notation key's height, open or closed), which the layout uses to keep content
 * clear of them (css/architecture-studio-workspace.css, css/architecture-studio-parts.css).
 *
 * The panels float only where the window has room for them (the media query below) and the two rows leave at least
 * `minimumBuildLines` lines of text between them for the build bar; otherwise, as at a large text size, it sets
 * `.studio-panels-in-flow` on the Studio and the panels sit in the flow of the scrolling workspace, so none covers
 * another. The rows' heights are the same in either layout, so the choice does not flip back and forth.
 *
 * A *Skip to canvas* link (`[data-studio-skip-link]`) comes first in the workspace and moves focus to the canvas; on a
 * tour page a *Skip to tour* link follows it and moves focus to the tour's main button.
 *
 * *Hide panels* and Ctrl+\ or Cmd+\ (while focus is in the workspace, outside text fields) hide every panel but one
 * *Show panels* button, which takes focus; it, or the shortcut again, brings them back and returns focus to the control
 * that was focused before.
 */

/** Where the panels may float over the canvas (css/architecture-studio-workspace.css). */
export const floatingQuery = 'screen and (width > 680px) and (height >= 560px)';
/**
 * Where the Studio takes its phone layout (spec section 9, css/architecture-studio-phone.css): one top bar, Undo and
 * Redo in the canvas panel, the parts in a bottom sheet behind *Add*, and Properties opened on demand.
 */
export const phoneQuery = 'screen and (width <= 680px)';
/** The lines of text the build bar needs between the rows to float beside the canvas. */
const minimumBuildLines = 6;

/** A panel that floats over the canvas: one of its ancestors up to the workspace is taken out of the flow. */
function floatsOverCanvas(element, workspace) {
  const window = element.ownerDocument.defaultView;
  for (let node = element; node && node !== workspace; node = node.parentElement) {
    const { position } = window.getComputedStyle(node);
    if (position === 'absolute' || position === 'fixed') return true;
  }
  return false;
}

/**
 * How far the rows of panels reach into the workspace `frame` ({ top, bottom }, client px): `top`, from its top edge to
 * the lowest bottom edge of a top-row panel; `bottom`, from the highest top edge of a bottom-row panel to its bottom
 * edge. A panel that floats out of its row over the workspace (`overlay`, the guided tour's panel) adds nothing to
 * them, so it never shrinks the main UI; `coverBottom` is how far such a panel reaches above the bottom row instead,
 * the part of a sheet it covers. `panels` lists { row: 'top' | 'bottom', overlay, rect: { top, bottom } }.
 */
export function rowInsets(frame, panels) {
  let top = 0;
  let bottom = 0;
  let overlayTop = Infinity;
  for (const { row, overlay, rect } of panels) {
    if (overlay) overlayTop = Math.min(overlayTop, rect.top);
    else if (row === 'top') top = Math.max(top, rect.bottom - frame.top);
    else bottom = Math.max(bottom, frame.bottom - rect.top);
  }
  const coverBottom = Number.isFinite(overlayTop) ? Math.max(0, frame.bottom - bottom - overlayTop) : 0;
  return { top: Math.max(0, top), bottom: Math.max(0, bottom), coverBottom };
}

const toRect = ({ left, top, width, height }, transient) => ({ left, top, width, height, transient });
const sameRects = (first, second) => first.length === second.length && first.every((rect, index) =>
  ['left', 'top', 'width', 'height', 'transient'].every(key => rect[key] === second[index][key]));

/** Whether a keydown is Ctrl+\ or Cmd+\ with no other modifier. */
function isPanelsShortcut(event) {
  return event.key === '\\' && (event.ctrlKey !== event.metaKey) && !event.altKey && !event.shiftKey;
}

function isTextField(target) {
  return target instanceof Element && (target.isContentEditable
    || target.matches('textarea, select, input:not([type="button"], [type="checkbox"], [type="radio"], [type="submit"], [type="reset"], [type="file"])'));
}

export function mountStudioPanels(root, { onChange = () => {} } = {}) {
  const document = root.ownerDocument;
  const window = document.defaultView;
  const workspace = root.querySelector('[data-studio-workspace]');
  const hideButton = root.querySelector('[data-studio-hide-panels]');
  const showButton = root.querySelector('[data-studio-show-panels]');
  const panels = [...root.querySelectorAll('[data-studio-float]')];
  const anchored = panels.filter(panel => panel.hasAttribute('data-studio-float-anchored'));
  const properties = root.querySelector('[data-studio-float="properties"]');
  const propertiesTitle = properties.querySelector('h3');
  const assistantDock = root.querySelector('.studio-assistant-dock');
  const notices = root.querySelector('.studio-float-stack');
  const notation = root.querySelector('[data-studio-float="notation"]');
  const canvasTools = root.querySelector('[data-studio-canvas-controls]');
  const topRow = workspace.querySelector('.studio-float-row-top');
  const floating = window.matchMedia(floatingQuery);
  const phone = window.matchMedia(phoneQuery);
  let reported = [];
  // Whether the rows, as last measured with the panels shown, leave too little room for the build bar.
  let tooCramped = false;
  let scheduled = 0;
  // The control focused before the panels were hidden, which gets focus back when they return.
  let returnFocus;

  function assistantRoom(frame, gap) {
    const view = window.visualViewport;
    const top = Math.max(frame.top, view?.offsetTop ?? 0);
    const left = Math.max(frame.left, view?.offsetLeft ?? 0);
    const bottom = Math.min(frame.bottom, view ? view.offsetTop + view.height : window.innerHeight);
    const right = Math.min(frame.right, view ? view.offsetLeft + view.width : window.innerWidth);
    const bar = canvasTools.getBoundingClientRect();
    const header = topRow.getBoundingClientRect();
    const visible = bar.width > 0 && bar.top < bottom && bar.bottom > top;
    // On a sheet the canvas toolbar disappears. The status and error actions can then reach the right edge.
    const stack = notices.getBoundingClientRect();
    const aboveNotices = !visible && stack.width > 0 && stack.right > right - gap - assistantDock.offsetWidth &&
      stack.top < bottom && stack.bottom > top;
    const usableBottom = aboveNotices ? Math.min(bottom, stack.top) : bottom;
    const headerBottom = header.top <= top + gap && header.bottom > top ? header.bottom : top;
    // In the scrolling layout an offscreen toolbar gives way to the workspace edge.
    return {
      left: left + gap, top: headerBottom + gap,
      right: visible ? Math.min(right - gap, bar.right) : right - gap,
      bottom: (visible ? Math.min(usableBottom, bar.top) : usableBottom) - gap,
    };
  }

  function positionAssistant(frame, card, gap, fontSize) {
    // A tour page has no assistant.
    if (!assistantDock) return;
    const room = assistantRoom(frame, gap);
    const propertiesInRoom = card.width > 0 && card.height > 0 && card.left < room.right &&
      card.right > room.left && card.top < room.bottom && card.bottom > room.top;
    if (propertiesInRoom) room.right = card.left - gap;
    const covered = propertiesInRoom && room.right - room.left < 16 * fontSize;
    const hadFocus = covered && assistantDock.contains(document.activeElement);
    assistantDock.hidden = covered;
    if (hadFocus) propertiesTitle.focus({ preventScroll: true });
    if (covered) return;
    workspace.style.setProperty('--studio-chat-end', Math.max(0, frame.right - room.right) + 'px');
    workspace.style.setProperty('--studio-chat-bottom', Math.max(0, frame.bottom - room.bottom) + 'px');
    workspace.style.setProperty('--studio-chat-room-width', Math.max(1, room.right - room.left) + 'px');
    workspace.style.setProperty('--studio-chat-room-height', Math.max(1, room.bottom - room.top) + 'px');
  }

  /**
   * Write the two row insets first: the scope panel, the build bar, the notation key and the Properties card are placed
   * by them, and move (without resizing) when they change, so every other panel is read only after they are set. The
   * Properties card's and the notation key's sizes follow, which the build area keeps clear of.
   */
  function setInsets(frame) {
    const inRows = panels.flatMap(panel => {
      const rect = panel.getBoundingClientRect();
      const row = panel.closest('.studio-float-row-top') ? 'top' : panel.closest('.studio-float-row-bottom') ? 'bottom' : null;
      if (!row || rect.width * rect.height <= 1) return [];
      // A row's panel positioned on its own floats out of the row, over the workspace (the tour panel).
      return [{ row, overlay: window.getComputedStyle(panel).position === 'absolute', rect }];
    });
    const { top, bottom, coverBottom } = rowInsets(frame, inRows);
    workspace.style.setProperty('--studio-inset-top', `${top}px`);
    workspace.style.setProperty('--studio-inset-bottom', `${bottom}px`);
    workspace.style.setProperty('--studio-cover-bottom', `${coverBottom}px`);
    // The room between the rows, which a panel floating over the workspace keeps within.
    workspace.style.setProperty('--studio-float-room', `${Math.max(0, frame.bottom - frame.top - top - bottom)}px`);
    const card = properties?.getBoundingClientRect();
    const end = card && card.width * card.height > 1 && floatsOverCanvas(properties, workspace) ? frame.right - card.left : 0;
    workspace.style.setProperty('--studio-inset-end', `${Math.max(0, end)}px`);
    const key = notation?.getBoundingClientRect();
    workspace.style.setProperty('--studio-notation-block-size', `${key?.height ?? 0}px`);
    // The bottom row starts after the key's closed summary, which sits in the bottom-left corner.
    const summary = notation?.querySelector('summary')?.getBoundingClientRect();
    const keyShown = key && key.width * key.height > 1 && floatsOverCanvas(notation, workspace);
    const keyStyle = keyShown && window.getComputedStyle(notation);
    const closedWidth = keyShown && (notation.open ? summary.width + parseFloat(keyStyle.paddingLeft) +
      parseFloat(keyStyle.paddingRight) + parseFloat(keyStyle.borderLeftWidth) + parseFloat(keyStyle.borderRightWidth) : key.width);
    workspace.style.setProperty('--studio-notation-inline-size', `${keyShown ? closedWidth : 0}px`);
    // Where the key starts: one gap right of the design path, which keeps that room free.
    const path = workspace.querySelector('[data-studio-float="path"]')?.getBoundingClientRect();
    const workspaceStyle = window.getComputedStyle(workspace);
    const gap = parseFloat(workspaceStyle.getPropertyValue('--studio-float-gap')) || 6;
    positionAssistant(frame, card, gap, parseFloat(workspaceStyle.fontSize));
    if (path && path.width) workspace.style.setProperty('--studio-notation-x', `${path.right - frame.left + gap}px`);
    else workspace.style.removeProperty('--studio-notation-x');
  }

  /** Whether the rows leave less than `minimumBuildLines` lines of text between them in `frame`. */
  function cramped(frame) {
    const rowHeight = selector => workspace.querySelector(selector)?.getBoundingClientRect().height ?? 0;
    const room = frame.height - rowHeight('.studio-float-row-top') - rowHeight('.studio-float-row-bottom');
    const style = window.getComputedStyle(workspace);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    return room < minimumBuildLines * line;
  }

  function measure() {
    scheduled = 0;
    const frame = workspace.getBoundingClientRect();
    // With the panels hidden the rows are empty; the layout stays as it was until they return.
    if (!hidden()) tooCramped = cramped(frame);
    root.classList.toggle('studio-panels-in-flow', !floating.matches || tooCramped);
    setInsets(workspace.getBoundingClientRect());
    const rects = [];
    for (const panel of phone.matches ? panels : panels.filter(panel => !anchored.includes(panel))) {
      if (!workspace.contains(panel)) continue;
      const rect = panel.getBoundingClientRect();
      // A visually hidden live region (1 × 1 px) covers nothing.
      if (rect.width * rect.height > 1 && floatsOverCanvas(panel, workspace)) {
        rects.push(toRect(rect, panel.hasAttribute('data-studio-float-transient')));
      }
    }
    if (sameRects(rects, reported)) return;
    reported = rects;
    onChange(rects);
  }

  // Many observers can fire for one change; the panels are measured once, before the next paint.
  const schedule = () => {
    if (!scheduled) scheduled = window.requestAnimationFrame(measure);
  };

  // Panels resize as they wrap, show, hide or grow; their rows and columns move them without resizing them.
  const resizes = new window.ResizeObserver(schedule);
  const toggles = new window.MutationObserver(schedule);
  for (const panel of panels) {
    resizes.observe(panel, { box: 'border-box' });
    toggles.observe(panel, { attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  for (const container of new Set(panels.map(panel => panel.parentElement))) resizes.observe(container, { box: 'border-box' });
  resizes.observe(workspace, { box: 'border-box' });
  toggles.observe(root, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, { passive: true });
  workspace.addEventListener('scroll', schedule, { passive: true });
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  floating.addEventListener('change', schedule);
  phone.addEventListener('change', schedule);

  const hidden = () => root.classList.contains('studio-panels-hidden');

  function hide() {
    if (hidden()) return;
    returnFocus = document.activeElement !== document.body ? document.activeElement : null;
    root.classList.add('studio-panels-hidden');
    showButton.hidden = false;
    showButton.focus();
  }

  function show() {
    if (!hidden()) return;
    const hadFocus = document.activeElement === showButton;
    root.classList.remove('studio-panels-hidden');
    showButton.hidden = true;
    if (!hadFocus) return;
    // Hide panels may wait under More canvas actions (on a phone), closed again now: then focus goes to More.
    const laidOut = element => element?.isConnected && element.getClientRects().length > 0;
    const target = [returnFocus, hideButton, hideButton.closest('details')?.querySelector('summary')].find(laidOut);
    (target ?? hideButton).focus();
  }

  hideButton.addEventListener('click', hide);
  showButton.addEventListener('click', show);
  // Skip to canvas, first in the workspace, leads past the panels into the diagram without changing the page's address
  // or scrolling the page; on a tour page Skip to tour, after it, leads to the tour's main button. Caught on the way
  // down (capture), so the site's handler for in-page links, bound on the link itself, never sees the click (Enter on
  // the link is a click too).
  const skipLinks = [...workspace.querySelectorAll('[data-studio-skip-link]')];
  workspace.addEventListener('click', event => {
    if (!skipLinks.includes(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const destination = document.getElementById(event.target.hash.slice(1));
    if (destination?.getClientRects().length) destination.focus();
  }, { capture: true });
  workspace.addEventListener('keydown', event => {
    if (!isPanelsShortcut(event) || event.defaultPrevented || isTextField(event.target) ||
        event.target.closest('[data-assistant-chat], dialog[open]')) return;
    event.preventDefault();
    if (hidden()) show();
    else hide();
  });

  measure();
  return { obstacles: () => reported, hide, show, hidden };
}

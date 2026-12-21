import { mountStudioTitleEdit } from './editor-title-edit.mjs';
import { phoneQuery } from './editor-panels.mjs';
import { createStudioPhoneLayout } from './editor-phone-layout.mjs';
import { closesFirst, studioEscape } from './escape-order.mjs';
import { contextMenuKey, mountStudioContextMenu } from './editor-context-menu.mjs';

/**
 * Fit the top row of panels (Menu panel, views, run panel) to the room it has, by measurement rather than a window
 * width, so no two panels overlap and nothing clips, whatever the window, the text size or the panels' contents.
 *
 * In order of priority, with a shorter design name when this lets all views stay on screen:
 * 1. the view buttons, after Back to the previous view. Before they fold, the run readiness shows its short label
 *    (*Ready*, *Check run*; studio-readiness-compact), then the design name gives up room down to 6em, and then Undo
 *    and Redo leave for their copies in the canvas panel (studio-history-in-canvas). Without room even then they fold
 *    into one *View: <current view>* button that opens them as a list, and Back stays beside it, with the readiness's
 *    full label, the name's usual room and Undo and Redo beside the name;
 * 2. the current view's own controls (`[data-studio-scope-controls]`: the alternate view, settings, the style chip,
 *    Open Architecture) beside the design name, as many as fit; the rest, last first, wait in the Menu under *This
 *    view*, and the Menu button counts them (a badge, and "Menu, 1 view control inside" as its name). Inside an
 *    assembly or a behavior they stay in the scope panel below, beside the breadcrumb;
 * 3. the long labels *Run simulation* and *Dark mode* (studio-run-labels), only while nothing waits in the Menu;
 *    otherwise *Run* and the moon/sun icon;
 * 4. the design name, cut short past its room: below 8em of room it may take two lines (studio-title-two-lines),
 *    broken only between words (a word wider than the room keeps it on one line, cut with an ellipsis);
 *    below 6em Undo and Redo leave for their copies in the canvas panel (studio-history-in-canvas on the Studio); and
 *    if it still has less, it keeps 6em (studio-title-kept) and the row wraps below it.
 *
 * On a phone (phoneQuery) the top row is one bar: the views are always folded, the view's own controls wait in the
 * Menu (beside the breadcrumb inside an assembly or a behavior), and Undo and Redo sit in the canvas panel. Every
 * layout pass first lets editor-phone-layout.mjs put its controls in their phone or wide places. Undo, Redo and Find
 * have copies shown in one layout or the other; when a pass hides the focused copy, focus moves to its shown twin. Each
 * decision measures the candidate layout in place and settles within the same callback, so the observers that call it
 * see only the final layout.
 *
 * Folded, the View button opens the views below it; choosing one, Escape or a press outside closes them, and focus
 * returns to the button when it was left inside. The views stay the same buttons, so their names, `aria-pressed` and
 * the editor's handlers do not change.
 */
const nameRoomEm = 12;
/** Below this room (em) the design name may wrap to two lines. */
const nameWrapEm = 8;
/** The least room (em) the design name keeps. */
const nameKeptEm = 6;
/** The room (em) the design name is first measured with beside the unfolded view bar: a readable short title. */
const nameBesideViewsEm = 7;

export function mountStudioTopRow(root, popOutView) {
  mountStudioTitleEdit(root);
  const document = root.ownerDocument;
  const window = document.defaultView;
  const row = root.querySelector('.studio-float-row-top');
  const viewsPanel = row.querySelector('[data-studio-float="views"]');
  const toggle = viewsPanel.querySelector('[data-studio-view-fold]');
  const current = toggle.querySelector('[data-studio-view-fold-name]');
  const group = viewsPanel.querySelector('.studio-view-switch');
  const viewMenu = mountStudioContextMenu(viewsPanel.querySelector('[data-studio-view-menu]'));
  const viewBack = viewsPanel.querySelector('[data-studio-view-back]');
  const menuPanel = row.querySelector('[data-studio-float="menu"]');
  const title = menuPanel.querySelector('[data-studio-title]');
  const versions = menuPanel.querySelector('[data-studio-version]');
  const menuScope = menuPanel.querySelector('[data-studio-menu-scope]');
  const runPanel = row.querySelector('[data-studio-float="run"]');
  const scopePanel = root.querySelector('[data-studio-float="scope"]');
  const crumbs = scopePanel.querySelector('[data-studio-scope-crumbs]');
  const controls = scopePanel.querySelector('[data-studio-scope-controls]');
  const menuControls = menuScope.querySelector('[data-studio-menu-scope-controls]');
  const count = menuPanel.querySelector('[data-studio-menu-count]');
  const menuToggle = menuPanel.querySelector('[data-studio-menu-toggle]');
  const menuPopover = menuPanel.querySelector('[data-studio-menu]');
  const countLabel = menuPanel.querySelector('[data-studio-menu-count-label]');
  const phone = window.matchMedia(phoneQuery);
  const phoneLayout = createStudioPhoneLayout(root);
  // Controls with a copy in each layout (editor.mjs, editor-find.mjs): the hook each copy carries.
  const twinHooks = ['data-studio-undo', 'data-studio-redo', 'data-studio-find'];
  // The controls move one at a time, in their order; a control's visually hidden help text moves with it.
  const units = [];
  for (const child of controls.children) {
    if (child.classList.contains('sr-only') && units.length) units.at(-1).push(child);
    else units.push([child]);
  }

  const px = value => Number.parseFloat(value) || 0;
  const folded = () => viewsPanel.classList.contains('studio-views-folded');
  const nested = () => !crumbs.classList.contains('studio-view-title-compact');

  /** A box's width without what its flex container stretched it to: its in-flow children, gaps, padding and border. */
  function intrinsicWidth(box, skip = []) {
    const style = window.getComputedStyle(box);
    const children = [...box.children].filter(child => {
      if (skip.includes(child)) return false;
      const { display, position } = window.getComputedStyle(child);
      return display !== 'none' && position !== 'absolute' && position !== 'fixed';
    });
    const content = children.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0);
    return content + px(style.columnGap) * Math.max(0, children.length - 1)
      + px(style.paddingInlineStart) + px(style.paddingInlineEnd) + px(style.borderInlineStartWidth) + px(style.borderInlineEndWidth);
  }

  function setFolded(fold) {
    viewsPanel.classList.toggle('studio-views-folded', fold);
    toggle.hidden = !fold;
  }

  const shown = unit => unit.some(node => node.matches('button:not([hidden])') || node.querySelector('button:not([hidden])'));

  /** Put the first `besideName` controls in the group beside the name (or in the scope panel), the rest in the Menu. */
  function placeControls(besideName) {
    units.forEach((unit, index) => {
      const target = index < besideName ? controls : menuControls;
      if (unit[0].parentElement === target) return;
      const next = units.slice(index + 1).find(later => later[0].parentElement === target);
      for (const node of unit) target.insertBefore(node, next?.[0] ?? null);
    });
  }

  /** Show `waiting` view controls as waiting in the Menu, on the Menu button and in its name. */
  function showCount(waiting) {
    menuScope.hidden = waiting === 0;
    count.hidden = waiting === 0;
    count.textContent = waiting ? String(waiting) : '';
    countLabel.textContent = waiting ? `, ${waiting} view control${waiting === 1 ? '' : 's'} inside` : '';
  }

  const shownButtons = nodes => nodes.reduce((sum, node) => sum + (node.matches('button:not([hidden])') ? 1 : 0)
    + node.querySelectorAll('button:not([hidden])').length, 0);

  /** Show how many of the view's controls wait in the Menu. */
  function countInMenu() {
    showCount(shownButtons([...menuControls.children]));
  }

  /** The shown copy of a control with copies (Undo, Redo, Find) other than `element`, if any. */
  function shownTwin(element) {
    const hook = twinHooks.find(name => element.hasAttribute(name));
    return hook && [...root.querySelectorAll(`[${hook}]`)].find(copy => copy !== element && copy.getClientRects().length > 0);
  }

  // The boxes whose resizing calls for a new layout pass, and the sizes the last pass left them at.
  const resized = [row, title, runPanel, group, viewBack];
  const settled = new Map();
  const sizeOf = element => {
    const { width, height } = element.getBoundingClientRect();
    return `${width}×${height}`;
  };

  function update() {
    // Moving an element takes focus from it; a control that had focus keeps it wherever it lands.
    const focused = document.activeElement;
    phoneLayout.arrange(phone.matches);
    layOut();
    countInMenu();
    const lost = focused?.isConnected && (focused !== document.activeElement || !focused.getClientRects().length);
    if (lost) {
      // A control that went into the closed Menu hands focus to the Menu button, which leads back to it; a hidden copy
      // hands it to its shown twin.
      if (focused.getClientRects().length) focused.focus({ preventScroll: true });
      else if (shownTwin(focused)) shownTwin(focused).focus({ preventScroll: true });
      else if (menuPopover.hidden && menuPopover.contains(focused)) menuToggle.focus({ preventScroll: true });
    }
    // The moves above are this module's own; only later changes to the controls call for a new layout.
    changes.takeRecords();
    for (const element of resized) settled.set(element, sizeOf(element));
  }

  /** The Menu panel's width with the whole design name on one line: the most it grows (css/architecture-studio-workspace.css). */
  function measureMenuPanelMax() {
    const text = document.createRange();
    text.selectNodeContents(title);
    const style = window.getComputedStyle(title);
    const name = Math.ceil(text.getBoundingClientRect().width) + px(style.paddingInlineStart) + px(style.paddingInlineEnd);
    menuPanel.style.setProperty('--studio-menu-panel-max', `${intrinsicWidth(menuPanel, [title]) + px(window.getComputedStyle(menuPanel).columnGap) + name}px`);
  }

  function layOut() {
    placeControls(units.length);
    title.classList.remove('studio-title-two-lines', 'studio-title-kept');
    root.classList.toggle('studio-history-in-canvas', phone.matches);
    if (phone.matches) {
      menuPanel.style.removeProperty('--studio-menu-panel-max');
      setFolded(true);
      if (controls.parentElement !== scopePanel) crumbs.after(controls);
      if (!nested()) placeControls(0);
      runPanel.classList.remove('studio-run-labels');
      return;
    }
    fitRow();
    measureMenuPanelMax();
    fitName();
  }

  function fitRow() {
    // Measure the full candidate first: views unfolded, short labels, the controls beside the name at the top level.
    setFolded(false);
    runPanel.classList.remove('studio-run-labels', 'studio-readiness-compact');
    if (nested()) {
      if (controls.parentElement !== scopePanel) crumbs.after(controls);
    } else if (controls.parentElement !== menuPanel) {
      title.after(controls);
    }
    const rowStyle = window.getComputedStyle(row);
    const available = row.clientWidth - px(rowStyle.paddingInlineStart) - px(rowStyle.paddingInlineEnd);
    const gaps = 2 * px(rowStyle.columnGap);
    const em = px(window.getComputedStyle(menuPanel).fontSize);
    // Keep a readable short title beside the full view bar. Once folded, give the name its usual room.
    let nameRoom = nameBesideViewsEm * em;
    // The Menu button grows with its count, so every width is measured with the count the candidate would show, never
    // with the one the previous pass left: a count left over would decide the fold and then change, and so on forever.
    const menuWidth = () => intrinsicWidth(menuPanel, [title]) + nameRoom;
    // The controls from `index` on, as the Menu would count them once there.
    const waitingFrom = index => shownButtons(units.slice(index).flat());
    // The narrowest Menu panel beside unfolded views: at the top level, every control waiting in the Menu, counted.
    showCount(nested() ? 0 : waitingFrom(0));
    let menuWithout = intrinsicWidth(menuPanel, [title, controls]) + nameRoom;
    showCount(0);
    const viewsStyle = window.getComputedStyle(viewsPanel);
    // Back to the previous view leads the panel whether the views are folded or not.
    const viewsWide = viewBack.getBoundingClientRect().width + px(viewsStyle.columnGap) + group.scrollWidth
      + px(viewsStyle.paddingInlineStart) + px(viewsStyle.paddingInlineEnd)
      + px(viewsStyle.borderInlineStartWidth) + px(viewsStyle.borderInlineEndWidth);
    let run = intrinsicWidth(runPanel);
    const fits = () => menuWithout + viewsWide + run + gaps <= available;

    // 1. The views, unless even the Menu panel's own controls leave them no room: before they fold, the readiness's
    // short label, then the least room for the name, then Undo and Redo move to the canvas panel. Folded, all three
    // come back.
    if (!fits()) {
      runPanel.classList.add('studio-readiness-compact');
      run = intrinsicWidth(runPanel);
    }
    if (!fits()) {
      menuWithout += (nameKeptEm - nameBesideViewsEm) * em;
      nameRoom = nameKeptEm * em;
    }
    if (!fits()) {
      root.classList.add('studio-history-in-canvas');
      showCount(nested() ? 0 : waitingFrom(0));
      menuWithout = intrinsicWidth(menuPanel, [title, controls]) + nameRoom;
      showCount(0);
    }
    const fold = !fits();
    setFolded(fold);
    if (fold) {
      nameRoom = nameRoomEm * em;
      root.classList.remove('studio-history-in-canvas');
      runPanel.classList.remove('studio-readiness-compact');
      run = intrinsicWidth(runPanel);
    }
    if (!fold) setOpen(false);
    const views = fold ? intrinsicWidth(viewsPanel) : viewsWide;

    // 2. As many of the view's own controls beside the design name as fit; the last ones first go to the Menu.
    if (!nested()) {
      for (let besideName = units.length; besideName > 0; besideName -= 1) {
        if (menuWidth() + views + run + gaps <= available) break;
        placeControls(besideName - 1);
        showCount(waitingFrom(besideName - 1));
      }
    }

    // 3. The long labels, when the views are unfolded, nothing waits in the Menu, and they fit as well.
    if (fold || units.some(unit => unit[0].parentElement === menuControls && shown(unit))) return;
    runPanel.classList.add('studio-run-labels');
    if (menuWidth() + views + intrinsicWidth(runPanel) + gaps > available) runPanel.classList.remove('studio-run-labels');
  }

  /** Step 4: give the design name room to be read, as measured where it now is. */
  function fitName() {
    const em = px(window.getComputedStyle(title).fontSize);
    const room = () => title.getBoundingClientRect().width / em;
    if (room() >= nameWrapEm) return;
    title.classList.add('studio-title-two-lines');
    if (room() < nameKeptEm) {
      root.classList.add('studio-history-in-canvas');
      if (room() < nameKeptEm) title.classList.add('studio-title-kept');
    }
    // Two lines break only between words; a word wider than the room leaves the name on one line, cut with an ellipsis.
    if (title.scrollWidth > title.clientWidth + 1) title.classList.remove('studio-title-two-lines');
  }

  function setOpen(open, { focus = false } = {}) {
    const hadFocus = group.contains(document.activeElement);
    toggle.setAttribute('aria-expanded', String(open));
    if (!open && (focus || hadFocus) && folded()) toggle.focus();
  }

  function showCurrent() {
    const pressed = group.querySelector('[aria-pressed="true"]') ?? root.querySelector('[data-studio-view][aria-pressed="true"]');
    current.textContent = pressed?.textContent.trim() ?? '';
  }

  function openViewMenu(event) {
    const button = event.target.closest('[data-studio-view], [data-studio-view-fold]');
    if (!button || event.defaultPrevented) return;
    event.preventDefault();
    const label = (button === toggle ? current : button).textContent.trim();
    const point = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
    viewMenu.open(`Actions for ${label}`, [{
      label: 'Pop out view',
      run() {
        if (folded()) setOpen(false, { focus: true });
        popOutView(button);
      },
    }], { point, returnTo: () => button.getClientRects().length ? button : toggle });
  }

  viewsPanel.addEventListener('contextmenu', openViewMenu);
  viewsPanel.addEventListener('keydown', event => { if (contextMenuKey(event)) openViewMenu(event); });
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  group.addEventListener('click', event => {
    // Focus stays where the view put it (a selected element, a heading); left on the chosen button, it returns to View.
    if (folded() && event.target.closest('button')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (toggle.getAttribute('aria-expanded') !== 'true' || !studioEscape(root, event) || !closesFirst(root, viewsPanel)) return;
    event.preventDefault();
    setOpen(false, { focus: true });
  });
  document.addEventListener('pointerdown', event => {
    if (toggle.getAttribute('aria-expanded') === 'true' && !viewsPanel.contains(event.target)) setOpen(false);
  });

  // The row and its panels resize with the window and their contents; the controls change with the view, the crumbs
  // with the scope, the Version control when a project gains a second version.
  // A label changing width can wrap its parent row. Resizing that ancestor
  // during delivery would leave its resize notification undelivered.
  let resizeFrame;
  const resizes = new window.ResizeObserver(() => {
    if (resizeFrame !== undefined) return;
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = undefined;
      // A content change may already have fitted the row in this frame.
      if (resized.some(target => settled.get(target) !== sizeOf(target))) update();
    });
  });
  for (const element of resized) resizes.observe(element, { box: 'border-box' });
  const changes = new window.MutationObserver(update);
  for (const container of [controls, menuControls]) {
    changes.observe(container, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  }
  changes.observe(crumbs, { attributes: true, attributeFilter: ['class'] });
  // A renamed design needs its new name measured (measureMenuPanelMax).
  changes.observe(title, { subtree: true, childList: true, characterData: true });
  changes.observe(versions, { attributes: true, attributeFilter: ['hidden'] });
  phone.addEventListener('change', update);
  new window.MutationObserver(showCurrent).observe(root, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  showCurrent();
  update();
}

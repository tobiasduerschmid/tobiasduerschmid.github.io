/** The Studio's keyboard equivalent of a right-click on a focused control. */
export function contextMenuKey(event) {
  return !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey &&
    (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey));
}

function below(control) {
  const bounds = control.getBoundingClientRect();
  return { x: bounds.left, y: bounds.bottom + 4 };
}

/** A context menu shared by view buttons and diagram items. A submenu keeps the original anchor and focus target. */
export function mountStudioContextMenu(menu, toggle) {
  const document = menu.ownerDocument;
  const window = document.defaultView;
  let opener;
  let anchor;
  let options = [];

  function close(restoreFocus = true) {
    if (menu.hidden) return;
    menu.hidePopover?.();
    menu.hidden = true;
    toggle?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) opener()?.focus({ preventScroll: true });
    options = [];
    opener = null;
  }

  function focusOption(index) {
    const option = options[index];
    for (const item of options) item.tabIndex = item === option ? 0 : -1;
    option.focus({ preventScroll: true });
    option.scrollIntoView({ block: 'nearest' });
  }

  function menuButton(entry) {
    const option = document.createElement('button');
    option.type = 'button';
    option.tabIndex = -1;
    option.setAttribute('role', 'menuitem');
    option.textContent = entry.label;
    if (entry.name) option.setAttribute('aria-label', entry.name);
    if (entry.issue) {
      option.setAttribute('aria-disabled', 'true');
      const reason = document.createElement('span');
      reason.className = 'studio-component-menu-note';
      reason.textContent = ' ' + entry.issue;
      option.append(reason);
    }
    option.addEventListener('click', () => {
      if (entry.issue) return;
      if (!entry.more) close();
      entry.run();
    });
    return option;
  }

  function show(label, entries) {
    const opening = menu.hidden;
    options = entries.map(menuButton);
    menu.setAttribute('aria-label', label);
    menu.replaceChildren(...options);
    menu.hidden = false;
    if (opening) menu.showPopover?.();
    const bounds = menu.getBoundingClientRect();
    const margin = 8;
    const clamp = (coordinate, room) => Math.max(margin, Math.min(coordinate, room - margin));
    menu.style.setProperty('--studio-menu-x', clamp(anchor.x, window.innerWidth - bounds.width) + 'px');
    menu.style.setProperty('--studio-menu-y', clamp(anchor.y, window.innerHeight - bounds.height) + 'px');
    focusOption(Math.max(0, entries.findIndex(item => !item.issue)));
  }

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
    if (!menu.contains(event.target) && !toggle?.contains(event.target)) close(false);
  });

  return {
    open(label, entries, { returnTo, point }) {
      opener = returnTo;
      const control = returnTo();
      anchor = point ?? below(control);
      toggle?.setAttribute('aria-expanded', String(control === toggle));
      show(label, entries);
    },
    submenu: show,
    close,
  };
}

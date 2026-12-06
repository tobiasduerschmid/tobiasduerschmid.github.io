import { mountStudioPageChrome } from './editor-page-chrome.mjs';

const windowParameter = 'studio-window';
const connectName = 'connectArchitectureStudioWindow';

/**
 * The original Studio owns the project and the running worker. Linked views call
 * its controller synchronously so the existing form handlers can accept or reject
 * an edit in the same event. Only a window opened by this Studio can attach.
 */
export function mountStudioWindows(root, host) {
  const win = root.ownerDocument.defaultView;
  const opened = new Map();
  let queued = false;
  let activeView;

  function disconnect(entry) {
    if (activeView === entry) activeView = undefined;
    entry.receive = entry.hasDraft = entry.selectedView = undefined;
    entry.reattach?.();
    entry.reattach = undefined;
  }

  function liveWindows() {
    for (const [popup, entry] of opened) {
      if (popup.closed) {
        disconnect(entry);
        opened.delete(popup);
      }
    }
    return opened.values();
  }

  function open(descriptor, report = host.report) {
    const key = JSON.stringify(descriptor);
    for (const entry of liveWindows()) {
      if (entry.key === key) { entry.popup.focus(); return; }
    }
    const url = new URL(win.location.href);
    url.hash = '';
    url.search = '';
    url.searchParams.set(windowParameter, descriptor.kind);
    const size = descriptor.kind === 'chat' ? 'width=600,height=750' : 'width=1200,height=850';
    const popup = win.open(url, '_blank', 'popup,resizable=yes,' + size);
    if (!popup) { report('Allow pop-ups for this site to open a linked Studio window.'); return; }
    opened.set(popup, { popup, key, descriptor });
  }

  function hasDrafts(except) {
    return [...liveWindows()].some(entry => entry !== except && entry.hasDraft?.());
  }

  win[connectName] = popup => {
    const entry = opened.get(popup);
    if (!entry) return undefined;
    disconnect(entry);
    return {
      descriptor: entry.descriptor,
      open,
      snapshot: host.snapshot,
      visitActivity: host.visitActivity,
      selectView(read) { activeView = entry; entry.selectedView = read; },
      attachChat(slot) { entry.reattach = host.attachChat(slot); },
      subscribe(receive, hasDraft) { Object.assign(entry, { receive, hasDraft }); },
      hasOtherDrafts: () => host.hasDraft() || hasDrafts(entry),
      change: (action, payload) => host.change(action, payload, entry),
      disconnect: () => disconnect(entry),
    };
  };

  win.addEventListener('pagehide', () => {
    for (const entry of liveWindows()) {
      disconnect(entry);
      entry.popup.close();
    }
    opened.clear();
  });

  return {
    open, hasDrafts,
    selectMainView() { activeView = undefined; },
    linkedView: () => activeView && !activeView.popup.closed ? activeView.selectedView() : undefined,
    publish() {
      if (!opened.size || queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        const state = host.snapshot();
        for (const entry of liveWindows()) entry.receive?.(state);
      });
    },
    focusChat() {
      const entry = [...liveWindows()].find(item => item.descriptor.kind === 'chat');
      if (!entry) return false;
      entry.popup.focus();
      return true;
    },
    closeChat() {
      for (const entry of liveWindows()) {
        if (entry.descriptor.kind !== 'chat') continue;
        disconnect(entry);
        entry.popup.close();
      }
    },
  };
}

/** A popup uses the normal Studio page, so it gets the same theme, assets and accessibility metadata. */
export function mountLinkedStudioWindow(root) {
  const win = root.ownerDocument.defaultView;
  const kind = new URLSearchParams(win.location.search).get(windowParameter);
  if (!kind) return null;
  const bar = root.querySelector('[data-studio-window-bar]');
  const status = bar.querySelector('[data-studio-window-status]');
  const close = bar.querySelector('[data-studio-window-close]');
  const workspace = root.querySelector('[data-studio-workspace]');
  root.classList.add('studio-linked-window');
  bar.hidden = false;
  close.addEventListener('click', () => win.close());
  let link;
  try { link = win.opener?.[connectName]?.(win); }
  catch { /* A window opened by another origin cannot be a linked Studio. */ }
  if (!link) {
    workspace.hidden = true;
    close.hidden = true;
    bar.querySelector('[data-studio-window-reopen]').hidden = false;
    status.textContent = 'Open this window from Architecture Studio to link it to a project.';
    return {};
  }
  win.addEventListener('pagehide', link.disconnect, { once: true });
  if (link.descriptor.kind === 'chat') {
    mountStudioPageChrome(root);
    workspace.remove();
    const slot = root.querySelector('[data-studio-window-chat]');
    slot.hidden = false;
    status.textContent = 'Linked to Architecture Studio';
    close.textContent = 'Return chat to Studio';
    root.ownerDocument.title = 'Architecture assistant · Architecture Studio';
    link.attachChat(slot);
    reflectStudioWindowTheme(root, link.snapshot().darkMode);
    link.subscribe(state => reflectStudioWindowTheme(root, state.darkMode));
    return {};
  }
  status.textContent = 'Linked to Architecture Studio';
  root.ownerDocument.title = link.descriptor.label + ' · Architecture Studio';
  return { link };
}


export function reflectStudioWindowTheme(root, darkMode) {
  const page = root.ownerDocument.documentElement;
  if (page.classList.contains('print-light-mode')) return;
  page.classList.toggle('dark-mode', darkMode);
  const toggle = root.ownerDocument.getElementById('darkModeToggle');
  if (toggle) toggle.checked = darkMode;
}

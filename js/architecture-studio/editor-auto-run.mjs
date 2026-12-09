/**
 * The run panel's *Auto-run simulation* switch. While it is on, an edit that makes the results stale re-runs the
 * simulation in the background, a moment after the edits pause, so the results update where they are shown (Results,
 * the Results overlay) without pressing Run or leaving the diagram.
 *
 * Auto-run is on by default. The switch shows once the open design has run (`offered`), and always while it is on, so
 * it can be turned off. Its state is a preference in this browser: `architecture-studio-auto-run` holds "0" after the
 * student turned it off and is absent while it is on, the default (listed on /cookies/ and /settings/).
 */
export const autoRunStorageKey = 'architecture-studio-auto-run';
export const autoRunDelay = 600;

function readPreference(storage) {
  try {
    return storage.getItem(autoRunStorageKey) !== '0';
  } catch {
    return true;
  }
}

function writePreference(storage, on) {
  try {
    if (on) storage.removeItem(autoRunStorageKey);
    else storage.setItem(autoRunStorageKey, '0');
  } catch {
    // Without storage the switch still works for this visit.
  }
}

/**
 * `host.run()` starts a background run and returns whether it started; `host.stale()` tells whether the shown results
 * no longer describe the design; `host.busy()` whether another analysis is running now; `host.stop()` hears that the
 * switch was turned off. Without `remember` (a session that is not saved, as on the tour page) the switch starts on and
 * its stored preference is neither read nor written.
 */
export function mountStudioAutoRun(root, host, { delay = autoRunDelay, remember = true } = {}) {
  const window = root.ownerDocument.defaultView;
  const storage = window.localStorage;
  const button = root.querySelector('[data-studio-auto-run]');
  let on = remember ? readPreference(storage) : true;
  let offered = false;
  let timer;

  // Once shown, the switch stays for the visit: turning it off before any run must not make it vanish under focus.
  let shown = false;
  function render() {
    shown = shown || on || offered;
    button.hidden = !shown;
    button.setAttribute('aria-pressed', String(on));
  }

  /** Re-run once the edits pause; a busy analysis or a design that cannot run yet waits for the next edit or run. */
  function schedule() {
    if (!on) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = undefined;
      if (!on || !host.stale()) return;
      if (host.busy()) schedule();
      else host.run();
    }, delay);
  }

  function setOn(next) {
    on = next;
    if (remember) writePreference(storage, on);
    render();
    if (on) schedule();
    else {
      window.clearTimeout(timer);
      timer = undefined;
      host.stop?.();
    }
    host.changed?.();
  }
  button.addEventListener('click', () => {
    if (host.request) host.request(!on);
    else setOn(!on);
  });
  render();

  return {
    isOn: () => on,
    setOn,
    reflect(next) { on = next; render(); },
    /** Whether the open design has run, so the switch has something to keep current. */
    offer(next) {
      offered = Boolean(next);
      render();
    },
    /** The results just went stale: re-run soon while the switch is on. */
    stale: schedule,
    /** Whether a re-run is waiting for the edits to pause. */
    waiting: () => timer !== undefined,
  };
}

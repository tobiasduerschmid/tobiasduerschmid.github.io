/**
 * The guided tour's actions done through the Studio's own controls (rule W4 of the tour's teaching design): a view
 * opened by its button, an element selected by its own button, Run simulation, Overlays, the Menu's New version from
 * this one, the Version control and Compare versions, each ringed, held and pressed in sight at the pace of
 * tour-form.mjs. The controls an action presses are its controlPath (tour-spec.mjs); this module presses them and checks
 * that they did what the action means. When a control cannot be found, or the press did something else, the action is
 * done by the host's own call instead, so the tour stays right, and development and test builds warn.
 */
import { closedByStudent } from './tour-form.mjs';
import { studioViewOf } from './tour-host.mjs';
import { findTourTarget, pressableOf } from './tour-targets.mjs';

/** The action of an entry of a script's `do`. */
const actionOf = entry => ['view', 'select', 'run', 'overlay', 'version', 'compare', 'press'].find(key => key in entry);

/** Whether a found control says it is on: pressed, current, selected or expanded; a control that says none of these counts. */
function saysOn(control) {
  const states = ['aria-pressed', 'aria-current', 'aria-selected', 'aria-expanded'].map(name => control.getAttribute(name)).filter(value => value !== null);
  return states.length === 0 || states.some(value => value !== 'false');
}

/**
 * Create the performer of the Studio `root`, played through `host` (tour-host.mjs, with the tour's highlight):
 * `perform(entry, path, showing, direct)` presses `path`'s controls with `showing` (the player's pace and words,
 * tour-player.mjs formShowing) and resolves when the action is done, by them or else by `direct()`.
 * Options: `fill(by, options)`, fillTourForm as the page runs it; `formOptions()`, the document, finder, focus and
 * motion options of fillTourForm; `sameDesign(a, b)`;
 * `studentClosed()`, called when the student closed a form the tour was filling in; `warn(...)`.
 */
export function createControlPerformer(root, host, { fill, formOptions, sameDesign, studentClosed, warn }) {
  const find = target => findTourTarget(root, target, host.elementFor);

  /** Whether the controls did what `entry`'s action means, given the design and project from before it. */
  const did = {
    view: entry => Boolean(root.querySelector(`[data-studio-view="${studioViewOf[entry.view]}"][aria-pressed="true"]`)),
    select: entry => {
      const element = find(entry.select);
      return Boolean(element && saysOn(pressableOf(element)));
    },
    overlay: entry => {
      const [[kind, setting]] = Object.entries(entry.overlay);
      const box = root.querySelector(`[data-studio-overlays] input[value="${kind}"]`);
      return Boolean(box) && box.checked === (setting === true || setting === 'on');
    },
    version: (entry, before) => {
      const project = host.project();
      const name = entry.version.new ?? entry.version.open;
      if (project.open !== name) return false;
      return entry.version.open !== undefined || sameDesign(host.design(), before.design);
    },
    press: () => true,
  };

  /**
   * How the last press of a run or a comparison starts it, so the tour can wait for its result (`direct` is the host's
   * own call): Run simulation is pressed and the run's results awaited; Run and compare is ringed and held, and the
   * comparison is started through the Studio's own function behind that button, which keeps its runs quiet in the
   * status lines as the tour's own and resolves when its table is shown.
   */
  const starters = {
    run: () => async (_control, press) => {
      await press();
      return host.results();
    },
    compare: direct => () => direct(),
  };

  return async function perform(entry, path, showing, direct) {
    // A requirement form with the student's unsaved edits stays theirs: the tour presses nothing while it is open.
    if (host.hasUnsavedForm()) return direct();
    const action = actionOf(entry);
    const before = { design: host.design() };
    const starter = starters[action]?.(direct);
    let started = false;
    const outcome = await fill(path, {
      ...formOptions(),
      ...showing,
      trigger: starter && (async (...args) => {
        started = true;
        await starter(...args);
      }),
    });
    if (outcome === closedByStudent) {
      studentClosed();
      return true;
    }
    if (started) return true;
    if (!outcome && did[action](entry, before)) return true;
    warn('The guided tour\'s controls did not do the action, so it is done directly:', outcome ?? `the ${action} did not take`, entry);
    return direct();
  };
}

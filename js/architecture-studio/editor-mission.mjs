/**
 * The Studio's interface under a mission of an embedding page (embedding-mission.mjs): it leaves out what the mission
 * does not show yet, and after a step points at what the step revealed with the page's own words beside it.
 *
 * What is not shown carries `.studio-mission-hidden` (display: none, css/architecture-studio-mission.css), so neither a
 * pointer nor the keyboard reaches it; the design keeps every value, because Properties saves only what it changes and
 * a field left out keeps its value in the form. The highlight is the guided tour's (tour-highlight.mjs, tour-targets.mjs);
 * the note beside it is announced through a status line, takes focus on its *Got it* button, and closes on *Got it*,
 * on Escape, or when the student acts on the highlighted part; focus then goes back where it was.
 */
import { shows, showsField, showsResult, showsUnit } from './embedding-mission.mjs';
import { placeHighlight, createTourHighlight } from './tour-highlight.mjs';
import { findTourTarget } from './tour-targets.mjs';

const hiddenClass = 'studio-mission-hidden';

/** The parts shown as a whole, by the elements that make them up. */
const unitElements = {
  menu: ['[data-studio-float="menu"]'],
  run: ['[data-studio-float="run"]'],
  palette: ['[data-studio-float="build"]', '[data-studio-float="parts-box"]'],
  properties: ['[data-studio-float="properties"]', '[data-studio-float="selection"]'],
  notation: ['[data-studio-float="notation"]', '[data-studio-menu-notation]'],
  canvas: ['[data-studio-float="canvas"]'],
  guide: ['[data-studio-float="path"]'],
  assistant: ['.studio-assistant-switch', '[data-assistant-options-open]', '.studio-assistant-dock'],
  history: ['.studio-history'],
  overlays: ['[data-studio-overlays]'],
  more: ['[data-studio-canvas-more]'],
};

/** Parts drawn anew with the diagram or the views, hidden by a mark on the Studio's root (css/architecture-studio-mission.css). */
const rootMarks = { help: 'studio-mission-no-help', toasts: 'studio-mission-quiet', linkLabels: 'studio-mission-quiet-links' };

/** Hide every element under `root` that neither holds a kept element nor lies inside one. */
function keepOnly(root, kept) {
  for (const child of root.children) {
    if (kept.some(element => element === child || element.contains(child))) continue;
    if (kept.some(element => child.contains(element))) keepOnly(child, kept);
    else child.classList.add(hiddenClass);
  }
}

/**
 * The mission's side of the editor. `mission` is readMission's result; `host` gives
 * { find(target): element | null (a diagram element brought into view), refresh(): draws the Studio again }.
 * Returns { apply, showsView, reduceProperties, reduceResults, point, dismiss, shown }.
 */
export function mountMission(root, mission, host) {
  const document = root.ownerDocument;
  const callout = root.querySelector('[data-studio-mission-callout]');
  const calloutText = callout.querySelector('[data-studio-mission-callout-text]');
  const close = callout.querySelector('[data-studio-mission-callout-close]');
  const announcer = root.querySelector('[data-studio-mission-announce]');
  const highlight = createTourHighlight(root, { find: target => findTourTarget(root, target, host.find), avoid: () => [callout] });
  let pointedAt = null;
  let returnFocus = null;
  let frame = 0;
  // The diagram views that have had the mission's zoom.
  const zoomed = new Set();
  root.dataset.studioMission = '';

  const show = () => mission.show();

  /** Mark the whole parts, the views and their buttons as the visible set has them now. */
  function apply() {
    for (const [unit, selectors] of Object.entries(unitElements)) {
      for (const element of root.querySelectorAll(selectors.join(', '))) element.classList.toggle(hiddenClass, !showsUnit(show(), unit));
    }
    for (const button of root.querySelectorAll('[data-studio-view]')) {
      button.classList.toggle(hiddenClass, !shows(show(), 'views', button.dataset.studioView));
    }
    for (const [unit, mark] of Object.entries(rootMarks)) root.classList.toggle(mark, !showsUnit(show(), unit));
    // A pipeline stage's cards are compact as well: in Deployment a device without its lanes and handles' names.
    root.classList.toggle('studio-mission-compact', ['compact', 'pipeline'].includes(show().cards));
    root.classList.toggle('studio-mission-fill', show().fill === true);
    fitCanvas();
    // The site's bar ("SE Book · Architecture Studio") sits outside the Studio, in the page the frame shows; the Studio
    // moves up into its room (editor-page-chrome.mjs follows the bar's edge).
    root.ownerDocument.getElementById('navnav')?.classList.toggle(hiddenClass, !showsUnit(show(), 'banner'));
    lockPorts(root.querySelector('[data-studio-viewport]'));
  }

  /**
   * With `fill`, the canvas reaches from where it starts to the frame's bottom, whatever size the page gives the frame;
   * the canvas panel lies over its corner (css/architecture-studio-mission.css).
   */
  function fitCanvas() {
    const viewport = root.querySelector('[data-studio-viewport]');
    if (!show().fill || !viewport) {
      root.style.removeProperty('--diagram-height');
      return;
    }
    const window = root.ownerDocument.defaultView;
    const gap = 6;
    const top = viewport.getBoundingClientRect().top;
    root.style.setProperty('--diagram-height', `${Math.max(160, Math.floor(window.innerHeight - top - gap))}px`);
  }
  root.ownerDocument.defaultView.addEventListener('resize', () => fitCanvas());
  // The panels above the canvas may change height (fonts loading, a wrap): the canvas follows.
  const resized = new root.ownerDocument.defaultView.ResizeObserver(() => fitCanvas());
  for (const row of root.querySelectorAll('.studio-float-row-top, [data-studio-workspace]')) resized.observe(row);

  /**
   * After the diagram is drawn: a port's square that starts a line is left out where the mission hides `ports`, on
   * every element the mission gives whole, and where the lines it would start are given (a component's connections,
   * a device's network links), so a part that cannot change shows no way to change it. The port stays, unavailable, with its name.
   */
  function lockPorts(viewport) {
    fitCanvas();
    const lists = { instance: ['instances', ['connections']], host: ['hosts', ['networkLinks', 'siteLinks']] };
    for (const port of viewport.querySelectorAll('button.studio-diagram-port')) {
      const card = port.closest('[data-diagram-node]');
      const [kind, id] = (card?.dataset.diagramNode ?? '').split(':');
      const [list, lines] = lists[kind] ?? [];
      // On a pipeline stage a pipe is drawn with Connect on a box and then the box it feeds, so the ports, too small
      // to press at a stage's zoom, are not controls there.
      const locked = !showsUnit(show(), 'ports') || show().cards === 'pipeline' || Boolean(show().edits && !show().edits.includes('connect'))
        || Boolean(list && (host.isGiven([list, id]) || lines.some(line => host.isGiven([line]))));
      port.disabled = locked;
      port.classList.toggle('is-mission-locked', locked);
      // On a pipeline stage a port is a drawing, not a control: it is not read out ("Out · Item") either.
      if (show().cards === 'pipeline' && locked) port.setAttribute('aria-hidden', 'true');
      else port.removeAttribute('aria-hidden');
    }
  }

  /** Leave out of a Properties form what the mission does not show of an element of kind `kind`. */
  function reduceProperties(form, kind) {
    if (!show().fields?.[kind]) return;
    const kept = [
      ...[...form.querySelectorAll('[data-studio-field]')]
        .filter(control => showsField(show(), kind, control.dataset.studioField))
        .map(control => control.closest('.studio-field') ?? control),
      ...form.querySelectorAll('[data-studio-diagram-save], :scope > [role="status"], .studio-given-note'),
    ];
    keepOnly(form, kept);
  }

  /** Leave out of Results the sections the mission does not list (embedding-mission.mjs, resultSections). */
  function reduceResults(container) {
    if (!show().results) return;
    for (const section of container.querySelectorAll('[data-studio-result-section]')) {
      const id = section.dataset.studioResultSection;
      const inside = [...section.querySelectorAll('[data-studio-result-section]')].map(entry => entry.dataset.studioResultSection);
      const around = [];
      for (let parent = section.parentElement?.closest('[data-studio-result-section]'); parent; parent = parent.parentElement?.closest('[data-studio-result-section]')) {
        around.push(parent.dataset.studioResultSection);
      }
      section.classList.toggle(hiddenClass, !showsResult(show(), id, { inside, around }));
    }
  }

  /** Place the note beside the ring, clear of it, inside the workspace, where the ring's caption would go. */
  function placeCallout() {
    frame = 0;
    if (callout.hidden) return;
    const element = pointedAt && findTourTarget(root, pointedAt, host.find);
    const workspace = root.querySelector('[data-studio-workspace]');
    const box = workspace.getBoundingClientRect();
    const corner = root.getBoundingClientRect();
    const target = element?.getBoundingClientRect() ?? { left: box.left + box.width / 2, top: box.top + 12, width: 0, height: 0 };
    const placed = placeHighlight({
      target, frame: { left: box.left, top: box.top, width: box.width, height: box.height,
        originLeft: box.left - corner.left - root.clientLeft, originTop: box.top - corner.top - root.clientTop },
      label: { width: callout.offsetWidth, height: callout.offsetHeight }, gap: 8, space: 10,
      // Beside the panel that holds the part, not over its other controls, where there is room.
      avoid: [element?.closest('[data-studio-float]')].filter(Boolean).map(panel => panel.getBoundingClientRect()),
    });
    if (placed.label) {
      callout.style.setProperty('translate', `${placed.label.left}px ${placed.label.top}px`);
    }
    frame = root.ownerDocument.defaultView.requestAnimationFrame(placeCallout);
  }

  /** Take the ring away, and the note with it if one shows. */
  function dismiss({ focusBack = true } = {}) {
    highlight.clear();
    pointedAt = null;
    if (callout.hidden) return;
    callout.hidden = true;
    announcer.textContent = '';
    if (frame) root.ownerDocument.defaultView.cancelAnimationFrame(frame);
    frame = 0;
    if (focusBack && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  /** Ring `target` (a tour's highlight target) with `text` beside it; with no text, only the ring. */
  function point(target, text) {
    dismiss({ focusBack: false });
    pointedAt = target ?? null;
    if (target) highlight.show(target, '', { quiet: true });
    if (!text) return;
    calloutText.textContent = text;
    announcer.textContent = text;
    callout.hidden = false;
    returnFocus = document.activeElement !== document.body ? document.activeElement : null;
    close.focus({ preventScroll: true });
    placeCallout();
  }

  close.addEventListener('click', () => dismiss());
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || callout.hidden) return;
    event.stopPropagation();
    dismiss();
  }, { capture: true });
  // Acting on the highlighted part closes the note: a press on it or a change in it.
  for (const kind of ['pointerdown', 'input', 'change']) {
    root.addEventListener(kind, event => {
      if (callout.hidden || callout.contains(event.target) || !pointedAt) return;
      const element = findTourTarget(root, pointedAt, host.find);
      if (element && (element === event.target || element.contains(event.target))) dismiss({ focusBack: false });
    }, { capture: true });
  }

  apply();
  return {
    apply, reduceProperties, reduceResults, point, dismiss, lockPorts,
    showsView: view => shows(show(), 'views', view),
    /**
     * A diagram view opened: the first time each view opens under a mission with a zoom, it gets that zoom, as the
     * view the Studio opened on did.
     */
    opened(view) {
      const { zoom } = show();
      if (zoom === undefined || zoomed.has(view)) return;
      zoomed.add(view);
      root.ownerDocument.defaultView.requestAnimationFrame(() => host.zoom(zoom));
    },
    shown: () => structuredClone(show()),
    /** Take step `name`: widen what is shown, draw the Studio again, and point at what it revealed. */
    reveal(name) {
      const step = mission.reveal(name);
      if (!step) return false;
      apply();
      host.refresh();
      if (step.highlight || step.text) root.ownerDocument.defaultView.requestAnimationFrame(() => point(step.highlight, step.text));
      return true;
    },
  };
}

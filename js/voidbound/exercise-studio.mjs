// Architecture Studio in the exercise room's frame, through the host object the Studio reads from its frame
// element. Reports each applied design once, and adds the ship's verdict to the Studio's Results.
import { projectOf } from '../architecture-studio/project-versions.mjs';

const SLOW_LOAD_MS = 12000;

function element(document, tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * Mounts the Studio into `container`, opened on `design`.
 * - `onApplied(model)` runs for each design the student has applied, once per distinct design, never while a
 *   run is busy or an edit is unapplied.
 * - `onReport(model, result)` runs after each Studio run and returns whether the design meets the card, or null
 *   when the game cannot say; a boolean adds the ship's verdict to the top of Results.
 * - `mission` is what the Studio's mission mode shows (studio-console.mjs studioMission), or undefined for the whole
 *   Studio; `onConnect(api)` receives the Studio's handle once it has loaded, for the mission-mode wrapper;
 *   `onFault(sentence)` hears why the Studio could not read the mission, if it could not.
 * - The frame is hidden behind the loading status until the Studio has connected (its mission applied) and the
 *   promise `onConnect` may return has settled (the caller's own view drawn), so the student never sees the Studio's
 *   whole interface while it loads.
 * - The Studio's events (a view opened, an element selected, a tactic applied, a style claim saved) are dispatched on
 *   `container` as a bubbling `studio-event` whose `detail` is the event, for whoever listens around the frame.
 */
export function mountExerciseStudio(container, { design, onApplied, onReport, mission, onConnect, onFault }) {
  const { ownerDocument: document } = container;
  const frame = element(document, 'iframe');
  const loading = element(document, 'p', 'Loading Architecture Studio…', 'exercise-studio-loading');
  loading.setAttribute('role', 'status');
  let controller;
  let pendingView;
  let pendingModel;
  let lastApplied = JSON.stringify(design);
  // A locked frame shows the design but takes no input, so nothing in it reacts before the student is ready.
  let locked = false;

  const timer = setTimeout(() => {
    loading.textContent = 'Architecture Studio is taking longer than expected. You can use simple controls instead.';
  }, SLOW_LOAD_MS);

  function update({ model, busy, unapplied }) {
    if (busy || unapplied || !model) return;
    const json = JSON.stringify(model);
    if (json === lastApplied) return;
    lastApplied = json;
    onApplied(structuredClone(model));
  }

  function report(model, result, results) {
    const meets = onReport(model, result);
    if (typeof meets !== 'boolean') return;
    const studioDocument = results.ownerDocument;
    const verdict = element(studioDocument, 'p', '', 'exercise-studio-verdict');
    verdict.append(element(studioDocument, 'strong', `Ship’s instruments: the design ${meets ? 'meets the card' : 'does not meet the card yet'}.`));
    results.prepend(verdict);
  }

  // A relock can reuse the container while an old frame still holds its host callbacks.
  const whileMounted = callback => (...args) => {
    if (frame.studioExercise !== undefined) return callback(...args);
  };

  frame.inert = true;
  frame.classList.add('exercise-studio-frame', 'is-loading');
  frame.title = 'Architecture Studio';
  frame.src = new URL('../../SEBook/tools/architecture-studio', import.meta.url).href;
  frame.studioExercise = {
    dark: true,
    project: projectOf(design),
    update: whileMounted(update),
    report: whileMounted(report),
    ...(mission ? { mission } : {}),
    // A mission the Studio cannot read: it says why, and the caller hears it (else it would wait for a connect).
    fault: whileMounted(message => onFault?.(message)),
    event: whileMounted(detail => {
      container.dispatchEvent(new CustomEvent('studio-event', { bubbles: true, detail }));
    }),
    connect: whileMounted(api => {
      clearTimeout(timer);
      controller = api;
      const drawn = onConnect?.(api);
      // The frame takes the status's room now, before the Studio fits its view, as when the status was removed here.
      loading.classList.add('is-over-frame');
      frame.inert = locked;
      if (pendingModel) controller.apply(pendingModel);
      if (pendingView) controller.openView(pendingView);
      Promise.resolve(drawn).finally(() => {
        if (frame.studioExercise === undefined) return;
        loading.remove();
        frame.classList.remove('is-loading');
      });
    }),
  };
  container.replaceChildren(loading, frame);

  return {
    /**
     * Puts `model` in the frame, at once or as soon as the Studio has loaded. False when the Studio holds
     * unapplied edits. The game has already assessed the model, so it is not reported back through onApplied.
     */
    apply(model) {
      if (controller && !controller.apply(model)) return false;
      if (!controller) pendingModel = model;
      lastApplied = JSON.stringify(model);
      return true;
    },
    /** Locks or unlocks the frame for input; the design stays in view either way. */
    setLocked(on) {
      locked = on;
      if (controller) frame.inert = on;
    },
    openView(id) {
      if (controller) controller.openView(id);
      else pendingView = id;
    },
    dispose() {
      clearTimeout(timer);
      frame.studioExercise = undefined;
      loading.remove();
      frame.remove();
    },
  };
}

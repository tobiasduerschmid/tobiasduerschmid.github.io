// Architecture Studio in the exercise room's frame, through the host object the Studio reads from its frame
// element. Reports each applied design once, and adds the ship's verdict to the Studio's Results.
import { projectOf } from '../architecture-studio/project-versions.mjs';

const SLOW_LOAD_MS = 12000;
const INSTRUMENTS_ADD = 'They add a rail failure at a set tick and a warm spare, which the Studio cannot simulate yet.';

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
 */
export function mountExerciseStudio(container, { design, onApplied, onReport }) {
  const { ownerDocument: document } = container;
  const frame = element(document, 'iframe');
  const loading = element(document, 'p', 'Loading Architecture Studio…', 'exercise-studio-loading');
  loading.setAttribute('role', 'status');
  let controller;
  let pendingView;
  let pendingModel;
  let lastApplied = JSON.stringify(design);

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
    verdict.append(
      element(studioDocument, 'strong', `Ship’s instruments: the design ${meets ? 'meets the card' : 'does not meet the card yet'}.`),
      studioDocument.createTextNode(` ${INSTRUMENTS_ADD}`),
    );
    results.prepend(verdict);
  }


  frame.inert = true;
  frame.title = 'Architecture Studio';
  frame.src = new URL('../../SEBook/tools/architecture-studio', import.meta.url).href;
  frame.studioExercise = {
    dark: true,
    project: projectOf(design),
    update,
    report,
    connect(api) {
      clearTimeout(timer);
      controller = api;
      loading.remove();
      frame.inert = false;
      if (pendingModel) controller.apply(pendingModel);
      if (pendingView) controller.openView(pendingView);
    },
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

/** Shared reference material, loaded with the first workspace. Each room owns its dialog listeners. */
import { mountHandbook } from './handbook.mjs';
import { mountQualitySheet } from './quality-sheet-view.mjs';
import { openStep } from './exercise-loop.mjs';
import { loadConceptPictures, registerConceptPictures } from './concept-picture.mjs';
import { registerPicture } from './guide-view.mjs';

// Kite's picture registry lasts for the page, including a change from a board to a step exercise.
let picturesLoaded;
export function loadPictures() {
  picturesLoaded ??= loadConceptPictures().then(pictures => registerConceptPictures(registerPicture, pictures), () => {});
  return picturesLoaded;
}

export function mountReferences({ content, contents, getState, refresh, openLibrary, openDrill, renderConsole, signal }) {
  const getVoyage = () => getState().voyage;
  function isFinished(item) {
    const { voyage, products, view } = getState();
    // Step exercises offer variations as soon as every step is done, before returning to the bridge.
    return voyage.finished.includes(item.id) ||
      (item.id === content.id && !content.board && openStep(content, products, view) === 'finished');
  }

  const handbook = mountHandbook({
    getVoyage, getExercise: () => content, getExercises: () => contents, onChange: refresh, openLibrary, openDrill,
    renderConsole, signal, isFinished,
  });
  const sheet = mountQualitySheet({ getVoyage, signal });
  return { handbook, sheet };
}

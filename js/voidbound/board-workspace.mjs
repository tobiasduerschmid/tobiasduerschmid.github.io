/**
 * The workspace of an exercise played on one board (board-model.mjs, design section 25), in place of
 * exercise-workspace.mjs: the exercise room's dialog with its bar (back to the bridge, the handbook, the quality sheet,
 * music, sound), and the board (board-view.mjs) where the step layout would be. exercise-flow.mjs loads this module for
 * an exercise with `content.board` and talks to it as to the other workspace: `room.open/refresh/close/shownStep`,
 * `handbook`, `guide.update()`, `noticeProgress()`, `dispose()`.
 *
 * The board's state is the exercise's products' `board` (voyage-save.mjs saves the products whole), so the pointing
 * task and the runs are saved with the voyage.
 */
import { mountHandbook } from './handbook.mjs';
import { mountQualitySheet } from './quality-sheet-view.mjs';
import { mountBoard } from './board-view.mjs';
import { boardStateOf } from './board-model.mjs';
import { topicOf } from './library-dialogue.mjs';
import { loadConceptPictures, registerConceptPictures } from './concept-picture.mjs';
import { registerPicture } from './guide-view.mjs';
import { openStep } from './exercise-loop.mjs';

let picturesLoaded = null;
const loadPictures = () => {
  picturesLoaded ??= loadConceptPictures().then(pictures => registerConceptPictures(registerPicture, pictures), () => {});
  return picturesLoaded;
};

export function mountWorkspace({ entry, contents, getState, change, refresh, complete, onBridge, openLibrary, openDrill, guide: guideRecord, session }) {
  const { content } = entry;
  const lifetime = new AbortController();
  const dialog = document.querySelector('#exercise-room');
  const body = dialog.querySelector('.exercise-body');
  const voyage = () => getState().voyage;
  let board = null;

  const handbook = mountHandbook({
    getVoyage: voyage, getExercise: () => content, getExercises: () => contents, onChange: refresh, openLibrary, openDrill,
    renderConsole: container => container.append('The console’s parts come back with Design.'),
    signal: lifetime.signal,
    isFinished: item => voyage().finished.includes(item.id) ||
      (item.id === content.id && !content.board && openStep(content, getState().products, getState().view) === 'finished'),
  });
  const sheet = mountQualitySheet({ getVoyage: voyage, signal: lifetime.signal });
  loadPictures();

  const state = () => boardStateOf(getState().products);
  const changeBoard = mutate => change(products => { products.board = mutate(boardStateOf(products)); });

  function open() {
    dialog.querySelector('#exercise-title').textContent = 'Exercise ' + content.number + ': ' + content.title;
    dialog.classList.add('is-board');
    body.hidden = true;
    if (!dialog.open) dialog.showModal();
    board ??= mountBoard(dialog, {
      content, entry, state, change: changeBoard, handbook, topicOf,
      record: guideRecord.record, changeRecord: guideRecord.change, signal: lifetime.signal,
      // The crew's live portraits ask the voyage's crew interview; finishing saves the exercise and returns to the bridge.
      services: { session, getState, change },
      // The ship's signals stand in the top rail after the exercise's title, as the bridge screen's do in its bar.
      placeSignals: box => {
        box.classList.add('board-rail-signals');
        dialog.querySelector('#exercise-title').after(box);
      },
      complete: async () => { await complete(); },
    });
    board.focus();
  }

  function close() {
    board?.dispose();
    board = null;
    body.hidden = false;
    dialog.classList.remove('is-board');
    if (dialog.open) dialog.close();
  }

  const leave = () => { close(); onBridge(); };
  dialog.querySelector('[data-bridge]').addEventListener('click', leave, { signal: lifetime.signal });
  dialog.addEventListener('cancel', event => { event.preventDefault(); leave(); }, { signal: lifetime.signal });
  dialog.querySelector('[data-handbook]').addEventListener('click', () => handbook.open(), { signal: lifetime.signal });
  dialog.querySelector('[data-sheet]').addEventListener('click', () => sheet.open(), { signal: lifetime.signal });

  return {
    room: { open, close, refresh: () => board?.update(), shownStep: () => (board ? 'board' : null) },
    handbook,
    guide: { update: () => board?.update() },
    board: () => board,
    noticeProgress() {},
    // The exercise finishes when its last phase does; phase 1 alone does not finish it.
    complete,
    dispose() {
      close();
      lifetime.abort();
    },
  };
}

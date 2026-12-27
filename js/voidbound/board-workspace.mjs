/**
 * The workspace of an exercise played on one board (board-model.mjs, design section 25), in place of
 * exercise-workspace.mjs: the exercise room's dialog with its bar (back to the bridge, the handbook, the quality sheet,
 * music, sound), and the board (board-view.mjs) where the step layout would be. exercise-flow.mjs loads this module for
 * an exercise with `content.board` and talks to it as to the other workspace: `room.open/refresh/close/shownStep`,
 * `handbook`, `guide.update()`, `noticeProgress()`, `dispose()`.
 *
 * `room.open(place?)` opens it at the `{ phase, view }` an address asks for, and `onPlace({ phase, view })` hears where the
 * student is each time that changes.
 *
 * The board's state is the exercise's products' `board` (voyage-save.mjs saves the products whole), so the pointing
 * task and the runs are saved with the voyage.
 */
import { mountHandbook } from './handbook.mjs';
import { mountQualitySheet } from './quality-sheet-view.mjs';
import { mountBoard } from './board-view.mjs';
import { element } from './board-dom.mjs';
import { boardStateOf } from './board-model.mjs';
import { topicOf } from './library-dialogue.mjs';
import { loadConceptPictures, registerConceptPictures } from './concept-picture.mjs';
import { registerPicture } from './guide-view.mjs';
import { goToPhase, shownPosition } from './board-navigation.mjs';
import { openStep } from './exercise-loop.mjs';

let picturesLoaded = null;
const loadPictures = () => {
  picturesLoaded ??= loadConceptPictures().then(pictures => registerConceptPictures(registerPicture, pictures), () => {});
  return picturesLoaded;
};

export function mountWorkspace({ entry, contents, getState, change, refresh, complete, onBridge, openLibrary, openDrill, guide: guideRecord, session,
  onPlace = () => {} }) {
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

  /** The board, from the saved state; another phase on screen mounts it again, with Kite's words in focus. */
  function mount({ quiet = false, view = null } = {}) {
    return mountBoard(dialog, {
      content, entry, state, change: changeBoard, handbook, topicOf, quiet, view, onPlace,
      record: guideRecord.record, changeRecord: guideRecord.change, signal: lifetime.signal,
      // The crew's live portraits ask the voyage's crew interview; finishing saves the exercise and returns to the bridge.
      services: { session, getState, change },
      // The ship's signals stand in the top rail after the exercise's title, as the bridge screen's do in its bar.
      placeSignals: box => {
        box.classList.add('board-rail-signals');
        dialog.querySelector('#exercise-title').after(box);
      },
      complete: async () => { await complete(); },
      onBridge: () => leave(),
      remount(options) {
        board.dispose();
        board = mount(options);
        board.focusWords();
      },
    });
  }

  /** Opens the board where the student left it, or in the phase and view of `place` (voyage-address.mjs) it knows. */
  function open(place = {}) {
    const { phases } = content.board;
    if (phases.some(phase => phase.id === place.phase) && shownPosition(content.board, state()).phase !== place.phase) {
      changeBoard(current => goToPhase(content.board, current, place.phase));
    }
    // On the console's top rail the exercise's name stands alone; "Exercise 1:" is still read, so the rail keeps one
    // line beside the ship's signals.
    dialog.querySelector('#exercise-title').replaceChildren(element('span', 'Exercise ' + content.number + ': ', 'sr-only'), content.title);
    dialog.classList.add('is-board');
    body.hidden = true;
    if (!dialog.open) dialog.showModal();
    board ??= mount({ view: place.view });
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
  // Escape closes what is open first ("Why?", a follow-up, a disclosure) and otherwise asks before it leaves: a stray
  // press must not end the exercise (play-through 4, item 4).
  function escape() {
    const open = [...dialog.querySelectorAll('[aria-expanded="true"]')].find(key => key.checkVisibility?.() ?? true);
    if (open) {
      open.click();
      open.focus({ preventScroll: true });
      return;
    }
    if (window.confirm('Leave the exercise for the bridge? Your work so far is kept.')) leave();
  }
  // Browsers close a dialog on the second Escape in a row, whatever its cancel event says; they leave it alone if the
  // key itself is taken. A dialog opened over the board (the handbook, a setting) keeps its own Escape.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || !board) return;
    if (event.target.closest?.('dialog') !== dialog) return;
    event.preventDefault();
    if (!event.repeat) escape();
  }, { signal: lifetime.signal });
  // The back gesture of a phone arrives without a key; when the browser no longer lets the page refuse, it leaves.
  dialog.addEventListener('cancel', event => {
    if (!event.cancelable) return leave();
    event.preventDefault();
    escape();
  }, { signal: lifetime.signal });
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

/**
 * Connect the in-memory voyage (voyage-session.mjs) to storage, the bridge and the open workspace.
 * Only the room and the ship log load full exercise entries, keeping simulation off the opening bridge.
 * The workspace keeps its live interview until the flow leaves that exercise.
 *
 * onPlace({ mission, phase?, view? }) reports the address. openAt restores the phase and view on a board.
 * When the workspace calls complete(), the flow saves its check-ins and calls finish(logEntry). The bridge can then
 * call advance(), which returns the next exercise's content or null when the voyage cannot advance.
 */
import { loadEntry } from './exercise-registry.mjs';
import { createVoyageSession } from './voyage-session.mjs';
import { loadVoyage, saveVoyage, clearVoyage } from './voyage-save.mjs';

/**
 * What the crew interview says while it serves an exercise's scenario card. A card the student writes in full (mode
 * 'write') takes no quote into a part: the pins are the student's notes to write it from.
 */
export function interviewLabels(content) {
  const exitLabel = 'Back to ' + content.title;
  if (content.card.mode === 'write') {
    return {
      proceedLabel: 'Write the scenario card',
      doneText: 'You have a quote from every crew member. Write the scenario card.',
      exitLabel,
      askText: 'Ask a question. Pin the quotes you want beside you while you write the card.',
    };
  }
  return {
    proceedLabel: 'Build the scenario card',
    doneText: 'Every part of the card has a quote. Build the scenario card.',
    exitLabel,
    askText: 'Ask a question. Pin a quote for the scenario card.',
    quotesNeeded: content.card.quotesNeeded,
  };
}

export function createExerciseFlow({ interviewCrew, finish, onProgress, onBridge, onPlace = () => {}, openLibrary, openDrill }) {
  const session = createVoyageSession(loadVoyage());
  const { content, interview, voyage, finished, getState } = session;
  let workspace;

  function disposeWorkspace() {
    workspace?.dispose();
    workspace = null;
  }

  function save() {
    saveVoyage(session.forSave());
  }

  function refresh() {
    save();
    workspace?.room.refresh();
    workspace?.noticeProgress();
    onProgress();
  }

  function refreshGuide() {
    save();
    workspace?.guide?.update();
  }

  // Record-only changes do not redraw the room. Guide and progress changes each refresh their own views.
  function afterChange(update, notify = save) {
    return (...args) => {
      update(...args);
      notify();
    };
  }

  const change = afterChange(session.change, refresh);
  const answerCheckIn = afterChange(session.answerCheckIn, refresh);
  const markCalledIn = afterChange(session.markCalledIn, refresh);
  const reveal = afterChange(session.reveal);
  const showAgain = afterChange(session.showAgain);
  const showMe = afterChange(session.showMe);

  async function entry(id = content().id) {
    return session.logEntry(await loadEntry(id));
  }

  async function complete() {
    if (!session.complete()) return;
    const log = await entry();
    save();
    return finish(log);
  }

  async function loadWorkspace() {
    if (!workspace) {
      const bound = content().id;
      // An exercise played on one board (board-model.mjs) has a workspace of its own; the rest play as places or steps.
      const [{ mountWorkspace }, exerciseEntry] = await Promise.all([
        content().board ? import('./board-workspace.mjs') : import('./exercise-workspace.mjs'), loadEntry(bound),
      ]);
      // The student may have moved on to the next exercise while this one loaded.
      if (content().id !== bound) return loadWorkspace();
      workspace ??= mountWorkspace({
        entry: exerciseEntry, contents: session.contents(), scenario: interview().scenario, getState, change, refresh,
        complete, onBridge, openLibrary, openDrill,
        interview: () => interviewCrew(),
        // The crew interview itself, which a place's talks ask directly (place-talk.mjs).
        session: interview,
        console: { reveal, showAgain, showMe },
        guide: { record: () => voyage().guide, change: afterChange(session.changeGuide, refreshGuide) },
        preface: { answerCheckIn, markCalledIn },
        onPlace: at => onPlace({ mission: bound, ...at }),
      });
    }
    return workspace;
  }

  async function open(at) {
    const { room } = await loadWorkspace();
    room.open(at);
    // A board says its phase and view by itself.
    if (!content().board) onPlace({ mission: content().id });
  }

  return {
    open,
    openAt: ({ phase, view }) => open(content().board ? { phase, view } : undefined),
    nowLine: session.nowLine,
    get interview() { return interview(); },
    interviewLabels: () => interviewLabels(content()),
    content, refresh, finished, entry, voyage,
    debrief: session.debrief,
    advance() {
      const next = session.advance(previous => {
        saveVoyage(previous);
        disposeWorkspace();
      });
      if (next) save();
      return next;
    },
    visitAfter(id) {
      session.visitAfter(id, disposeWorkspace);
    },
    /** While an exercise is in progress, the ship's library opens the handbook instead. */
    redirectLibrary() {
      if (finished()) return false;
      loadWorkspace().then(({ handbook }) => handbook.open());
      return true;
    },
    reveal, showAgain, showMe, answerCheckIn, markCalledIn,
    guideAvailable: session.guideAvailable,
    guideSetting: session.guideSetting,
    setGuideSetting: afterChange(session.setGuideSetting, refreshGuide),
    wholeStudio: session.wholeStudio,
    setWholeStudio: afterChange(session.setWholeStudio),
    reset() {
      workspace?.room.close();
      clearVoyage();
      disposeWorkspace();
      session.reset();
    },
  };
}

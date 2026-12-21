/**
 * Dead Air's progress: the saved voyage and the crew interview it extends.
 * Saves after every product change. The room, the handbook and the step views
 * load on first use (exercise-workspace.mjs), so the bridge needs no
 * simulation engine. When the student continues past Guard the flow writes
 * the check-ins and hands the game the legacy `deployed[0]` entry.
 *
 * createExerciseFlow({ interviewCrew, finish, onProgress, onBridge, openLibrary, openDrill }) →
 *   { open(stepId?), nowLine(), interview, refresh(), finished(), entry(), voyage(), reset(), redirectLibrary() }
 */
import { deadAir, listenScenario } from './exercises/dead-air.mjs';
import { crewScenario } from './crew-dialogue.mjs';
import { createInterview, interviewEvidence } from './interviews.mjs';
import { loadVoyage, saveVoyage, clearVoyage, emptyVoyage } from './voyage-save.mjs';
import { nowLine } from './exercise-loop.mjs';

export const interviewLabels = {
  proceedLabel: 'Build the scenario card',
  doneText: 'Every part of the card has a quote. Build the scenario card.',
  exitLabel: 'Back to Dead Air',
  askText: 'Ask a question. Pin a quote for the scenario card.',
  quotesNeeded: deadAir.card.quotesNeeded,
};

export function createExerciseFlow({ interviewCrew, finish, onProgress, onBridge, openLibrary, openDrill }) {
  const scenario = listenScenario(crewScenario(0));
  let voyage = loadVoyage();
  let session = createInterview(0, { scenario, saved: voyage.interviews[deadAir.id] ?? undefined });
  let workspace;

  const products = () => voyage.products[deadAir.id];
  const view = () => ({ pins: session.pins, measurements: null, recognition: null });
  const getState = () => ({ voyage, products: products(), view: view() });
  const finished = () => voyage.checkIns.some(checkIn => checkIn.from === deadAir.id);

  function save() {
    voyage.interviews[deadAir.id] = session.snapshot();
    saveVoyage(voyage);
  }

  function refresh() {
    save();
    workspace?.room.refresh();
    onProgress();
  }

  function change(mutate) {
    mutate(products(), voyage);
    refresh();
  }

  /** The legacy deployment entry, built by a module that needs the simulation engine. */
  async function entry() {
    const { legacyDeployment } = await import('./legacy-bridge.mjs');
    return legacyDeployment({ products: products(), quotes: interviewEvidence(session), notes: session.notes });
  }

  async function complete() {
    if (!finished()) voyage.checkIns.push(...deadAir.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: deadAir.id })));
    save();
    finish(await entry());
  }

  async function loadWorkspace() {
    if (!workspace) {
      const { mountWorkspace } = await import('./exercise-workspace.mjs');
      workspace ??= mountWorkspace({
        getState, change, refresh, complete, onBridge, openLibrary, openDrill, interview: () => interviewCrew(),
      });
    }
    return workspace;
  }

  return {
    open: async stepId => (await loadWorkspace()).room.open(stepId),
    nowLine: () => nowLine(deadAir, products(), view()),
    get interview() { return session; },
    refresh,
    finished,
    entry,
    voyage: () => voyage,
    /** While Dead Air is in progress, the ship's library opens the handbook instead. */
    redirectLibrary() {
      if (finished()) return false;
      loadWorkspace().then(({ handbook }) => handbook.open());
      return true;
    },
    reset() {
      workspace?.room.close();
      clearVoyage();
      voyage = emptyVoyage();
      session = createInterview(0, { scenario });
    },
  };
}

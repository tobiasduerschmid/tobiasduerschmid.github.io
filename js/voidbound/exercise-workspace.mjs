/**
 * The parts of Dead Air that need the simulation engine and Architecture
 * Studio: the exercise room with its five step views, the handbook and the
 * quality sheet. exercise-flow.mjs loads this module the first time the
 * student opens the room, so the bridge and the library start without them.
 */
import { deadAir } from './exercises/dead-air.mjs';
import { mountExerciseRoom } from './exercise-room.mjs';
import { mountHandbook } from './handbook.mjs';
import { mountQualitySheet } from './quality-sheet-view.mjs';
import { renderListen } from './step-listen.mjs';
import { renderDiagnose } from './step-diagnose.mjs';
import { renderDesign } from './step-design.mjs';
import { renderDecide } from './step-decide.mjs';
import { renderGuard } from './step-guard.mjs';

export function mountWorkspace({ getState, change, refresh, interview, complete, onBridge, openLibrary, openDrill }) {
  const handbook = mountHandbook({ getVoyage: () => getState().voyage, onChange: refresh, openLibrary, openDrill });
  const sheet = mountQualitySheet({ getVoyage: () => getState().voyage });
  const room = mountExerciseRoom({
    exercise: deadAir, getState,
    views: { listen: renderListen, diagnose: renderDiagnose, design: renderDesign, decide: renderDecide, guard: renderGuard },
    services: { change, handbook, interview, openSheet: sheet.open },
    onBridge: reason => reason === 'finished' ? complete() : onBridge(),
    onHandbook: () => handbook.open(),
    onSheet: () => sheet.open(),
  });
  return { room, handbook };
}

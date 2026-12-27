// See docs/stargazer-architecture.md for the voyage, workspace and film entry points.
import { activateMotion } from './motion.mjs';
import { closePanel } from './console.mjs';
import { musicControl } from './score.mjs';
import { mountAudioSettings } from './audio-settings.mjs';
import { connectSound, stopVoice, interviewVoices, soundEnabled } from './sound.mjs';
import { mountLibrary } from './library.mjs';
import { createExerciseFlow } from './exercise-flow.mjs';
import { lessonsCheckedIn } from './check-ins.mjs';
import { placeOf, showPlace } from './voyage-address.mjs';
import { currentMission, restoredMissions, passagesAfter } from './bridge-story.mjs';
import { mountBridge } from './bridge-view.mjs';
import { createShipLog } from './ship-log.mjs';
import { interviewCrew } from './interview-dialog.mjs';
import { clipNamed, createFilmTransitions } from './film-transitions.mjs';

const log = { deployed: [], drills: new Map(), recovered: new Set() };

connectSound(document.querySelector('#sound'));
const audioSettings = mountAudioSettings();
activateMotion();
for (const control of document.querySelectorAll('[data-music]')) musicControl(control);

const library = mountLibrary({
  recordDrill: (index, summary) => shipLog.recordDrill(index, summary),
  refreshPaper: () => shipLog.refreshPaper(),
  redirect: () => flow.redirectLibrary(),
});
const flow = createExerciseFlow({
  interviewCrew: () => interviewCrew(flow, audioSettings),
  finish,
  onProgress() {
    library.markPassed(lessonsCheckedIn(flow.voyage()));
    bridge.updateTask();
    shipLog.refreshPaper();
  },
  onPlace: showPlace,
  onBridge: () => bridge.leaveExercise(),
  openLibrary: () => library.open(),
  openDrill: (index, variation) => shipLog.practice(index, closePanel, variation),
});
const shipLog = createShipLog({ flow, library, log });
const bridge = mountBridge({ flow, log, shipLog, restart, replayIntro: () => replayIntro() });
const { playIntro, replayIntro, screenEveryFilm, screenFilm, screenPassages } = createFilmTransitions({ flow, bridge });

// A finished exercise hands over its ship log entry as a deployment, and
// the flow moves on to the next registered exercise, if any.
function finish(entry) {
  const { missionIndex: index, id } = flow.content();
  log.deployed.push(entry);
  flow.advance();
  shipLog.loadDesignTools();
  closePanel();
  // After a reload in the exercise, the student has not said yet whether to hear the film. Its cover asks.
  const unasked = interviewVoices() && !soundEnabled();
  if (clipNamed(id)) {
    showPlace({ clip: id });
    return screenFilm(id, unasked);
  }
  const names = passagesAfter(index, log, !currentMission(flow));
  if (names.length) screenPassages(names);
  else bridge.returnToBridge();
}

async function restart() {
  const confirmed = await window.SebookConfirmation.confirm({
    title: 'Restart voyage?',
    message: 'This clears all repairs, decisions, handbook cards, the quality sheet, library progress, drills and recordings from this voyage, including the progress saved in this browser.',
    confirmLabel: 'Restart',
  });
  if (!confirmed) return;
  log.deployed.length = 0;
  flow.reset();
  log.recovered.clear();
  log.drills.clear();
  library.reset();
  bridge.returnToBridge();
}

// Exercises finished in an earlier visit are the first deployments, in play order; the bridge opens after them.
async function restoreFinished() {
  const done = [];
  for (const id of restoredMissions(flow.voyage().finished)) done.push(await flow.entry(id));
  if (!done.length) return;
  log.deployed.push(...done);
  // A save from before the flow moved on keeps the last finished exercise open; move on now.
  if (flow.finished()) flow.advance();
  library.markPassed(lessonsCheckedIn(flow.voyage()));
  shipLog.loadDesignTools();
  bridge.update(true);
}

const EVERY_FILM = 'all';
// The film opens the game, unless the address says where the student was: the bridge, the open exercise, or the scene
// after one. Nothing may sound before the first click on a page, so such a scene waits for it behind a cover.
async function begin(place) {
  const restored = restoreFinished();
  if (!place) return playIntro();
  await restored;
  if (place.clip === EVERY_FILM) return screenEveryFilm();
  if (clipNamed(place.clip)) {
    flow.visitAfter(place.clip);
    return screenFilm(place.clip, true);
  }
  if (place.clip) return playIntro();
  if (place.mission && !(currentMission(flow) && place.mission === flow.content().id)) return playIntro();
  stopVoice();
  if (place.mission) await flow.openAt(place);
  else bridge.focusTitle({ preventScroll: true });
}

bridge.update(true);
void begin(placeOf(location.search));

// Back from the bridge leads to the film before it, and Forward from there to the bridge again, which is the same as
// skipping the film. The game is saved, so any other place can open as from a link.
window.addEventListener('popstate', () => {
  const film = document.querySelector('#story-film');
  if (film?.open && placeOf(location.search)?.screen === 'bridge') film.querySelector('[data-film-skip]').click();
  else location.reload();
});

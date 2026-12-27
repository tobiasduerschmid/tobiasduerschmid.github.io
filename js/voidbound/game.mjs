import { activateMotion, arriveFromFilm, motionControl, interviewView, returnView } from './motion.mjs';
import { engineer, missions, stations, ending } from './voyage.mjs';
import { showPanel, closePanel, showMenu, element, button } from './console.mjs';
import { storyFilm } from './story-film.mjs';
import { passageFilm, storyFilms } from './story-films.mjs';
import { passages } from './narrative.mjs';
import { chooseMusic, musicControl, musicWanted, playTheme, setUnderscore, interviewMusic } from './score.mjs';
import { mountAudioSettings } from './audio-settings.mjs';
import { connectSound, cueVoice, enableVoices, stopVoice, interviewVoices, soundEnabled } from './sound.mjs';
import { openBridge } from './bridge-opening.mjs';
import { mountLibrary } from './library.mjs';
import { createExerciseFlow } from './exercise-flow.mjs';
import { qualitySheetTable } from './quality-sheet-view.mjs';
import { exercises, exerciseForMission } from './exercise-registry.mjs';
import { DEBRIEF, dueCheckIns, lessonsCheckedIn } from './check-ins.mjs';
import { renderCheckIns } from './check-in-view.mjs';
import { placeOf, showPlace } from './voyage-address.mjs';

const deployed = [];
const drills = new Map();
const recovered = new Set();
const stationButtons = document.querySelectorAll('[data-station]');
const investigate = document.querySelector('#investigate');
const title = document.querySelector('#mission-title');
let stage;
let designTools;

// The voyage is the registered exercises, in play order (exercise-registry.mjs).
const voyageLength = () => exercises.length;

// The bridge before the exercise at `index`. An exercise that stands where an old mission stood keeps that mission's
// station and readings; one beyond them borrows the last. Its own `bridge` scene ({ speaker, dialogue, recap, clip? })
// replaces the old mission's line, which is then read on screen only unless the scene names a recording. Without
// one, the old mission's recorded line stays (Last Light's).
function sceneAt(index) {
  const registration = exerciseForMission(index);
  if (!registration) return undefined;
  const { title, objective, bridge } = registration.content;
  const mission = missions[index] ?? missions.at(-1);
  if (!bridge) return { ...mission, title, objective, clip: 'bridge-' + index };
  return { ...mission, title, objective, speaker: bridge.speaker, dialogue: bridge.dialogue, recap: bridge.recap ?? mission.recap, clip: bridge.clip ?? 'bridge-' + registration.content.id };
}

// The bridge stands before the open exercise, and after the last one before none.
const standing = () => flow.finished() ? voyageLength() : flow.content().missionIndex;

function currentMission() {
  return sceneAt(standing());
}

// The ending reads the last plan that says what was kept in full (Last Light's), whichever exercise came after it.
const voyagePlan = () => deployed.findLast(item => item.plan)?.plan ?? {};

function showReadings(status) {
  for (const [id, value] of Object.entries(status)) {
    const reading = document.getElementById(id);
    reading.textContent = value + '%';
    reading.parentElement.style.setProperty('--level', value + '%');
  }
}

function updateBridge(announce = false) {
  const mission = currentMission();
  const scene = mission ?? ending(voyagePlan(), recovered.size);
  document.querySelector('#bridge').classList.toggle('contact', mission?.station === 'command');
  document.querySelector('#bridge').classList.toggle('rescued', !mission);
  // Her launch is what the clip after the first exercise shows.
  document.querySelector('#bridge').classList.toggle('probed', standing() > 0);
  const count = number => String(number).padStart(2, '0');
  document.querySelector('#mission-number').textContent = mission
    ? `Mission ${count(standing() + 1)} / ${count(voyageLength())}` : 'Voyage complete';
  title.textContent = scene.title;
  document.querySelector('#objective').textContent = scene.objective;
  showReadings(scene.status);
  for (const control of stationButtons) {
    const active = control.dataset.station === mission?.station;
    control.setAttribute('aria-current', String(active));
  }
  const { name, role, portrait } = scene.speaker;
  document.querySelector('.portrait').dataset.crew = portrait;
  document.querySelector('#name').textContent = name;
  document.querySelector('#role').textContent = role;
  document.querySelector('#dialogue').textContent = scene.dialogue;
  // A scene of a new exercise without a recording yet is read on screen only.
  const voice = document.querySelector('#transmission-audio');
  voice.hidden = scene.clip === null;
  if (scene.clip !== null) cueVoice(voice, scene.clip, announce);
  else stopVoice();
  updateTask();
  refreshPaper();
}

function refreshPaper() {
  document.querySelector('.paper').replaceChildren(logEntries(true));
}

// The first pin opens the rest of the bridge. A player can then unpin
// evidence without losing access to the flight recorder.
function updateTask() {
  const stations = document.querySelector('.stations');
  const next = document.querySelector('#next-step');
  if (!stage) {
    next.classList.remove('now-line');
    stations.hidden = false;
    investigate.querySelector('span').textContent = 'Debrief';
    next.textContent = 'Review your decisions';
    return;
  }
  investigate.querySelector('span').textContent = stage.label;
  next.classList.add('now-line');
  stations.hidden = !stage.index && !stage.interview.pins.size && !stage.interview.pinnedOnce;
  next.textContent = stage.exercise.nowLine().text;
}

// The open exercise is the stage while the voyage lasts; after the last one, there is none and the bridge debriefs.
function startStage(announce = true) {
  const index = standing();
  stage = currentMission() && { index, exercise: flow, label: 'Continue', interview: flow.interview };
  updateBridge(announce);
}

const BRIDGE = { screen: 'bridge' };

function returnToBridge(_, __, announce = true) {
  closePanel();
  startStage(announce);
  showPlace(BRIDGE);
  title.focus();
}

// The passage after the exercise at `index`: the docking after Last Light, the one
// whose plan names what was kept in full. The old missions' passages after missions 2 and 3 tell of a coastline and a
// launch the exercises no longer have, so nothing plays there. The reunion follows once the voyage is complete with
// every recording.
function storyAfter(index) {
  const beat = deployed[index]?.plan ? ending(voyagePlan(), recovered.size).clip : null;
  const names = [beat].filter(name => Object.hasOwn(passages, name ?? ''));
  if (!currentMission() && recovered.size === Object.keys(stations).length) names.push('reunion');
  return names;
}
/** Plays these scenes one after the other. Then the bridge returns. */
function screenPassages([name, ...rest]) {
  playFilm(passageFilm(name), {
    then() {
      if (!rest.length) returnToBridge();
      return () => rest.length ? screenPassages(rest) : title.focus();
    },
  });
}

// After the clip the window shows the probe arrive at the star, and then the next mission comes up.
function arrive(ranOut, begun) {
  arriveFromFilm('before-dawn', true);
  // Whoever opened the clip by its address has not heard the theme of the bridge yet.
  if (begun) interviewMusic();
  showPlace(BRIDGE, { step: true });
  // Whoever speaks on the bridge waits until one sees them.
  returnToBridge(undefined, undefined, false);
  openBridge(ranOut, { arrival:!document.documentElement.classList.contains('still'), then:() => updateBridge(true) });
}

// A story film leads straight into the exercise after it, which comes up out of the film's last, dark picture. The
// bridge stands behind both, for whoever goes back to it.
function screenFilm(id, covered) {
  let begun = !covered;
  playFilm(storyFilms[id], {
    covered,
    began() { begun = true; },
    async then({ ranOut }) {
      // After the first clip the window of the bridge shows the probe arrive at the star.
      if (id === 'dead-air') {
        arrive(ranOut, begun);
        return () => title.focus();
      }
      // Whoever has finished the whole voyage only came to see the film again.
      if (!currentMission()) {
        returnToBridge();
        return () => title.focus();
      }
      showPlace({ mission: flow.content().id }, { step: true });
      closePanel();
      startStage(false);
      const room = document.querySelector('#exercise-room');
      room.classList.add('from-film');
      await flow.open();
      const rises = room.getAnimations().filter(({ animationName }) => animationName === 'out-of-the-dark');
      await Promise.allSettled(rises.map(({ finished }) => finished));
      room.classList.remove('from-film');
    },
  });
}

// A finished exercise hands over its ship log entry as a deployment, and
// the flow moves on to the next registered exercise, if any.
function finish(entry) {
  const { missionIndex: index, id } = flow.content();
  deployed.push(entry);
  flow.advance();
  loadDesignTools();
  closePanel();
  // After a reload in the exercise, the student has not said yet whether to hear the film. Its cover asks.
  const unasked = interviewVoices() && !soundEnabled();
  if (clipNamed(id)) {
    showPlace({ clip: id });
    return screenFilm(id, unasked);
  }
  const names = storyAfter(index);
  if (names.length) screenPassages(names);
  else returnToBridge();
}

// The ship log offers the Studio project once a mission is deployed, which needs the design tools.
function loadDesignTools() {
  if (designTools) return;
  import('./design-tools.mjs').then(tools => {
    designTools ??= tools;
    refreshPaper();
  }).catch(() => {});
}

function investigateMission() {
  if (!currentMission()) return showLog();
  stopVoice();
  flow.open();
}

function interviewCrew() {
  closePanel();
  const room = document.querySelector('#interview-room');
  const frame = element('iframe');
  frame.title = 'Crew interviews';
  frame.src = new URL('interview/', document.baseURI).href;
  interviewMusic();
  setUnderscore(true);
  let release;
  const connecting = element('div', '', 'interview-connecting');
  const status = element('p', 'Connecting to the crew…');
  status.setAttribute('role', 'status');
  const actions = element('div', '', 'actions');
  const settings = button('Audio settings', audioSettings.open);
  settings.setAttribute('aria-haspopup', 'dialog');
  const retry = button('Retry interview', () => { close(); interviewCrew(); }, 'action');
  retry.hidden = true;
  actions.append(button('Back to bridge', close), settings, retry);
  connecting.append(status, actions);
  // A frame can finish loading an error page without ever starting its player.
  // Keep a working exit in the parent document until the crew is ready.
  frame.inert = true;
  const timer = setTimeout(trouble, 10000);
  function trouble() {
    if (!frame.inert || !frame.isConnected || !retry.hidden) return;
    status.textContent = 'The crew hasn’t connected. Your pinned quotes are safe.';
    retry.hidden = false;
  }
  frame.addEventListener('load', trouble);
  function close() {
    clearTimeout(timer);
    release?.();
    returnView();
    room.close();
    room.replaceChildren();
    setUnderscore(false);
    flow.refresh();
    // The exercise room stays open beneath an interview started from Listen.
    if (!document.querySelector('#exercise-room').open) investigate.focus();
  }
  frame.voidboundInterview = {
    index: stage.index, session: stage.interview, sound: interviewVoices(), motion: motionControl,
    view: interviewView,
    ready() {
      clearTimeout(timer);
      frame.inert = false;
      connecting.remove();
    },
    music(control) { release = musicControl(control); },
    connectInterviewAudio: audioSettings.connectInterview,
    close, openStudio() {
      close();
      flow.open();
    },
    ...flow.interviewLabels(),
  };
  room.oncancel = event => { event.preventDefault(); close(); };
  room.replaceChildren(frame, connecting);
  room.showModal();
  // Skip intro can still be entering fullscreen when the interview opens.
  // The fullscreen root then covers the playing iframe in the top layer.
  // Raise the existing dialog without reloading the conversation.
  const fullscreen = () => document.fullscreenElement ?? document.webkitFullscreenElement;
  if (!fullscreen()) {
    const change = document.documentElement.requestFullscreen ? 'fullscreenchange' : 'webkitfullscreenchange';
    function raiseRoom() {
      if (!room.open || fullscreen() !== document.documentElement || !room.contains(document.activeElement)) return;
      const focus = document.activeElement;
      room.close();
      room.showModal();
      focus.focus({ preventScroll:true });
    }
    document.addEventListener(change, raiseRoom, { once:true });
    room.addEventListener('close', () => document.removeEventListener(change, raiseRoom), { once:true });
  }
}

function recordDrill(index, summary) {
  drills.set(index, summary);
  refreshPaper();
}

// Leave the panel dismissible on slow connections. A late module must
// never take focus back from a player who already closed the panel.
async function loadTools(label, load, launch) {
  const loading = element('p', 'Loading…');
  const panel = document.querySelector('#console');
  showPanel('Stargazer', label, loading);
  const tools = await load().catch(() => null);
  if (!panel.open || !loading.isConnected) return;
  if (!tools) {
    loading.setAttribute('role', 'alert');
    loading.textContent = 'Could not load ' + label + '. Check your connection and try again.';
    loading.after(button('Retry', () => loadTools(label, load, launch)));
    return;
  }
  launch(tools);
}

function practice(index, back, variation) {
  stopVoice();
  loadTools('Engineering drill', () => import('./drills.mjs'), ({ openDrill }) => {
    openDrill(index, { back, solved: summary => recordDrill(index, summary), variation });
  });
}

function openStation(id) {
  if (id === currentMission()?.station) return investigateMission();
  stopVoice();
  const station = stations[id];
  const known = recovered.has(id);
  const content = element('div');
  const actions = element('div', '', 'actions');
  content.append(element('p', known ? station.message : 'The station saved part of our flight log before the power cut.'));
  if (known) {
    if (station.date) content.append(element('p', station.date));
    const voice = element('button', 'Play voice');
    cueVoice(voice, 'record-' + id);
    actions.append(voice);
  } else {
    actions.append(button('Recover recording', () => {
      recovered.add(id);
      updateBridge();
      openStation(id);
    }, 'action'));
  }
  actions.append(button('Back to bridge', closePanel));
  content.append(actions);
  showPanel(station.name, known ? station.recording : 'Lost recording', content);
}

function koreanName(name) {
  const label = element('span', name);
  label.lang = 'ko';
  return label;
}

function logEntries(printing = false) {
  const content = element('div');
  const current = currentMission();
  if (!current) {
    const final = ending(voyagePlan(), recovered.size);
    if (!printing) content.append(element('h3', final.title));
    content.append(element('p', final.dialogue), element('p', final.reunion));
  }
  const voyage = element('p', 'For years, a star twelve light-years from Earth has dimmed in groups that count the prime numbers. Crews on the Moon built the Stargazer to find out who is counting. Captain Minho Ko (');
  voyage.append(koreanName('고민호'), ') and his daughter, astrophysicist Sophia Ko (',
    koreanName('고소피아'), '), lead the expedition.');
  content.append(element('h3', 'Research vessel Stargazer'), voyage,
    element('p', 'As software architect, you test the designs that keep all 24 of us alive and check every patch Kite writes.'));
  if (current) {
    content.append(element('p', current.recap));
    // An exercise whose handbook offers a drill offers it here too; the other drills are listed below.
    const drill = flow.content().handbook.variation?.drill;
    if (!printing && Number.isInteger(drill)) content.append(button('Practice this mission', () => practice(drill, showLog)));
  }
  content.append(element('h3', `Engineering log · ${deployed.length} of ${voyageLength()}`));
  if (current) content.append(element('p', `Current task — ${current.objective} at ${stations[current.station].name}.`));
  deployed.forEach(({ design, trace, verification }, index) => {
    const registration = exerciseForMission(index);
    const record = element(printing ? 'section' : 'details');
    const [decision] = design.review.decisions;
    const heading = text => element(printing ? 'h5' : 'strong', text);
    record.append(element(printing ? 'h4' : 'summary', registration.content.title),
      heading('Interview notes'), element('p', design.review.requirements[0].markdown),
      heading('Decision'), element('p', decision.choice),
      heading('Alternatives considered'), element('p', decision.alternatives),
      heading('Tradeoffs and risks'), element('p', decision.consequences),
      heading('Kite regression test'), element('p', verification.join('\n')),
      heading('Simulation results'), element('p', trace.join('\n')));
    if (flow.finished(registration.content.id)) record.append(...exerciseDebrief(heading, registration.content.id));
    content.append(record);
  });
  if (deployed.length && !printing && designTools) {
    content.append(designTools.projectDownload(deployed, deployed.map((_, index) => exerciseForMission(index).content.title)));
  }
  if (flow.voyage().sheet.length) content.append(element('h3', 'Ship’s quality sheet'), qualitySheetTable(flow.voyage().sheet));
  if (library.completed.size) {
    content.append(element('h3', 'Ship library · Checks passed'));
    for (const lesson of library.completed) {
      const note = element('p');
      note.append(element('strong', lesson.title + ' — '), lesson.takeaway);
      content.append(note);
    }
  }
  content.append(element('h3', `Engineering drills · ${drills.size} of ${missions.length}`));
  for (let index = 0; index < Math.min(missions.length, deployed.length + 1); index++) {
    const row = element('p');
    if (!printing) row.append(button(missions[index].lesson + ' drill', () => practice(index, showLog)));
    else row.append(element('strong', missions[index].lesson));
    row.append(' — ' + (drills.get(index) ?? 'Available for practice'));
    content.append(row);
  }
  if (drills.size === missions.length) {
    content.append(element('p', 'Private channel · ' + engineer.name), element('p', '“Kite asked me which of us gets the next watch. I told it to take notes. You’ve earned the chair.”'));
  }
  content.append(element('h3', `Lost recordings · ${recovered.size} of ${Object.keys(stations).length}`));
  if (recovered.size < Object.keys(stations).length) {
    content.append(element('p', document.querySelector('.stations').hidden
      ? 'Pin your first crew quote to open the bridge stations.'
      : 'Visit the other bridge stations to recover recordings from the Stargazer’s flight log.'));
  }
  for (const [id, station] of Object.entries(stations)) {
    const entry = element('p');
    entry.append(element(printing ? 'span' : 'strong', station.name), recovered.has(id) ? ' — ' + station.message : ' — Unrecovered');
    content.append(entry);
  }
  return content;
}

// An exercise's plans as committed, and how many questions were right at the first try: for the student, not a grade.
function exerciseDebrief(heading, id) {
  const { plans, firstTries, guide } = flow.debrief(id);
  const parts = [];
  if (plans.length) {
    const list = element('ol');
    list.append(...plans.map(plan => element('li', plan)));
    parts.push(heading(plans.length > 1 ? 'Your plans, in the order you committed them' : 'Your plan'), list);
  }
  if (firstTries.asked) parts.push(heading('Right at the first try'),
    element('p', `${firstTries.right} of the ${firstTries.asked} questions you answered. This count is for you, not a grade.`));
  if (guide.length) parts.push(heading('How you used Kite’s guide'), ...guide.map(line => element('p', line)));
  return parts;
}

// A short transfer problem. Students can compare their reasoning aloud without another written submission.
function scannerDebrief() {
  const part = element('section');
  const sample = element('details');
  sample.append(element('summary', 'Compare your reasoning'),
    element('p', 'Time each scan from capture until the display shows it. Check the longest wait during the pause against 200 ms. A scan can reach the log eventually while the display waits for the log to reply.'),
    element('p', 'Try one change. The log now has its own queue. If that queue fills and the sender must wait, where could a scan get stuck?'));
  part.append(element('h3', 'Two minutes on a new case'),
    element('p', 'A warehouse scanner sends each scan to a live display and an audit log. The display must update within 200 ms. The log must keep every scan. The log pauses for two seconds.'),
    element('p', 'The developer says, “All scans were saved, so we passed.” Before opening the example, say what you would measure and how the display could still fail. Trace one scan if you get stuck.'), sample);
  return part;
}

// In the debrief every check of the voyage comes back once more, right or wrong (design section 12).
function debriefCheckIns() {
  const items = dueCheckIns(flow.voyage(), DEBRIEF);
  const part = element('div', '', 'debrief-check-ins');
  if (!items.length) return part;
  renderCheckIns(part, {
    items, intro: 'Every check of the voyage once more, whether you answered it right before or not.',
    onAnswer: (lesson, index) => flow.answerCheckIn(lesson, DEBRIEF, index),
  });
  return part;
}

function showLog() {
  stopVoice();
  const log = logEntries();
  if (!currentMission()) log.prepend(scannerDebrief(), debriefCheckIns());
  const actions = element('div', '', 'actions');
  actions.append(button('Back to bridge', closePanel, 'action'));
  log.append(actions);
  showPanel('Stargazer', currentMission() ? 'Ship log' : 'Voyage debrief', log);
}

async function restart() {
  const confirmed = await window.SebookConfirmation.confirm({
    title: 'Restart voyage?',
    message: 'This clears all repairs, decisions, handbook cards, the quality sheet, library progress, drills and recordings from this voyage, including the progress saved in this browser.',
    confirmLabel: 'Restart',
  });
  if (!confirmed) return;
  deployed.length = 0;
  flow.reset();
  recovered.clear();
  drills.clear();
  library.reset();
  returnToBridge();
}

for (const control of stationButtons) {
  control.addEventListener('click', () => openStation(control.dataset.station));
}
investigate.addEventListener('click', investigateMission);
document.querySelector('#log').addEventListener('click', showLog);
for (const name of ['help', 'menu']) {
  document.getElementById(name).addEventListener('click', () => {
    stopVoice();
    showMenu(restart, investigateMission, replayIntro, stage, name === 'help' ? 'How to play' : 'Game menu',
      { pressed: () => flow.wholeStudio(), set: on => flow.setWholeStudio(on) },
      { available: () => flow.guideAvailable(), setting: () => flow.guideSetting(), set: value => flow.setGuideSetting(value) });
  });
}
document.querySelector('#console').addEventListener('cancel', stopVoice);
document.querySelector('#console form').addEventListener('submit', stopVoice);
connectSound(document.querySelector('#sound'));
const audioSettings = mountAudioSettings();
activateMotion();
for (const control of document.querySelectorAll('[data-music]')) musicControl(control);
const library = mountLibrary({
  recordDrill, refreshPaper,
  redirect: () => stage?.exercise?.redirectLibrary() ?? false,
});
const flow = createExerciseFlow({
  interviewCrew, finish,
  onProgress() {
    library.markPassed(lessonsCheckedIn(flow.voyage()));
    updateTask();
    refreshPaper();
  },
  onPlace: showPlace,
  onBridge() {
    showPlace(BRIDGE);
    updateTask();
    investigate.focus();
  },
  openLibrary: () => library.open(),
  openDrill: (index, variation) => practice(index, closePanel, variation),
});
// Exercises finished in an earlier visit are the first deployments, in play order; the bridge opens after them.
async function restoreFinished() {
  if (deployed.length) return;
  const done = [];
  for (const { content } of exercises) {
    if (content.missionIndex !== done.length || !flow.finished(content.id)) break;
    done.push(await flow.entry(content.id));
  }
  if (!done.length) return;
  deployed.push(...done);
  // A save from before the flow moved on keeps the last finished exercise open; move on now.
  if (flow.finished()) flow.advance();
  library.markPassed(lessonsCheckedIn(flow.voyage()));
  loadDesignTools();
  startStage();
}
const playFilm = storyFilm();
// The opening is a film as well, but no clip after an exercise.
const clipNamed = name => name !== 'opening' && Object.hasOwn(storyFilms, name ?? '');
let introHasMusic;
const playIntro = () => playFilm(storyFilms.opening, {
  covered: true,
  // This click also allows the voices and the music of the bridge.
  began() {
    enableVoices(true);
    introHasMusic = musicWanted();
    chooseMusic();
  },
  then({ ranOut }) {
    arriveFromFilm('your-watch');
    showPlace(BRIDGE, { step: true });
    // Whoever has seen the film to its end has just heard the order.
    updateBridge(!ranOut);
    openBridge(ranOut);
    // Whoever skips the film before it has begun has not asked for any sound.
    if (introHasMusic) playTheme();
    introHasMusic = undefined;
    return () => title.focus({ preventScroll: true });
  },
});
/** `?clip=all`: the opening and every story clip in the order of the voyage, one after the other. Then the bridge. */
const EVERY_FILM = 'all';
function screenEveryFilm([id, ...rest] = Object.keys(storyFilms), covered = true) {
  playFilm(storyFilms[id], {
    covered,
    // The first click also allows the voices of the bridge that follows the last film.
    began() { if (covered) enableVoices(true); },
    then() {
      if (rest.length) return () => screenEveryFilm(rest, false);
      showPlace(BRIDGE, { step: true });
      returnToBridge();
      return () => title.focus({ preventScroll: true });
    },
  });
}
function replayIntro() {
  closePanel();
  playIntro();
}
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
  if (place.mission && !(currentMission() && place.mission === flow.content().id)) return playIntro();
  stopVoice();
  if (place.mission) await flow.openAt(place);
  else title.focus({ preventScroll: true });
}
startStage();
begin(placeOf(location.search));
// Back from the bridge leads to the film before it, and Forward from there to the bridge again, which is the same as
// skipping the film. The game is saved, so any other place can open as from a link.
window.addEventListener('popstate', () => {
  const film = document.querySelector('#story-film');
  if (film?.open && placeOf(location.search)?.screen === 'bridge') film.querySelector('[data-film-skip]').click();
  else location.reload();
});

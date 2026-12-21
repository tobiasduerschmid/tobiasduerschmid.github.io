import { activateMotion, motionControl, interviewView, returnView } from './motion.mjs';
import { engineer, missions, stations, ending } from './voyage.mjs';
import { showPanel, closePanel, showMenu, element, button } from './console.mjs';
import { cinema } from './prologue.mjs';
import { prologue, passages } from './narrative.mjs';
import { musicControl, setUnderscore, interviewMusic } from './score.mjs';
import { mountAudioSettings } from './audio-settings.mjs';
import { connectSound, cueVoice, stopVoice, interviewVoices } from './sound.mjs';
import { createInterview } from './interviews.mjs';
import { mountLibrary } from './library.mjs';
import { createExerciseFlow, interviewLabels } from './exercise-flow.mjs';
import { qualitySheetTable } from './quality-sheet-view.mjs';

const deployed = [];
const drills = new Map();
const recovered = new Set();
const stationButtons = document.querySelectorAll('[data-station]');
const investigate = document.querySelector('#investigate');
const title = document.querySelector('#mission-title');
let stage;
let designTools;

function currentMission() {
  return missions[deployed.length];
}

function showReadings(status) {
  for (const [id, value] of Object.entries(status)) {
    const reading = document.getElementById(id);
    reading.textContent = value + '%';
    reading.parentElement.style.setProperty('--level', value + '%');
  }
}

function updateBridge(announce = false) {
  const mission = currentMission();
  const scene = mission ?? ending(deployed.at(-1).plan, recovered.size);
  document.querySelector('#bridge').classList.toggle('contact', mission?.station === 'command');
  document.querySelector('#bridge').classList.toggle('rescued', !mission);
  const count = number => String(number).padStart(2, '0');
  document.querySelector('#mission-number').textContent = mission
    ? `Mission ${count(deployed.length + 1)} / ${count(missions.length)}` : 'Voyage complete';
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
  cueVoice(document.querySelector('#transmission-audio'), scene.clip ?? 'bridge-' + deployed.length, announce);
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
  const { interview, step } = stage;
  investigate.querySelector('span').textContent = stage.label;
  // The exercise's Now line is a sentence; the missions' short status labels stay in capitals.
  next.classList.toggle('now-line', Boolean(stage.exercise));
  if (stage.exercise) {
    stations.hidden = !interview.pins.size && !interview.pinnedOnce;
    next.textContent = stage.exercise.nowLine().text;
    return;
  }
  const count = interview.scenario.goals.filter(goal => interview.covered(goal)).length;
  stations.hidden = !stage.index && !interview.pinnedOnce;
  if (step === 1) next.textContent = count ? 'One clue pinned' : 'Ask ' + currentMission().speaker.name.split(' ')[0] + ' first';
  if (step === 2) next.textContent = stage.guided ? 'Test your repair' : 'Both clues pinned';
  if (step === 3) next.textContent = 'Tests passed';
  if (step === 4) next.textContent = 'Check Kite’s patch';
}

function startStage() {
  stage?.workspace?.dispose();
  const index = deployed.length;
  // Exercise 1 is rebuilt as Dead Air; missions 2 to 4 keep their four-step flow.
  if (index === 0) {
    stage = { index, exercise: flow, label: 'Continue', resume: () => flow.open(), interview: flow.interview };
    return updateBridge(true);
  }
  stage = currentMission() && {
    index, plan: structuredClone(currentMission().initial), air: deployed[0]?.plan, airDesign: deployed[0]?.airDesign ?? deployed[0]?.design,
    interview: createInterview(index), rationale: {}, step: 1, label: 'Interview crew', resume: interviewCrew,
  };
  updateBridge(true);
}

function returnToBridge() {
  closePanel();
  startStage();
  title.focus();
}

function deploy(design, verification) {
  deployed.push({ plan: stage.plan, design, verification, trace: stage.trial.trace });
  closePanel();
  const beat = ['restored', 'decoded', 'inbound'][stage.index] ?? ending(stage.plan, recovered.size).clip;
  const shots = [passages[beat]];
  if (!currentMission() && recovered.size === Object.keys(stations).length) shots.push(passages.reunion);
  screenStory(shots, returnToBridge);
}

// Dead Air hands over its products as the first deployment, as `deploy` does for the later missions.
function finish(entry) {
  deployed.push(entry);
  loadDesignTools();
  closePanel();
  screenStory([passages.restored], returnToBridge);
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
  stage.resume();
}

function resumeAt(step, label, resume) {
  stage.step = step;
  stage.label = label;
  stage.resume = resume;
  updateTask();
}

function interviewCrew() {
  if (!stage.exercise) resumeAt(1, 'Interview crew', interviewCrew);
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
    if (stage.exercise) {
      stage.exercise.refresh();
      // The exercise room stays open beneath an interview started from Listen.
      if (!document.querySelector('#exercise-room').open) investigate.focus();
      return;
    }
    const session = stage.interview;
    if (session.scenario.goals.every(goal => session.covered(goal))) {
      resumeAt(2, stage.guided || stage.workspace ? 'Resume design' : 'Start design', openStudio);
    } else updateTask();
    investigate.focus();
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
      if (stage.exercise) stage.exercise.open();
      else openStudio();
    },
    ...(stage.exercise ? interviewLabels : {}),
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

function openStudio() {
  resumeAt(2, 'Resume design', openStudio);
  if (!designTools) {
    return loadTools('Mission design', () => import('./design-tools.mjs'), tools => {
      designTools = tools;
      openStudio();
    });
  }
  const { openTrial, evidencePanel, openDecision, patchReview } = designTools;
  closePanel();
  openTrial(currentMission(), stage, {
    practice: () => practice(stage.index, openStudio),
    interviews: interviewCrew, bridge: () => investigate.focus(),
    evidence: () => evidencePanel(stage.index, stage.interview),
    review: trial => {
      function record() {
        resumeAt(3, 'Resume decision', record);
        openDecision(stage, trial, { revise: openStudio, submit: design => {
          const review = patchReview(stage, design, { revise: record, deploy });
          resumeAt(4, 'Resume review', review);
          review();
        } });
      }
      record();
    },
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
    const final = ending(deployed.at(-1).plan, recovered.size);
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
    if (!printing) content.append(button('Practice this mission', () => practice(stage.index, showLog)));
  }
  content.append(element('h3', `Engineering log · ${deployed.length} of ${missions.length}`));
  if (current) content.append(element('p', `Current task — ${current.objective} at ${stations[current.station].name}.`));
  deployed.forEach(({ design, trace, verification }, index) => {
    const mission = missions[index];
    const record = element(printing ? 'section' : 'details');
    const [decision] = design.review.decisions;
    const heading = text => element(printing ? 'h5' : 'strong', text);
    const log = index === 1 && deployed[index].plan.communication === 'blocking'
      ? 'Sending the air and beacon jobs first left enough time for a blocking archive call. Test other arrival patterns before relying on that order.'
      : mission.log;
    record.append(element(printing ? 'h4' : 'summary', mission.lesson), element('p', log),
      heading('Interview notes'), element('p', design.review.requirements[0].markdown),
      heading('Decision'), element('p', decision.choice),
      heading('Alternatives considered'), element('p', decision.alternatives),
      heading('Tradeoffs and risks'), element('p', decision.consequences),
      heading('Kite regression test'), element('p', verification.join('\n')),
      heading('Simulation results'), element('p', trace.join('\n')));
    content.append(record);
  });
  if (deployed.length && !printing && designTools) content.append(designTools.projectDownload(deployed));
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
    if (!printing) row.append(button(missions[index].title + ' drill', () => practice(index, showLog)));
    else row.append(element('strong', missions[index].title));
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

function showLog() {
  stopVoice();
  const log = logEntries();
  const actions = element('div', '', 'actions');
  actions.append(button('Back to bridge', closePanel, 'action'));
  if (!currentMission()) {
    actions.append(button('Replay docking', () => {
      deployed.pop();
      returnToBridge();
    }));
  }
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
    showMenu(restart, investigateMission, replayIntro, stage, name === 'help' ? 'How to play' : 'Game menu');
  });
}
document.querySelector('#console').addEventListener('cancel', stopVoice);
document.querySelector('#console form').addEventListener('submit', stopVoice);
connectSound(document.querySelector('#sound'));
const audioSettings = mountAudioSettings();
activateMotion();
for (const control of document.querySelectorAll('[data-music]')) musicControl(control);
const library = mountLibrary({
  currentStage: () => stage, recordDrill, refreshPaper,
  redirect: () => stage?.exercise?.redirectLibrary() ?? false,
});
const flow = createExerciseFlow({
  interviewCrew, finish,
  onProgress() {
    updateTask();
    refreshPaper();
  },
  onBridge() {
    updateTask();
    investigate.focus();
  },
  openLibrary: () => library.open(),
  openDrill: (index, variation) => practice(index, closePanel, variation),
});
// A Dead Air finished in an earlier visit is the first deployment; the bridge opens at mission 2.
async function restoreDeadAir() {
  if (!flow.finished() || deployed.length) return;
  deployed.push(await flow.entry());
  loadDesignTools();
  startStage();
}
const screenStory = cinema();
const playIntro = () => screenStory(prologue, heardBriefing => {
  updateBridge(!heardBriefing);
  title.focus({ preventScroll: true });
});
function replayIntro() {
  closePanel();
  playIntro();
}
startStage();
restoreDeadAir();
playIntro();

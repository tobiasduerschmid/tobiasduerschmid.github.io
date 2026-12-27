import { showPanel, closePanel, showMenu, element, button } from './console.mjs';
import { currentMission, voyageEnding } from './bridge-story.mjs';
import { stations } from './voyage.mjs';
import { exercises } from './exercise-registry.mjs';
import { cueVoice, stopVoice } from './sound.mjs';
import { showPlace } from './voyage-address.mjs';

export const BRIDGE = { screen: 'bridge' };

function showReadings(status) {
  for (const [id, value] of Object.entries(status)) {
    const reading = document.getElementById(id);
    reading.textContent = value + '%';
    reading.parentElement.style.setProperty('--level', value + '%');
  }
}

export function mountBridge({ flow, log, shipLog, restart, replayIntro }) {
  const stationButtons = document.querySelectorAll('[data-station]');
  const investigate = document.querySelector('#investigate');
  const title = document.querySelector('#mission-title');
  let stage;

  function update(announce = false) {
    const mission = currentMission(flow);
    const index = mission ? flow.content().missionIndex : exercises.length;
    stage = mission && { index, exercise: flow, label: 'Continue', interview: flow.interview };
    const scene = mission ?? voyageEnding(log);
    document.querySelector('#bridge').classList.toggle('contact', mission?.station === 'command');
    document.querySelector('#bridge').classList.toggle('rescued', !mission);
    // Her launch is what the clip after the first exercise shows.
    document.querySelector('#bridge').classList.toggle('probed', index > 0);
    const count = number => String(number).padStart(2, '0');
    document.querySelector('#mission-number').textContent = mission
      ? `Mission ${count(index + 1)} / ${count(exercises.length)}` : 'Voyage complete';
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
    shipLog.refreshPaper();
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

  function returnToBridge(announce = true) {
    closePanel();
    update(announce);
    showPlace(BRIDGE);
    title.focus();
  }

  function leaveExercise() {
    showPlace(BRIDGE);
    updateTask();
    investigate.focus();
  }

  function investigateMission() {
    if (!currentMission(flow)) return shipLog.showLog();
    stopVoice();
    flow.open();
  }

  function openStation(id) {
    if (id === currentMission(flow)?.station) return investigateMission();
    stopVoice();
    const station = stations[id];
    const known = log.recovered.has(id);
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
        log.recovered.add(id);
        update();
        openStation(id);
      }, 'action'));
    }
    actions.append(button('Back to bridge', closePanel));
    content.append(actions);
    showPanel(station.name, known ? station.recording : 'Lost recording', content);
  }

  for (const control of stationButtons) {
    control.addEventListener('click', () => openStation(control.dataset.station));
  }
  investigate.addEventListener('click', investigateMission);
  document.querySelector('#log').addEventListener('click', shipLog.showLog);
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

  return { update, updateTask, leaveExercise, returnToBridge, focusTitle: options => title.focus(options) };
}

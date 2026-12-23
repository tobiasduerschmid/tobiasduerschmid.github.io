/**
 * The parts of an exercise that need the simulation engine and Architecture Studio: the exercise room with its
 * five step views, the handbook and the quality sheet. exercise-flow.mjs loads this module, with the exercise's
 * entry, the first time the student opens the room, so the bridge and the library start without them.
 *
 * Every step view receives the entry (`ctx.entry`) and the crew interview it extends (`ctx.scenario`) besides
 * the content (`ctx.exercise`), so no step view imports an exercise. The workspace also gives the views:
 * - `ctx.preface.render(container)`: Listen's check-ins and decisions called in, above the card;
 * - `ctx.moment(name)`: a named moment ('plan-committed', 'studio-run', or the exercise's own), which brings back
 *   the console parts the exercise reveals then. 'step-open:<step>' and 'task-done:<id>' are raised here;
 * - `ctx.attachStudio(api)` and `ctx.studioMission()`: the Studio frame's handle and the parts it opens with
 *   (studio-console.mjs, which is unavailable until the Studio's mission mode is merged).
 * Kite's line for a reveal goes to the coach panel (kite-reveal.mjs) while the Studio is on screen; a reveal at a
 * moment without it is recorded, and its line waits on the handbook's page "The console".
 *
 * An exercise with `places` (place-model.mjs) is played as places on the ship: every step mounts the place view
 * (place-view.mjs), the rail names the places, and the views get what place-services.mjs gives them. Its console is a
 * thing of the software bay, where Kite's line for a reveal waits until the console is open. A plan committed there
 * raises 'plan-committed' as the count of plans grows.
 */
import { mountExerciseRoom } from './exercise-room.mjs';
import { mountHandbook } from './handbook.mjs';
import { mountQualitySheet } from './quality-sheet-view.mjs';
import { renderListen } from './step-listen.mjs';
import { renderDiagnose } from './step-diagnose.mjs';
import { renderDesign } from './step-design.mjs';
import { renderDecide } from './step-decide.mjs';
import { renderGuard } from './step-guard.mjs';
import { loadEntries } from './exercise-registry.mjs';
import { openStep, stepStates } from './exercise-loop.mjs';
import { consoleItems, doneTasks, openTask, passedReveals, revealedParts, revealsAt, revealStyle, visibleParts } from './scaffold.mjs';
import { createStudioConsole, studioMission } from './studio-console.mjs';
import { mountKiteChannel } from './kite-reveal.mjs';
import { renderConsolePage } from './console-page.mjs';
import { askerOf, dueCheckIns } from './check-ins.mjs';
import { calledInAt } from './called-in.mjs';
import { renderCheckIns } from './check-in-view.mjs';
import { renderCalledIn } from './called-in-view.mjs';
import { mountGuide, registerPicture } from './guide-view.mjs';
import { findTarget } from './guide-targets.mjs';
import { topicOf } from './library-dialogue.mjs';
import { placeViews } from './place-view.mjs';
import { createPlaceServices } from './place-services.mjs';
import { loadConceptPictures, registerConceptPictures } from './concept-picture.mjs';

// The concept pictures Kite's backgrounds show, registered once per page (concept-picture.mjs).
let picturesLoaded = null;
function loadPictures() {
  picturesLoaded ??= loadConceptPictures().then(pictures => registerConceptPictures(registerPicture, pictures), () => {});
  return picturesLoaded;
}

export function mountWorkspace({
  entry, contents, scenario, getState, change, refresh, interview, session, complete, onBridge, openLibrary, openDrill,
  console: consoleRecord, preface: prefaceRecord, guide: guideRecord,
}) {
  const { content } = entry;
  const lifetime = new AbortController();
  let studioConsole = createStudioConsole(null);
  let pendingHighlight = null;
  const voyage = () => getState().voyage;

  // ---------------------------------------------------------------- The console's reveals
  function pointAt(partId, text) {
    if (studioConsole.available) return studioConsole.highlight(partId, text);
    pendingHighlight = { partId, text };
    // Until mission mode, the nearest thing to pointing at a part is bringing the Studio frame into view.
    const frame = room.studioArea.querySelector('.exercise-frame:not([hidden]) iframe');
    frame?.scrollIntoView({ block: 'nearest' });
    return Promise.resolve('unavailable');
  }

  function moment(name) {
    for (const reveal of revealsAt(content, name, voyage().console)) {
      const parts = revealedParts(reveal, voyage().console.revealed);
      consoleRecord.reveal(reveal);
      studioConsole.reveal(parts);
      const options = { style: revealStyle(reveal, voyage().console), studioConsole };
      if (places) places.reveal(reveal, options);
      else if (!room.studioArea.hidden) kite.show(reveal, options);
    }
  }

  let done = doneTasks(content, getState().products, getState().view);
  let opened = null;
  const planCount = () => (getState().products.design.plans ?? []).length;
  let plansKnown = planCount();
  function noticeProgress() {
    const now = doneTasks(content, getState().products, getState().view);
    // In a place the plan is told in a talk, which raises no moment of its own: a new plan is the moment.
    if (places && planCount() > plansKnown) moment('plan-committed');
    plansKnown = planCount();
    for (const id of now) if (!done.has(id)) moment('task-done:' + id);
    done = now;
    places?.update();
    guide?.update();
    // A Design task opening is a moment too (`task-open:<id>`), raised while Design is the open step.
    const open = room.shownStep() === 'design' ? openTask(content, getState().products, getState().view) : null;
    if (open && open !== opened) moment('task-open:' + open);
    opened = open;
  }

  function detachStudio() {
    studioConsole = createStudioConsole(null);
  }

  function attachStudio(api) {
    studioConsole = createStudioConsole(api);
    // The frame takes input now, which may open Kite's next introduction.
    queueMicrotask(() => guide?.update());
    if (studioConsole.available && pendingHighlight) {
      const { partId, text } = pendingHighlight;
      pendingHighlight = null;
      studioConsole.highlight(partId, text);
    }
  }

  // ---------------------------------------------------------------- Listen's preface
  function renderPreface(container) {
    const place = content.id;
    const checks = dueCheckIns(voyage(), place);
    if (checks.length) {
      renderCheckIns(container, {
        items: checks, asker: askerOf(content), framing: content.checkIns?.framing,
        onAnswer: (lesson, index) => prefaceRecord.answerCheckIn(lesson, place, index),
      });
    }
    // Earlier decisions are measured with their own exercises' entries, loaded when they are called in.
    const calledIn = contents.some(item => voyage().finished.includes(item.id) &&
      (item.calledIn ?? []).some(called => called.at === content.number));
    if (!calledIn) return;
    const slot = document.createElement('div');
    container.append(slot);
    loadEntries().then(entries => {
      const items = calledInAt(voyage(), content.number, entries);
      if (!items.length || !slot.isConnected) return;
      renderCalledIn(slot, {
        items, seen: voyage().calledIn[place]?.seen ?? [], onSeen: item => prefaceRecord.markCalledIn(item),
      });
    });
  }

  // ---------------------------------------------------------------- The handbook's console page
  function renderConsole(container) {
    renderConsolePage(container, {
      items: consoleItems(contents, content, voyage().console),
      onShowAgain(partId) {
        consoleRecord.showAgain(partId);
        handbook.close();
        const { products, view } = getState();
        const design = stepStates(content, products, view).find(step => step.id === 'design');
        if (design.state !== 'locked' && room.shownStep() !== 'design') room.open('design');
        else if (design.state !== 'locked') room.open();
        // In the software bay the console is a thing to open; its panel then holds the Studio.
        if (places && design.state !== 'locked') findTarget(document.querySelector('#exercise-room'), 'console')?.click();
        const kite = consoleItems(contents, content, voyage().console).find(item => item.partId === partId)?.kite ?? '';
        pointAt(partId, kite);
      },
    });
  }

  const handbook = mountHandbook({
    getVoyage: voyage, getExercise: () => content, getExercises: () => contents, onChange: refresh, openLibrary, openDrill,
    renderConsole, signal: lifetime.signal,
    // Every step done is finished for the handbook, before the student continues to the bridge.
    isFinished: item => voyage().finished.includes(item.id) ||
      (item.id === content.id && openStep(content, getState().products, getState().view) === 'finished'),
  });
  const sheet = mountQualitySheet({ getVoyage: voyage, signal: lifetime.signal });
  // The parts this exercise will reveal decide whether mission mode can show it part by part (studio-console.mjs).
  function missionNow() {
    // A voyage saved before its reveals were recorded gets the parts whose moment has passed, without Kite's line.
    const { products, view } = getState();
    for (const reveal of passedReveals(content, products, view, voyage().console, room.shownStep())) consoleRecord.reveal(reveal);
    return studioMission(visibleParts(contents, content, voyage().console),
      { upcoming: (content.console?.reveals ?? []).flatMap(reveal => reveal.parts) });
  }
  const places = content.places ? createPlaceServices({
    exercise: content, entry, scenario, getState, change, refresh, session, guide: content.guide ?? null, signal: lifetime.signal,
    studio: {
      mission: missionNow, attach: attachStudio, detach: detachStudio, moment,
      showMe(reveal) {
        consoleRecord.showMe(reveal.task);
        pointAt(reveal.highlight, reveal.kite);
      },
      highlight: partId => studioConsole.highlight(partId),
    },
  }) : null;
  const room = mountExerciseRoom({
    exercise: content, getState,
    views: content.places ? placeViews(content)
      : { listen: renderListen, diagnose: renderDiagnose, design: renderDesign, decide: renderDecide, guard: renderGuard },
    labels: Object.fromEntries((content.places ?? []).map(place => [place.step, place.name])),
    services: {
      entry, scenario, change, handbook, interview, openSheet: sheet.open,
      preface: { render: renderPreface },
      moment, attachStudio,
      studioMission: missionNow,
      ...places?.services,
    },
    onBridge: reason => reason === 'finished' ? complete() : onBridge(),
    onHandbook: () => handbook.open(),
    onSheet: () => sheet.open(),
    onShown(stepId) {
      kite.clear();
      guide?.stepShown(stepId);
      moment('step-open:' + stepId);
      opened = null;
      noticeProgress();
    },
    signal: lifetime.signal,
  });
  const kite = mountKiteChannel(room.coach, {
    onShowMe(reveal) {
      consoleRecord.showMe(reveal.task);
      pointAt(reveal.highlight, reveal.kite);
    },
  });

  // Kite's guide beside the step, for an exercise that has one (guide-view.mjs). The Studio's events reach it and the
  // mission-mode wrapper through the frame's `studio-event` (exercise-studio.mjs).
  // In places, "Where are we?" sits beside the objective, so the panel keeps only its backgrounds so far.
  const guide = content.guide && guideRecord ? mountGuide(document.querySelector('#exercise-room'), {
    content, getState, record: guideRecord.record, change: guideRecord.change, handbook, topicOf,
    studioConsole: () => studioConsole, shownStep: () => room.shownStep(), ownWhere: !content.places,
  }) : null;
  if (guide) loadPictures();
  room.studioArea.addEventListener('studio-event', event => {
    studioConsole.emit(event.detail);
    guide?.studioEvent(event.detail);
  }, { signal: lifetime.signal });

  return {
    guide,
    // The whole-Studio toggle is in the game menu, which opens from the bridge: the next Design step mounts the
    // Studio with what it then says.
    room, handbook, noticeProgress,
    dispose() {
      room.close();
      kite.remove();
      guide?.dispose();
      lifetime.abort();
    },
  };
}

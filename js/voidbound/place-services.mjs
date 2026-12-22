/**
 * What the exercise room gives the place views and the ship's panels of an exercise played as places (place-view.mjs,
 * js/voidbound/panels/): the crew interview a talk asks, the clips of recorded lines, "Where are we?", the design
 * console with Kite's lines for what comes back on it, the air instrument, the notebook, and `applyDesign`, through
 * which the controller rack changes the design (design-session.mjs).
 *
 * createPlaceServices({ exercise, entry, scenario, getState, change, refresh, session, guide, studio, signal })
 *   → { services, reveal(reveal, { style, studioConsole }), update() }
 * - `services` is spread into every view's ctx by the room.
 * - `studio` is the workspace's hold on the Studio frame: `{ mission(), attach(api), detach(), moment(name), showMe(reveal),
 *   highlight(partId) }`.
 * - `reveal` shows Kite's line for a console part that came back, in the console's panel while it is open; otherwise
 *   the line waits there for the next time the console opens in this visit.
 */
import { element, button } from './console.mjs';
import { mountExerciseStudio } from './exercise-studio.mjs';
import { mountKiteChannel } from './kite-reveal.mjs';
import { mountNotebook } from './notebook-view.mjs';
import { notebookPages } from './notebook.mjs';
import { createDesignSession } from './design-session.mjs';
import { problemNow, settingOf } from './guide.mjs';

export function createPlaceServices({ exercise, entry, scenario, getState, change, refresh, session, guide, studio, signal }) {
  const products = () => getState().products;
  const design = createDesignSession({ exercise, entry, getState, change, refresh });
  const stimuli = exercise.stimuli.filter(stimulus => !stimulus.further);
  let consoleView = null;
  let waiting = null;

  // ---------------------------------------------------------------- Recorded lines
  /** The clip of a crew line: a person's opening ('intro') or a turn, unless it is new and shown as text only. */
  function recorded(lineId, speaker) {
    const person = scenario.stakeholders.find(item => item.id === speaker);
    if (lineId === 'intro') return person && !person.unrecorded ? 'intro-' + exercise.missionIndex + '-' + person.id : null;
    const turn = scenario.stakeholders.flatMap(item => item.turns).find(item => item.id === lineId);
    return turn && !turn.unrecorded && !person?.unrecorded ? turn.id : null;
  }

  /** Recognises and measures the design on screen once, as the Design step did on arrival, so the rack, the console
   * and Kite know which design the student starts from. */
  function assessOnce() {
    if (!products().design.optionId) design.assess(design.current());
  }

  // ---------------------------------------------------------------- The air instrument
  function mountInstrument(container) {
    assessOnce();
    const wrap = element('div', '', 'place-instrument');
    const cuts = element('div', '', 'instrument-cuts');
    cuts.setAttribute('role', 'group');
    cuts.setAttribute('aria-label', exercise.words?.stimulusGroupLabel ?? 'Stimulus to run');
    const keys = stimuli.map(stimulus => {
      const key = button(stimulus.label, () => design.setStimulus(stimulus.id));
      key.dataset.stimulusId = stimulus.id;
      return key;
    });
    cuts.append(...keys);
    const display = element('div', '', 'place-instrument-display');
    const instrument = entry.instrument.mount(display);
    wrap.append(cuts, display);
    container.append(wrap);
    let drawn = '';
    function update() {
      const model = products().design.model ?? entry.design.startingDesign();
      for (const key of keys) key.setAttribute('aria-pressed', String(key.dataset.stimulusId === design.stimulusId()));
      const known = Boolean(entry.design.recognise(model).optionId);
      display.hidden = !known;
      const key = JSON.stringify([model, design.stimulusId()]);
      if (!known || key === drawn) return;
      drawn = key;
      instrument.show(entry.instrument.readout(entry.measuring.measure(model, { stimulusId: design.stimulusId() }), model));
    }
    update();
    return { update, dispose: () => wrap.remove() };
  }

  // ---------------------------------------------------------------- The design console
  function mountConsole(container) {
    assessOnce();
    const wrap = element('div', '', 'place-console');
    const channel = mountKiteChannel(wrap, { onShowMe: reveal => studio.showMe(reveal) });
    const fixed = element('div', '', 'design-fixed-part');
    const fixedText = element('p');
    fixedText.setAttribute('role', 'status');
    const fixedMessage = element('p');
    const restore = button('Restore my last recognised design', () => {
      fixedMessage.textContent = design.restore() ? '' : 'Apply or discard your edits in Studio first, then restore.';
    });
    fixed.append(fixedText, fixedMessage, restore);
    const frame = element('div', '', 'exercise-frame');
    wrap.append(channel.element, fixed, frame);
    container.append(wrap);

    const committed = () => (products().design.plans ?? []).length > 0;
    let shown = null;
    const handle = mountExerciseStudio(frame, {
      design: design.current(),
      mission: studio.mission(),
      onConnect(api) {
        studio.attach(api);
        // A line shown before the Studio had loaded points at its part now.
        if (shown?.style === 'highlight') studio.highlight(shown.reveal.highlight);
      },
      onApplied: model => design.assess(model),
      onReport(model) {
        queueMicrotask(() => studio.moment('studio-run'));
        if (!committed() || !entry.design.recognise(model).optionId) return null;
        // A run in the Studio cuts each of the card's stimuli on the design in front of the student.
        queueMicrotask(() => design.noteRuns(stimuli.map(stimulus => stimulus.id)));
        return entry.measuring.meetsCard(entry.measuring.measureAll(model));
      },
    });
    if (exercise.studio?.startView) handle.openView(exercise.studio.startView);
    design.attach(handle);
    consoleView = {
      show(reveal, options) {
        shown = { reveal, style: options.style };
        return channel.show(reveal, options);
      },
    };
    if (waiting) {
      const { reveal, options } = waiting;
      waiting = null;
      consoleView.show(reveal, options);
    }
    function update() {
      handle.setLocked(!committed());
      const part = design.fixedPart();
      fixed.hidden = !part;
      fixedText.textContent = part ?? '';
    }
    update();
    return {
      update,
      dispose() {
        consoleView = null;
        design.detach();
        handle.dispose();
        studio.detach();
        wrap.remove();
      },
    };
  }

  // ---------------------------------------------------------------- The notebook
  // The Concepts page prints each picture's description, not its still: a still is a frame of the stage page, which
  // loads only when its page is shown, so a printout could come out blank (plan decision D6).
  const notebook = mountNotebook({
    getPages: () => notebookPages(exercise, entry, products(), getState().view, getState().voyage),
    signal,
  });

  const services = {
    get session() { return session(); },
    talked: () => refresh(),
    recorded,
    whereAreWe: () => (guide ? problemNow(guide, products(), getState().view) : null),
    guideShown: () => Boolean(guide) && settingOf(getState().voyage.guide, exercise) !== 'off',
    mountConsole,
    mountInstrument,
    notebook,
    applyDesign: model => design.use(model),
  };

  return {
    services,
    reveal(reveal, options) {
      if (consoleView) return consoleView.show(reveal, options);
      waiting = { reveal, options };
      return Promise.resolve('waiting');
    },
    update: () => notebook.update(),
  };
}

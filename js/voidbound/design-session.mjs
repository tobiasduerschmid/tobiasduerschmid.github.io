/**
 * The design the student is changing in an exercise played as places: every design the controller rack or the design
 * console applies is recognised as a named option, measured against each of the card's stimuli and saved, as the
 * Design step does (step-design.mjs). A design that changes a part the exercise holds fixed is not measured; the
 * session keeps the last recognised one to offer back. A stimulus the air instrument shows for a recognised design,
 * once a plan is committed, is a run the student made (`products.design.runs`), which Decide's evidence question
 * offers.
 *
 * createDesignSession({ exercise, entry, getState, change, refresh }) → {
 *   current(), fixedPart(), stimulusId(), setStimulus(id), noteRuns(stimulusIds),
 *   attach(studio), detach(), use(model), assess(model), restore() → boolean }
 * `studio` is the open Studio frame's handle (exercise-studio.mjs); `use` applies a design to it and assesses it.
 */
export function createDesignSession({ exercise, entry, getState, change, refresh }) {
  const saved = () => getState().products.design;
  const stimuli = exercise.stimuli.filter(stimulus => !stimulus.further);
  let current = saved().model ?? entry.design.startingDesign();
  let lastRecognised = current;
  let fixedPart = null;
  let stimulusId = stimuli[0].id;
  let studio = null;

  const ranAlready = (all, run) => (all.design.runs ?? []).some(item => item.optionId === run.optionId && item.stimulusId === run.stimulusId);
  function addRuns(all, ids) {
    const { optionId } = all.design;
    if (!optionId || !all.design.plans?.length) return;
    for (const id of ids) {
      const run = { optionId, stimulusId: id };
      if (!ranAlready(all, run)) all.design.runs = [...(all.design.runs ?? []), run];
    }
  }

  // Recognise, then measure, then save: the rack, the instrument and Kite read what this leaves behind.
  function assess(model) {
    current = model;
    const recognition = entry.design.recognise(model);
    const fixedBefore = fixedPart;
    fixedPart = recognition.fixedPart ?? null;
    if (!recognition.optionId) return fixedBefore === fixedPart ? undefined : refresh();
    lastRecognised = model;
    const measurements = entry.measuring.measureAll(model);
    const next = {
      optionId: recognition.optionId, meetsCard: entry.measuring.meetsCard(measurements), controls: entry.design.controlValues(model),
    };
    const was = saved();
    const changed = next.optionId !== was.optionId || next.meetsCard !== was.meetsCard
      || JSON.stringify(next.controls) !== JSON.stringify(was.controls) || JSON.stringify(model) !== JSON.stringify(was.model);
    if (!changed && fixedBefore === fixedPart) return undefined;
    return change(all => {
      Object.assign(all.design, next);
      // Only a recognised design is kept, so a reload never reopens a design the exercise cannot measure.
      all.design.model = structuredClone(model);
      addRuns(all, [stimulusId]);
    });
  }

  return {
    current: () => current,
    fixedPart: () => fixedPart,
    stimulusId: () => stimulusId,
    setStimulus(id) {
      stimulusId = id;
      change(all => addRuns(all, [id]));
    },
    /** Records runs of the saved design against `ids`, as a run in the Studio cuts each of the card's stimuli. */
    noteRuns: ids => change(all => addRuns(all, ids)),
    attach(handle) { studio = handle; },
    detach() { studio = null; },
    use(model) {
      studio?.apply(model);
      assess(model);
    },
    assess,
    /** Puts the last recognised design back in the frame; false while the Studio holds unapplied edits. */
    restore() {
      if (studio && !studio.apply(lastRecognised)) return false;
      assess(lastRecognised);
      return true;
    },
  };
}

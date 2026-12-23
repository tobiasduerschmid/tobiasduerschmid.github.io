/**
 * An exercise page's side of the editor: the exercise a page carries, its saved session, and the host its panel talks
 * to. The rules themselves are pure modules (exercise-spec, -given, -offer, -tests, -progress, -storage); this module
 * joins them to the editor through the seam `mountStudio` hands over (`exerciseSeam()` in editor.mjs).
 *
 * The host owns the student's progress. The panel (editor-exercise.mjs) renders from the public form of the exercise
 * and from the progress, and asks the host for every change, so that what is done, what is locked and what is saved are
 * decided in one place.
 */
import { exerciseEngine } from './exercise-engine.mjs';
import { ensure } from './exercise-error.mjs';
import {
  atStep, finishedProgress, lockReason, readProgress, startProgress, unlockedThrough, withComparison, withPrediction,
  withQuiz, withRun, withSelfCheck, withStaleTests, withTests, withWritten,
} from './exercise-progress.mjs';
import { checkExercise, exercisePublic, exerciseStepIndex, forInstructor } from './exercise-spec.mjs';
import { decodeEntry, encodeEntry, exerciseKey } from './exercise-storage.mjs';
import { givenNames, isGivenField, keepsRecord } from './exercise-given.mjs';
import { offeredChoices, offeredCreations, offeredTools } from './exercise-offer.mjs';
import { designRefusal, listedRows, runStepTests, testSummary } from './exercise-tests.mjs';
import { parseProject, printProjectDsl, projectOf, suggestName } from './project-versions.mjs';
import { studioViewOf } from './tour-host.mjs';

/**
 * The exercise of an exercise page: `null` on any other page, else `{ exercise }`, or `{ fault }` with the sentence
 * that says what is wrong with the page's exercise file. `?instructor-mode=true` gives the exercise as an instructor
 * meets it. `root` is the Studio's root element; `search` is the address's query.
 */
export function readPageExercise(root, search = globalThis.location?.search ?? '') {
  const id = root.dataset.studioExercise;
  if (!id) return null;
  try {
    const raw = JSON.parse(root.querySelector('[data-studio-exercise-data]').textContent);
    ensure(raw?.id === id, 'id', `The page names the exercise "${id}", and its file says "${raw?.id}".`);
    const exercise = checkExercise(raw, exerciseEngine);
    const instructor = new URLSearchParams(search).get('instructor-mode') === 'true';
    return { exercise: instructor ? forInstructor(exercise) : exercise };
  } catch (error) {
    return { fault: error instanceof Error ? error.message : 'The exercise could not be read.' };
  }
}

/** The sentence that refuses a design on this exercise's page, or '': the editor's commit step asks it for every edit. */
export const exerciseRefusalFor = exercise => design => designRefusal(exercise, design, exerciseEngine);

/**
 * What the Studio's own interface asks of an exercise, so that a part that is off is in no parts box, choice list or
 * menu, and Properties can mark what is given. `place` is the segments of a given path: `[list, id]`, or with a field.
 */
export function exerciseRulesFor(exercise) {
  const { offer, given } = exercise;
  const start = exercise.start.design;
  return {
    offeredTools: (palette, design) => offeredTools(offer, palette, design),
    offeredChoices: (choices, design) => offeredChoices(offer, choices, design),
    offeredCreations: (choices, design) => offeredCreations(offer, choices, design),
    offersTactic: id => offer.tactic(id),
    offersWatchdogs: offer.componentKind('ping-echo-watchdog') || offer.componentKind('heartbeat-watchdog'),
    givenNames: place => givenNames(given, start, place),
    isGiven: place => isGivenField(given, start, place),
    keeps: place => keepsRecord(given, start, place),
  };
}

const sessionWords = {
  saved: 'Exercise saved in this browser.',
  restored: 'Exercise restored from this browser.',
  unreadable: 'The saved exercise could not be opened. The given design is open.',
  changedElsewhere: 'The saved exercise changed in another tab. Download DSL to keep the design in this tab.',
  unsavable: 'This exercise could not be saved in your browser. Download DSL to keep a copy of your design.',
  unfit: 'Your saved design does not fit this exercise as it is now, so the given design is open. Your answers are kept.',
  outdated: 'This exercise has changed since you last worked on it, so it starts again from the given design with its first step.',
};

/**
 * The saved session of an exercise, in the form the editor reads and writes a draft with (`studioSession` in
 * editor.mjs): one browser entry that holds the student's project and their progress. It never opens a design the
 * exercise would refuse: the given design opens instead, and the earlier design stays at hand to download (`earlier`).
 */
export function exerciseSession(exercise) {
  const refuses = exerciseRefusalFor(exercise);
  const givenProject = () => projectOf(structuredClone(exercise.start.design));
  let progress = startProgress();
  let earlier = null;
  return {
    key: exerciseKey(exercise.id),
    words: sessionWords,
    fallback: givenProject,
    /** The project a stored entry holds, as `{ project, notice? }`; throws when the entry cannot be read. */
    decode(stored) {
      const entry = decodeEntry(stored);
      let project;
      try {
        project = entry && parseProject(entry.project);
      } catch {
        project = null;
      }
      // An entry of another version of the exercise file is not continued: its author raised the version because
      // saved work no longer fits, which no check of the design can know of a step or a test that changed.
      if (entry && entry.version !== exercise.version) {
        earlier = entry.project;
        progress = startProgress();
        return { project: givenProject(), notice: sessionWords.outdated };
      }
      // The answers of an entry are kept even when its design text cannot be read.
      if (entry) progress = readProgress(entry.progress, exercise);
      if (!project) {
        earlier = entry?.project ?? stored;
        throw new Error(sessionWords.unreadable);
      }
      if (project.versions.some(version => refuses(version.design))) {
        earlier = entry.project;
        return { project: givenProject(), notice: sessionWords.unfit };
      }
      return { project };
    },
    encode: project => encodeEntry({ version: exercise.version, project: printProjectDsl(project), progress }),
    progress: () => progress,
    setProgress(next) { progress = next; },
    /** The text of a saved design this page could not open, for the student to download; null when there is none. */
    earlier: () => earlier,
  };
}

/** A session that keeps progress for the page's lifetime only, as an instructor's page does. */
export function memorySession() {
  let progress = startProgress();
  return { progress: () => progress, setProgress(next) { progress = next; }, earlier: () => null };
}

const resetRequests = {
  given: {
    title: 'Put the given design back?',
    message: 'Your design and every version of it are replaced by the given design. Your answers and the tests you passed are kept. Download DSL first if you want a copy of your design.',
    confirmLabel: 'Put the given design back',
  },
  over: {
    title: 'Start the exercise over?',
    message: 'Your design, every version of it, your answers and the tests you passed are removed, and the exercise starts at its first step. Download DSL first if you want a copy of your design.',
    confirmLabel: 'Start over',
  },
};

/**
 * The host of an exercise's panel. `seam` is the editor's (`exerciseSeam()`), `session` holds the progress
 * (`exerciseSession` or `memorySession`), `confirm(request)` asks the student and resolves to their answer, and
 * `runDesigns` runs designs in the simulator (exercise-runner.mjs).
 */
export function createExerciseHost(seam, exercise, { session, confirm, runDesigns }) {
  const shown = exercisePublic(exercise);
  const stepOf = key => exercise.steps[exerciseStepIndex(exercise, key)];
  // The rows of each step's last test run on this page, with their measures and hints; a reload keeps verdicts only.
  const lastRows = new Map();
  let listener = () => {};
  let testedAt = seam.revision();
  let testing = false;

  function update(next) {
    session.setProgress(next);
    seam.save();
    listener();
  }

  // A change of the design marks the last test runs as from an earlier design; any other change of the Studio (another
  // view opened) is passed on as it is, so the panel can show which of the step's views is open.
  seam.onChange(() => {
    if (seam.revision() === testedAt) return listener();
    testedAt = seam.revision();
    const progress = session.progress();
    if (Object.values(progress.tests).some(tests => !tests.stale)) update(withStaleTests(progress));
    else listener();
  });

  // A prediction is resolved by the first results that come after it was locked in. What waits is read from the saved
  // progress (a prediction without its run), so a reload or a reset of the design leaves it waiting.
  seam.onEvidence(() => {
    if (seam.runState() !== 'current') return;
    const progress = session.progress();
    const waiting = Object.keys(progress.predictions).filter(key => progress.ran[key] !== true);
    if (waiting.length) update(waiting.reduce(withRun, progress));
  });

  /** The rows of a saved test run: the step's tests with the saved verdicts, without measures or hints. */
  function savedRows(step, saved) {
    return step.tests.flatMap((entry, index) => (saved.rows[index]?.id !== entry.id ? [] : [{
      id: entry.id, kind: entry.kind, show: entry.show, ...(entry.scenario && { scenario: entry.scenario }),
      status: saved.rows[index].status, hints: [],
    }]));
  }

  async function reset(kind, cleared) {
    if (!await confirm(resetRequests[kind])) return false;
    if (!seam.replaceProject(projectOf(structuredClone(exercise.start.design)))) return false;
    lastRows.clear();
    update(cleared(session.progress()));
    return true;
  }

  return {
    /** The exercise as the panel may show it (`exercisePublic`). */
    exercise: shown,
    instructor: exercise.instructor,
    progress: () => session.progress(),
    /** `heard` is called after every change of the progress. */
    onUpdate(heard) { listener = heard; },

    unlockedThrough: () => unlockedThrough(exercise, session.progress()),
    /** Why the step after the step at `index` is locked, as a sentence; '' when it is open. */
    lockReason: index => lockReason(exercise, session.progress(), exercise.steps[index]),
    /** Open the step at `index` when it is unlocked; says whether it opened. */
    open(index) {
      if (!Number.isInteger(index) || index < 0 || index > unlockedThrough(exercise, session.progress())) return false;
      update(atStep(session.progress(), index));
      return true;
    },
    finish() { update(finishedProgress(session.progress())); },

    lockPrediction(key, index) {
      if (session.progress().predictions[key] !== undefined) return;
      update(withPrediction(session.progress(), key, index));
    },
    write(key, text) { update(withWritten(session.progress(), key, text)); },
    compare(key) { update(withComparison(session.progress(), key)); },
    selfCheck(key, index, on) { update(withSelfCheck(session.progress(), key, index, on)); },
    passQuiz(key) { if (!session.progress().quizzes.includes(key)) update(withQuiz(session.progress(), key)); },

    /**
     * Test the step `key` on the open design. Resolves to `{ rows, summary }` (the listed rows, and `testSummary` of
     * all of them), to `{ discarded: true }` when the design changed while it was tested, or to `{ busy: true }` when a
     * test run is under way.
     */
    async test(key) {
      if (testing) return { busy: true };
      testing = true;
      try {
        seam.flush();
        const before = seam.revision();
        const rows = await runStepTests(exercise, stepOf(key), seam.design(), exerciseEngine, runDesigns);
        if (seam.revision() !== before) return { discarded: true };
        testedAt = before;
        const outcome = { rows: listedRows(rows), summary: testSummary(rows) };
        lastRows.set(key, outcome);
        update(withTests(session.progress(), key, rows));
        return outcome;
      } finally {
        testing = false;
      }
    },
    /** The step's last test run as `{ rows, summary, stale }`, or null when it was never tested. */
    lastTest(key) {
      const saved = session.progress().tests[key];
      if (!saved?.rows.length) return null;
      const rows = savedRows(stepOf(key), saved);
      return { ...(lastRows.get(key) ?? { rows: listedRows(rows), summary: testSummary(rows) }), stale: saved.stale };
    },

    /** Open one of the Studio's views by the name an exercise file uses (`architecture`, `requirements`, …). */
    openView(view) { seam.openView(studioViewOf[view] ?? view); },
    /** The view on screen, by the name an exercise file uses for it; null for a view no step can name. */
    currentView() {
      const shownView = seam.view?.();
      return Object.keys(studioViewOf).find(name => studioViewOf[name] === shownView) ?? null;
    },
    putGivenBack: () => reset('given', progress => withStaleTests(progress)),
    startOver: () => reset('over', startProgress),
    /** For an instructor: add the solution of step `key` as a version, and say what was added. */
    addSolution(key) {
      const name = suggestName(seam.project(), 'solution');
      seam.addVersion(name, exerciseEngine.parseDesign(stepOf(key).solution.design));
      return `The solution is open as version ${name}.`;
    },
    /** The text of a saved design the page could not open, or null. */
    earlierDesign: () => session.earlier(),
  };
}

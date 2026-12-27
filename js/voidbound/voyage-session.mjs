/** One voyage in memory. The caller supplies the loaded voyage and persists forSave() at each checkpoint. */
import { exercises, exerciseById, nextExercise } from './exercise-registry.mjs';
import { crewScenario } from './crew-dialogue.mjs';
import { createInterview, interviewEvidence } from './interviews.mjs';
import { emptyVoyage, ensureProducts } from './voyage-save.mjs';
import { firstTries, nowLine } from './exercise-loop.mjs';
import { countShowAgain, countShowMe, recordReveal } from './scaffold.mjs';
import { answerCheckIn as answered, pendingCheckIns } from './check-ins.mjs';
import { appendEntries } from './quality-sheet.mjs';
import { markSeen, pendingCalledIn, refreshedSheet } from './called-in.mjs';
import { guideDebrief, guideOf, settingOf, withSetting } from './guide.mjs';
import { boardNowLine } from './board-navigation.mjs';

const contents = () => exercises.map(exercise => exercise.content);

export function createVoyageSession(initial = emptyVoyage()) {
  let voyage = initial;
  let content;
  let interview;
  let returnTo;

  function interviewFor(exercise) {
    const { id, missionIndex } = exercise.content;
    const scenario = exercise.scenario(crewScenario(missionIndex));
    return createInterview(missionIndex, { scenario, saved: voyage.interviews[id] });
  }

  function bind(exercise) {
    content = exercise.content;
    voyage.current = content.id;
    interview = interviewFor(exercise);
  }
  bind(exerciseById(voyage.current) ?? exercises[0]);

  const products = () => ensureProducts(voyage, content.id);
  const finished = (id = content.id) => voyage.finished.includes(id);
  // A linked film can lead to work finished ahead of the saved return position.
  function nextUnfinished(id) {
    let next = nextExercise(id);
    while (next && finished(next.content.id)) next = nextExercise(next.content.id);
    return next;
  }

  const view = () => ({
    pins: interview.pins, heard: interview.heard, measurements: null, recognition: null,
    preface: { pending: [
      ...pendingCheckIns(voyage, content.id, content),
      ...pendingCalledIn(voyage, content.id, content.number, contents()),
    ] },
  });

  function forSave() {
    voyage.interviews[content.id] = interview.snapshot();
    return { ...voyage, current: returnTo ?? content.id };
  }

  return {
    content: () => content,
    contents,
    interview: () => interview,
    voyage: () => voyage,
    getState: () => ({ voyage, products: products(), view: view() }),
    finished,
    forSave,
    nowLine: () => (content.board ? boardNowLine(content, products()) : nowLine(content, products(), view())),
    change(mutate) { mutate(products(), voyage); },
    /** Build a ship log entry with its own interview even when a different exercise is open. */
    logEntry(entry) {
      const { id } = entry.content;
      const own = id === content.id ? interview : interviewFor(entry);
      const log = entry.logEntry(ensureProducts(voyage, id), { quotes: interviewEvidence(own), notes: own.notes });
      // The boards finish outside the shared Decide form. Their records supply the measurements for the sheet.
      voyage.sheet = appendEntries(refreshedSheet(voyage, entry), log.sheetEntries ?? []);
      return log;
    },
    debrief(id = content.id) {
      const own = exerciseById(id).content;
      const done = ensureProducts(voyage, id);
      return {
        plans: (done.design.plans ?? []).map(plan => own.design.plan.sentence(plan)),
        firstTries: firstTries(own, done),
        guide: guideDebrief(voyage.guide, guideOf(own)),
      };
    },
    /** Only the first completion starts the asynchronous handoff to the bridge. */
    complete() {
      if (finished()) return false;
      voyage.finished.push(content.id);
      voyage.checkIns.push(...content.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: content.id, answers: [] })));
      return true;
    },
    /** The caller can save the outgoing interview before the next exercise takes its place. */
    advance(beforeLeave = () => {}) {
      const next = finished() ? nextUnfinished(content.id) : null;
      if (!next) return null;
      beforeLeave(forSave());
      bind(next);
      return content;
    },
    /** A film link changes the exercise on screen, leaving the saved return position alone. */
    visitAfter(id, beforeLeave = () => {}) {
      const next = nextUnfinished(id);
      if (!next || finished(id)) return;
      returnTo ??= content.id;
      beforeLeave();
      bind(next);
    },
    reset() {
      returnTo = undefined;
      voyage = emptyVoyage();
      bind(exercises[0]);
    },
    answerCheckIn(lessonId, place, choiceIndex) {
      voyage = answered(voyage, lessonId, place, choiceIndex);
    },
    markCalledIn(item) { voyage = markSeen(voyage, content.id, item); },
    guideAvailable: () => Boolean(guideOf(content)) && !finished(),
    guideSetting: () => settingOf(voyage.guide, content),
    changeGuide(mutate) { voyage.guide = mutate(voyage.guide); },
    setGuideSetting(setting) { voyage.guide = withSetting(voyage.guide, content, setting); },
    reveal(item) { voyage.console = recordReveal(voyage.console, item); },
    showAgain(partId) { voyage.console = countShowAgain(voyage.console, partId); },
    showMe(taskId) { voyage.console = countShowMe(voyage.console, taskId); },
    wholeStudio: () => voyage.console.wholeStudio,
    setWholeStudio(on) { voyage.console = { ...voyage.console, wholeStudio: on }; },
  };
}

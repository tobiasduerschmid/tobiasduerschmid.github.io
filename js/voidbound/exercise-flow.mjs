/**
 * The voyage's progress through the exercises: the saved voyage, the open exercise (`voyage.current`, reached
 * through the registry, exercise-registry.mjs) and the crew interview it extends. Saves after every product change.
 * The room, the handbook and the step views load on first use with the exercise's entry (exercise-workspace.mjs),
 * so the bridge needs no simulation engine. When the student continues past Guard the flow records the exercise as
 * finished, writes its check-ins and hands the game its ship log entry; `advance()` then opens the next registered
 * exercise, if there is one.
 *
 * Listen's preface (crew check-ins, decisions called in) is part of the view the steps read: `view().preface.pending`
 * (exercise-loop.mjs). The console's reveals are recorded here (`reveal`, `showAgain`, `showMe`, `setWholeStudio`).
 *
 * createExerciseFlow({ interviewCrew, finish, onProgress, onBridge, onPlace, openLibrary, openDrill }) →
 *   { open(stepId?), openAt({ phase, view }), nowLine(), interview, interviewLabels(), refresh(), finished(id?), content(), entry(id?),
 *     voyage(), debrief(id?), advance(), reset(), redirectLibrary(), reveal(reveal), showAgain(partId), showMe(taskId),
 *     setWholeStudio(on), wholeStudio(), answerCheckIn(lessonId, place, choiceIndex), markCalledIn(item),
 *     guideAvailable(), guideSetting(), setGuideSetting(setting) }
 *
 * `onPlace({ mission, phase?, view? })` hears where in an exercise the student is, for the address (voyage-address.mjs);
 * `openAt` opens the exercise at such a place, as far as it has phases and views.
 *
 * Kite's guide (guide.mjs) keeps its record in `voyage.guide`; the workspace's panel changes it through `changeGuide`.
 */
import { exercises, exerciseById, loadEntry, nextExercise } from './exercise-registry.mjs';
import { crewScenario } from './crew-dialogue.mjs';
import { createInterview, interviewEvidence } from './interviews.mjs';
import { loadVoyage, saveVoyage, clearVoyage, emptyVoyage, ensureProducts } from './voyage-save.mjs';
import { firstTries, nowLine } from './exercise-loop.mjs';
import { countShowAgain, countShowMe, recordReveal } from './scaffold.mjs';
import { answerCheckIn as answered, pendingCheckIns } from './check-ins.mjs';
import { appendEntries } from './quality-sheet.mjs';
import { markSeen, pendingCalledIn, refreshedSheet } from './called-in.mjs';
import { guideDebrief, guideOf, settingOf, withSetting } from './guide.mjs';
import { boardNowLine } from './board-navigation.mjs';

/**
 * What the crew interview says while it serves an exercise's scenario card. A card the student writes in full (mode
 * 'write') takes no quote into a part: the pins are the student's notes to write it from.
 */
export function interviewLabels(content) {
  const exitLabel = 'Back to ' + content.title;
  if (content.card.mode === 'write') {
    return {
      proceedLabel: 'Write the scenario card',
      doneText: 'You have a quote from every crew member. Write the scenario card.',
      exitLabel,
      askText: 'Ask a question. Pin the quotes you want beside you while you write the card.',
    };
  }
  return {
    proceedLabel: 'Build the scenario card',
    doneText: 'Every part of the card has a quote. Build the scenario card.',
    exitLabel,
    askText: 'Ask a question. Pin a quote for the scenario card.',
    quotesNeeded: content.card.quotesNeeded,
  };
}

const contents = () => exercises.map(exercise => exercise.content);

// The old mission's crew interview an exercise extends (null for an exercise beyond the old missions).
const baseScenario = crewScenario;

export function createExerciseFlow({ interviewCrew, finish, onProgress, onBridge, onPlace = () => {}, openLibrary, openDrill }) {
  let voyage = loadVoyage();
  let exercise;
  let content;
  let scenario;
  let session;
  let workspace;
  // Where the voyage stands while the student only visits a later exercise by a link.
  let left;

  // The open exercise: its content, its crew interview and, once the room has opened, its workspace.
  function bind(id) {
    workspace?.dispose();
    workspace = null;
    exercise = exerciseById(id) ?? exercises[0];
    content = exercise.content;
    voyage.current = content.id;
    scenario = exercise.scenario(baseScenario(content.missionIndex));
    session = createInterview(content.missionIndex, { scenario, saved: voyage.interviews[content.id] ?? undefined });
  }
  bind(voyage.current);

  const products = () => ensureProducts(voyage, content.id);
  const preface = () => ({
    pending: [
      ...pendingCheckIns(voyage, content.id, content),
      ...pendingCalledIn(voyage, content.id, content.number, contents()),
    ],
  });
  // `heard` holds the interview turns the student has heard, pinned or not.
  const view = () => ({ pins: session.pins, heard: session.heard, measurements: null, recognition: null, preface: preface() });
  const getState = () => ({ voyage, products: products(), view: view() });
  const finished = (id = content.id) => voyage.finished.includes(id);

  function save() {
    voyage.interviews[content.id] = session.snapshot();
    saveVoyage(left ? { ...voyage, current:left } : voyage);
  }

  function refresh() {
    save();
    workspace?.room.refresh();
    workspace?.noticeProgress();
    onProgress();
  }

  function change(mutate) {
    mutate(products(), voyage);
    refresh();
  }

  // Replaces the voyage with a copy a pure module made, then saves and redraws.
  function replace(next) {
    voyage = next;
    refresh();
  }

  /** The ship log entry of the exercise `id` (the open one by default), built by its entry with its own interview. */
  async function entry(id = content.id) {
    const registration = exerciseById(id);
    const own = id === content.id ? session
      : createInterview(registration.content.missionIndex, {
        scenario: registration.scenario(baseScenario(registration.content.missionIndex)), saved: voyage.interviews[id] ?? undefined,
      });
    const loaded = await loadEntry(id);
    const log = loaded.logEntry(ensureProducts(voyage, id), { quotes: interviewEvidence(own), notes: own.notes });
    // The boards finish outside the shared Decide form. Their records supply the measurements for the sheet.
    voyage.sheet = appendEntries(refreshedSheet(voyage, loaded), log.sheetEntries ?? []);
    return log;
  }

  async function complete() {
    if (!finished()) {
      voyage.finished.push(content.id);
      voyage.checkIns.push(...content.checkInsOnFinish.map(checkIn => ({ ...checkIn, from: content.id, answers: [] })));
    }
    const log = await entry();
    save();
    finish(log);
  }

  async function loadWorkspace() {
    if (!workspace) {
      const bound = content.id;
      // An exercise played on one board (board-model.mjs) has a workspace of its own; the rest play as places or steps.
      const [{ mountWorkspace }, exerciseEntry] = await Promise.all([
        content.board ? import('./board-workspace.mjs') : import('./exercise-workspace.mjs'), loadEntry(bound),
      ]);
      // The student may have moved on to the next exercise while this one loaded.
      if (content.id !== bound) return loadWorkspace();
      workspace ??= mountWorkspace({
        entry: exerciseEntry, contents: contents(), scenario, getState, change, refresh, complete, onBridge, openLibrary, openDrill,
        interview: () => interviewCrew(),
        // The crew interview itself, which a place's talks ask directly (place-talk.mjs).
        session: () => session,
        console: { reveal, showAgain, showMe },
        guide: { record: () => voyage.guide, change: changeGuide },
        preface: { answerCheckIn, markCalledIn },
        onPlace: at => onPlace({ mission: bound, ...at }),
      });
    }
    return workspace;
  }

  function reveal(item) {
    voyage.console = recordReveal(voyage.console, item);
    save();
  }

  function answerCheckIn(lessonId, place, choiceIndex) {
    replace(answered(voyage, lessonId, place, choiceIndex));
  }

  function markCalledIn(item) {
    replace(markSeen(voyage, content.id, item));
  }

  // Kite's record is the voyage's; the panel draws again after every change.
  function changeGuide(mutate) {
    voyage.guide = mutate(voyage.guide);
    save();
    workspace?.guide?.update();
  }

  function showAgain(partId) {
    voyage.console = countShowAgain(voyage.console, partId);
    save();
  }

  function showMe(taskId) {
    voyage.console = countShowMe(voyage.console, taskId);
    save();
  }

  async function open(at) {
    const { room } = await loadWorkspace();
    room.open(at);
    // A board says its phase and view by itself.
    if (!content.board) onPlace({ mission: content.id });
  }

  return {
    open,
    openAt: ({ phase, view }) => open(content.board ? { phase, view } : undefined),
    nowLine: () => (content.board ? boardNowLine(content, products()) : nowLine(content, products(), view())),
    get interview() { return session; },
    interviewLabels: () => interviewLabels(content),
    content: () => content,
    refresh,
    finished,
    entry,
    voyage: () => voyage,
    /** What the ship log's debrief shows for an exercise: every committed plan in order, and the first-try count. */
    debrief(id = content.id) {
      const own = exerciseById(id).content;
      const done = ensureProducts(voyage, id);
      return {
        plans: (done.design.plans ?? []).map(plan => own.design.plan.sentence(plan)),
        firstTries: firstTries(own, done),
        // How the student used Kite's guide, for them: Backgrounds opened and skipped by concept, Show me, Why?.
        guide: guideDebrief(voyage.guide, guideOf(own)),
      };
    },
    /** Opens the exercise after the open one, once it is finished. Returns its content, or null after the last. */
    advance() {
      const next = finished() ? nextExercise(content.id) : null;
      if (!next) return null;
      save();
      bind(next.content.id);
      save();
      return content;
    },
    /** Opens the exercise after `id` for this visit, for a link to the scene between them. The saved voyage stays where it is. */
    visitAfter(id) {
      const next = nextExercise(id);
      if (!next || finished(id)) return;
      left ??= content.id;
      bind(next.content.id);
    },
    /** While an exercise is in progress, the ship's library opens the handbook instead. */
    redirectLibrary() {
      if (finished()) return false;
      loadWorkspace().then(({ handbook }) => handbook.open());
      return true;
    },
    reveal,
    showAgain,
    showMe,
    answerCheckIn,
    markCalledIn,
    guideAvailable: () => Boolean(guideOf(content)) && !finished(),
    guideSetting: () => settingOf(voyage.guide, content),
    setGuideSetting: setting => changeGuide(record => withSetting(record, content, setting)),
    wholeStudio: () => voyage.console.wholeStudio,
    setWholeStudio(on) {
      voyage.console = { ...voyage.console, wholeStudio: on };
      save();
    },
    reset() {
      workspace?.room.close();
      clearVoyage();
      left = undefined;
      voyage = emptyVoyage();
      bind(exercises[0].content.id);
    },
  };
}

/**
 * The guided tour's timeline: it plays a checked tour's steps and cues against a host (the editor seam), a clock and a
 * speaker, and pauses at the end of every step for the student's turn.
 *
 * No DOM and no timers of its own: every wait goes through `clock`, every effect on the Studio through `host`.
 * Each played stretch of the tour holds a run token; every asynchronous continuation checks that its token is still
 * current before it acts, so a paused-and-replaced, replayed or abandoned cue can never continue later.
 *
 * The student's work is kept (tour-delta.mjs): taken whenever the tour is about to take the design (Continue, a seek,
 * Replay step, Previous step, a step chosen) and laid over every scene it shows, until `restoreTourDesign()` or Start
 * again forgets it.
 */
import {
  actionAnchors, changeDesign, controlPath, cueSchedule, narrationSeconds, sceneWithin, subtitleSentences, timelinePlace,
  tourTimeline,
} from './tour-spec.mjs';
import {
  applyDelta, changesResults, diffData, layoutsOf, mergeDelta, refusedParts, valueAt, withoutRecords, withStudentLayout,
  withValueFrom,
} from './tour-delta.mjs';
import { openEntry } from './project-versions.mjs';
import { completeActions, finishedMessage, recordPaths, turnProgress } from './tour-turns.mjs';

export const tourSpeeds = [0.75, 1, 1.25, 1.5, 2, 2.5];

const messages = {
  tookOver: 'Paused, because you changed something. Your change is kept; Continue plays on.',
  notFinished: 'The run did not finish, so the tour waits in this turn. Continue tries again.',
  failed: 'This step of the tour could not be shown.',
  notCombined: parts => `This part of your design could not be combined with the tour's here, so the tour's is shown: ${parts.join(', ')}.`,
  tourDesignWins: 'Your design could not be combined with the tour\'s change here, so this part of the tour shows the tour\'s design.',
  sceneAlone: 'Your changes could not be combined with this step, so it shows the tour\'s design. They come back where they fit.',
  yourTurn: step => `Your turn. ${step.try ?? step.turn.task ?? 'Answer the questions below.'}`,
};

/** Thrown inside a cue whose run token is no longer current, to leave it without acting. */
const stale = Symbol('stale');

/** The statuses of the student's turn, at the end of a step; on the tour's timeline they are at the step's end. */
const turnStatuses = new Set(['your-turn', 'finished']);

/**
 * A scene's place in the tour's order, for the work the student kept (tour-delta.mjs `since`): a cue's scene by its
 * step and cue, a step's end after its cues.
 */
const sceneOrder = (stepIndex, cueIndex) => stepIndex * 10000 + (cueIndex === 'end' ? 9998 : cueIndex);

/**
 * The time of one cue, in ms of the tour at speed 1 since the cue started: it runs at `rate` (the student's speed) on
 * `clock`, which `setRate` changes as it runs, and starts at `start` (a seek into the cue). It stands still while anything holds it: the tour paused
 * (`'tour'`), or a recording that has not started or is waiting for data (`'audio'`). `set(time)` puts it where a
 * recording says the cue is. `until(time)` resolves when the cue reaches `time`, at once when it is already there and
 * running; `stop()` rejects every wait with `stale`, so nothing waits on a cue that is over.
 */
function cueTimeline(clock, { start = 0, rate: startRate = 1 } = {}) {
  let rate = startRate;
  let elapsed = start;
  let resumedAt = clock.now();
  const holds = new Set();
  const waiters = new Set();
  const running = () => holds.size === 0;
  const now = () => (running() ? elapsed + (clock.now() - resumedAt) * rate : elapsed);
  const schedule = waiter => {
    waiter.cancel = clock.after(Math.max(0, (waiter.time - now()) / rate), () => {
      waiters.delete(waiter);
      waiter.resolve();
    });
  };
  const unschedule = () => waiters.forEach(waiter => waiter.cancel());
  return {
    now,
    until(time) {
      if (running() && time <= now()) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const waiter = { time, resolve, reject, cancel: () => {} };
        waiters.add(waiter);
        if (running()) schedule(waiter);
      });
    },
    hold(reason) {
      if (running()) elapsed = now();
      holds.add(reason);
      unschedule();
    },
    release(reason) {
      if (!holds.delete(reason) || !running()) return;
      resumedAt = clock.now();
      waiters.forEach(schedule);
    },
    set(time) {
      elapsed = time;
      resumedAt = clock.now();
      unschedule();
      if (running()) waiters.forEach(schedule);
    },
    /** Run at `next` from now on (the student's Speed changed): what has passed stays, every wait is placed anew. */
    setRate(next) {
      if (running()) {
        elapsed = now();
        resumedAt = clock.now();
      }
      rate = next;
      unschedule();
      if (running()) waiters.forEach(schedule);
    },
    stop() {
      if (running()) elapsed = now();
      holds.add('stopped');
      unschedule();
      waiters.forEach(waiter => waiter.reject(stale));
      waiters.clear();
    },
  };
}

const overlayOn = setting => setting === true || setting === 'on';

/**
 * Create the player of a checked tour (`checkTour`) and its scenes (`tourScenes`).
 * `host` is the editor seam; `speaker` says cues (see tour-speech.mjs); `clock` is { now(): ms, after(ms, fn): cancel };
 * `onChange(state)` is called with the new state whenever it changes.
 */
export function createTourPlayer({ tour, scenes, studio, host, speaker, clock, onChange = () => {}, warn = () => {} }) {
  // `kept`: the student has work of their own that the tour keeps; `differs`: some of it, laid over the scene on
  // screen, can change the results, so the numbers the narration says may not hold.
  // `notCombined`: what of the student's work the scene on screen shows the tour's records for instead, in words.
  let current = {
    status: 'ready', stepIndex: 0, cueIndex: 0, subtitle: '', speed: 1, message: '', kept: false, differs: false, notCombined: '',
    // `turnOpen`: the cue that opens the step's turn (`opens_turn`) is playing or paused: the turn is on screen and the
    // student may work in it while its instructions are read.
    turnOpen: false,
  };
  let token = 0;
  let disposed = false;
  let speech = null;
  let cueClock = null;
  let view = null;
  let highlighted = false;
  // The highlight drawn now, { target, label }, or null: a change shown through a form rings its fields, then this again.
  let shownHighlight = null;
  // The student's own work, kept over every scene (tour-delta.mjs), and the part of it laid over the scene on screen.
  let kept = [];
  let shownOps = [];
  // How many actions of the cue being played are done, for the design the tour has at that moment.
  let actionsDone = 0;
  // The change the tour is making at the moment, { stepIndex, cueIndex, actionIndex, path, entriesDone }, or null: what
  // it has written so far (a form's fields that save themselves) is the tour's, not the student's. `path` is the
  // change's `by` (null when it is applied at once) and `entriesDone` how many entries of its `fill` are done (a seek
  // into it sets the ones whose words have passed at once). It lasts until the next scene is shown, so a change the
  // student breaks into stays the tour's too.
  let inFlight = null;
  // While the tour finishes a turn (finishTurn): { run, stepIndex, done, acting, whole }. `done` counts the actions of
  // the turn's `complete` made (completeActions), so the tour's design then is the turn's scene with them (tourProject);
  // `acting` is true while one of them is under way, when the Studio's reports of changes are that action's own; `whole`
  // is the student's kept work before the task's records were set aside, theirs again should the tour go back to the
  // turn. It holds the run token of the finishing (finishingNow), so anything that moves the tour on ends it.
  let finishing = null;
  const finishingNow = () => (finishing && finishing.run === token ? finishing : null);
  // Whether the tour's own design has won over the student's for the rest of the scene (applyOnTourDesign): their
  // waiting work is not laid back over it then.
  let tourDesignShown = false;
  // The canvas positions as the tour last left them: what moved since is the student's (withStudentLayout).
  let layoutSeen = null;
  const noteLayout = () => { layoutSeen = layoutsOf(host.project?.()); };
  // Where the cue being played is: its step and cue, how far into it (ms at speed 1) it started, and its time once it
  // speaks. The position on the tour's timeline is read from it.
  let place = { stepIndex: 0, cueIndex: 0, from: 0, time: null };
  // While the tour fills in a form: aborted to end that form's take-back of focus (tour-form.mjs) when the tour pauses
  // or moves on; a new one on Play, so the presses after it guard focus again.
  let formFocus = null;

  const state = () => ({ ...current });
  const speechSpeed = tour.speech?.speed ?? 1;

  /** A cue's narration at speed 1, in ms, with the recording's word times: as the speaker measures it. */
  function narrationOf(cue) {
    const { duration, words } = speaker.measure?.(cue) ?? { duration: narrationSeconds(cue.say), words: [] };
    return { narration: duration * 1000 / speechSpeed, marks: words.map(([offset, start]) => [offset, start * 1000 / speechSpeed]) };
  }

  /** The tour's timeline (tourTimeline), measured anew: a recording's timing may have arrived since. */
  const timeline = () => tourTimeline(tour, narrationOf);

  /** Where the tour is on its timeline, in ms at speed 1: a turn is at its step's end. */
  function position() {
    if (current.status === 'ready') return 0;
    const step = timeline().steps[current.stepIndex];
    if (turnStatuses.has(current.status)) return step.end;
    const cue = step.cues[current.cueIndex];
    const here = place.stepIndex === current.stepIndex && place.cueIndex === current.cueIndex;
    const into = here ? (place.time ? place.time.now() : place.from) : 0;
    return cue.start + Math.min(into, cue.end - cue.start);
  }

  function update(patch) {
    const next = { ...current, ...patch };
    if (Object.keys(next).every(key => next[key] === current[key])) return;
    current = next;
    onChange(state());
  }

  const isCurrent = run => run === token && !disposed;

  /** Await `promise` for the run `run`; throws `stale` if the run was replaced meanwhile. */
  async function within(run, promise) {
    const value = await promise;
    if (!isCurrent(run)) throw stale;
    return value;
  }

  /** End whatever cue is playing: its narration, its timers and every continuation waiting on them. */
  function stopCue() {
    token += 1;
    endFormFocus();
    speech?.stop();
    cueClock?.stop();
    speech = null;
    cueClock = null;
  }

  /** Draw `highlight` ({ target, label }) or none; `options.quiet`: a target off screen is not warned about. */
  function setHighlight(highlight, options) {
    if (highlight) host.highlight(highlight.target, highlight.label, ...(options ? [options] : []));
    else host.highlight(null);
    highlighted = Boolean(highlight);
    shownHighlight = highlight ?? null;
  }

  /** The project the tour itself has now, without the student's work: its scene at the cue's done actions. */
  function tourProject() {
    if (current.status === 'ready' || current.status === 'failed') return null;
    const finish = finishingNow();
    if (finish) {
      const actions = completeActions(tour.steps[finish.stepIndex].turn.complete);
      return sceneWithin(scenes[finish.stepIndex].end, { do: actions }, finish.done, studio).project;
    }
    if (turnStatuses.has(current.status)) return scenes[current.stepIndex].end.project;
    const cue = tour.steps[current.stepIndex].cues[current.cueIndex];
    return sceneWithin(scenes[current.stepIndex].scenes[current.cueIndex], cue, actionsDone, studio).project;
  }

  /**
   * Fold what the student has done since the tour last showed a scene into the work that is kept, before the tour
   * takes the design: the difference between the design now and the tour's own with the kept work laid over it.
   *
   * Leaving a turn forwards (`toStep` after it) finishes the turn (tour-turns.mjs). The work is taken against the turn's
   * own scene, so what the student made there is an addition of theirs: it shows over every scene, before the turn too,
   * and where the tour's `complete` makes the same record (same kind and id, or a connector on the same two ports), the
   * student's record is that record and stands. Where a check is still open, the records the task is about become the
   * tour's (their `complete`), and the rest of the student's work stays.
   * Returns what the tour finished, in words for the status line, or ''.
   */
  function keepStudentWork({ toStep = -1 } = {}) {
    const live = host.project?.();
    const pure = live && tourProject();
    const finish = finishingNow();
    const inTurn = current.status === 'your-turn' || current.turnOpen || Boolean(finish);
    const turn = inTurn && toStep > current.stepIndex ? tour.steps[current.stepIndex].turn : undefined;
    let finished = '';
    if (pure) {
      const shown = applyDelta(pure, shownOps, layOptions).data;
      const theirs = withoutChangeInFlight(withStudentLayout(live, shown, layoutSeen), shown);
      const open = turn ? turnProgress(turn, host.turnContext()).checks.filter(check => !check.done) : [];
      const merged = mergeDelta(kept, { shown, pure, live: theirs, at: placeOrder() });
      // Leaving a turn the tour was finishing: all of the student's work counts again, with what they did since.
      kept = finish ? [...finish.whole, ...merged.filter(operation => !kept.includes(operation))] : merged;
      if (finish) finishing = null;
      whole = kept;
      if (open.length) {
        // The student's records under the scene's ids first, so a connector of theirs on the same ports goes too.
        const after = scenes[current.stepIndex].after.project;
        kept = withoutRecords(applyDelta(after, kept, layOptions).delta, recordPaths(turn.records, pure.open));
        finished = finishedMessage(open);
      }
    }
    update({ kept: kept.length > 0 });
    return finished;
  }
  // The student's kept work as it was before keepStudentWork last set the task's records aside: finishTurn's `whole`.
  let whole = [];

  /** The order (sceneOrder) of where the tour is now: its turn, or the cue being played. */
  const placeOrder = () => sceneOrder(current.stepIndex, turnStatuses.has(current.status) || finishingNow() ? 'end' : current.cueIndex);

  /**
   * `live` without what the change in flight has written so far: at every spot that change makes, the value `shown`
   * has. A form the tour is filling in saves field by field, so part of its change is on screen before it ends.
   */
  function withoutChangeInFlight(live, shown) {
    if (!inFlight || inFlight.stepIndex !== current.stepIndex || inFlight.cueIndex !== current.cueIndex) return live;
    const { stepIndex, cueIndex, actionIndex } = inFlight;
    const cue = tour.steps[stepIndex].cues[cueIndex];
    const scene = scenes[stepIndex].scenes[cueIndex];
    let spots;
    try {
      spots = diffData(sceneWithin(scene, cue, actionIndex, studio).project, sceneWithin(scene, cue, actionIndex + 1, studio).project);
    } catch {
      return live;
    }
    return spots.reduce((data, { path }) => withValueFrom(data, shown, path), live);
  }

  /** The change the tour is making at the moment, { stepIndex, cueIndex, actionIndex }, or null. */
  const changeInFlight = () => (inFlight ? { ...inFlight } : null);

  /** Every scene of the tour in order: what `firstOf` looks through for the tour's first making of a record. */
  const allScenes = scenes.flatMap(step => [...step.scenes, step.end, step.after]);
  const layOptions = {
    firstOf: path => allScenes.map(scene => valueAt(scene.project, path)).find(value => value !== undefined),
    // A merged record the design cannot take (it no longer reads as a valid design) leaves the tour's record.
    accept: project => {
      try {
        studio.parseDesign(studio.printDesign(openEntry(project).design));
        return true;
      } catch {
        return false;
      }
    },
  };

  /**
   * Show `scene`, at `order` in the tour (sceneOrder), with the student's kept work laid over it, and say what of it the
   * scene could not take. Should the Studio refuse the combination, the scene shows alone, and the panel says so.
   */
  async function showScene(run, scene, order) {
    const laid = applyDelta(scene.project, kept, { ...layOptions, at: order });
    kept = laid.delta;
    shownOps = laid.applied;
    inFlight = null;
    tourDesignShown = false;
    const parts = refusedParts(laid.refused);
    update({ kept: kept.length > 0, differs: changesResults(laid.applied), notCombined: parts.length ? messages.notCombined(parts) : '' });
    try {
      await within(run, host.show({ ...scene, project: laid.data }));
    } catch (error) {
      if (error === stale || !laid.applied.length) throw error;
      warn('The Studio refused the scene with the student\'s work laid over it, so it shows the tour\'s design:', error);
      shownOps = [];
      update({ differs: false, notCombined: messages.sceneAlone });
      await within(run, host.show(scene));
    }
    noteLayout();
    view = scene.view;
    if (scene.highlight || highlighted) setHighlight(scene.highlight);
  }

  /**
   * Do `entry`'s action through the Studio's own controls where the host can press them (its controlPath), else, and
   * when they fail, by `direct`, the host's own call. `context` is the running action's (see runActions).
   */
  const throughControls = (entry, context, direct) => {
    const path = controlPath(entry);
    if (!path || !host.perform) return direct();
    return host.perform(entry, path, formShowing(context), direct);
  };

  /** What each action does on the live Studio: (value, entry, context) => promise or nothing. */
  const hostActions = {
    view: async (name, entry, context) => {
      await throughControls(entry, context, () => host.openView(name));
      view = name;
    },
    open: scope => {
      if (view !== 'components') {
        host.openView('components');
        view = 'components';
      }
      host.openScope(scope);
    },
    select: (element, entry, context) => throughControls(entry, context, () => host.select(element === 'none' ? null : element)),
    highlight: (target, entry) => setHighlight(target === 'none' ? null : { target, label: entry.label ?? null }),
    change: async (change, entry, context) => {
      let next = null;
      try {
        next = changeDesign(host.design(), change, studio);
      } catch (error) {
        if (!shownOps.length) throw error;
      }
      // A change with `by` is shown through the Studio's own form where the host can drive one; it ends with `next`.
      let made = next && (entry.by && host.changeBy
        ? await host.changeBy(entry.by, next, formShowing(context)) : host.apply(next));
      // The student's work in the way of the script's change: the tour's own design wins for the rest of this scene.
      if (!made && shownOps.length) made = applyOnTourDesign(change, entry);
      if (!made) throw new Error('The Studio refused the change.');
      if (highlighted) host.pulse();
    },
    overlay: (value, entry, context) => {
      const [[kind, setting]] = Object.entries(value);
      return throughControls(entry, context, () => host.setOverlay(kind, overlayOn(setting)));
    },
    run: (_value, entry, context) => throughControls(entry, context, () => host.run()),
    compare: (_value, entry, context) => throughControls(entry, context, () => host.compare()),
    press: (_value, entry, context) => throughControls(entry, context, () => {}),
    // A wait the cue was sought into waits only what is left of it (`waitEnd`, its end on the cue's time).
    wait: (value, _entry, { cueTime, waitEnd }) => (value === 'results' ? host.results()
      : cueTime.until(Math.max(waitEnd ?? 0, cueTime.now() + (waitEnd === undefined ? value * 1000 : 0)))),
    version: (value, entry, context) => throughControls(entry, context, () => {
      if (value.open !== undefined) return host.openVersion(value.open);
      // The controls may have made the version and failed after it: then it is only opened.
      const made = host.project?.()?.versions.some(version => version.name === value.new);
      return made ? host.openVersion(value.new) : host.newVersion(value.new);
    }),
  };

  /**
   * Lay the student's kept work that the scene on show could not take yet, now that a change of the tour's has made
   * the place for it (a requirement of theirs once the tour has made the list of requirements): on the open version,
   * as the tour's own change. What is laid joins `shownOps`, so it is not taken for new work of the student's.
   */
  function layWaitingWork() {
    const live = host.project?.();
    if (!kept.length || !live || tourDesignShown) return;
    const laid = applyDelta(live, kept, layOptions);
    const opened = ['versions', { key: 'name', id: live.open }];
    const here = laid.applied.filter(operation => opened.every((step, index) => JSON.stringify(step) === JSON.stringify(operation.path[index])));
    if (!here.length || !host.apply(openEntry(laid.data).design)) return;
    shownOps = [...shownOps, ...here];
    update({ differs: changesResults(shownOps) });
  }

  /** Make the script's `change` on the tour's own design, without the student's work, which it conflicts with. */
  function applyOnTourDesign(change, entry) {
    warn('The student\'s work conflicts with the tour\'s change, so this scene shows the tour\'s design:', entry);
    shownOps = [];
    tourDesignShown = true;
    update({ differs: false, notCombined: messages.tourDesignWins });
    return host.apply(changeDesign(openEntry(tourProject()).design, change, studio));
  }

  function endFormFocus() {
    formFocus?.abort();
    formFocus = null;
  }

  /**
   * What a host needs to work through Studio controls for the running action (`context`: its `index` in the cue, the
   * cue's time `cueTime`, the action's `anchors` from actionAnchors, and after a seek into it `resume`, `into` and
   * `since`: the entries ended by then, how far into the next one, how far into the action; see fillTourForm): `wait(ms)`,
   * on the cue's time (at the student's speed; it stands still while the tour is paused), `untilEntry(i)` and
   * `untilSubmit()`, which resolve when the narration reaches the words of fill entry `i` and of `submit_at`,
   * `ring(target)`, which rings a field of the form (null puts the step's own highlight back), `resume`, `into`, `since`,
   * `onEntryDone(i)`, which counts the entries done in `inFlight`, and `focusSignal()`, the AbortSignal of the moment,
   * aborted when the tour pauses or moves on, so the form stops taking focus back then.
   */
  function formShowing({ index, cueTime, anchors, resume, into, since }) {
    const before = shownHighlight;
    endFormFocus();
    formFocus = new AbortController();
    const until = anchor => cueTime.until(anchor?.time ?? 0);
    return {
      wait: ms => cueTime.until(cueTime.now() + ms),
      untilEntry: entryIndex => until(anchors.fill[entryIndex]),
      untilSubmit: () => until(anchors.submit),
      // The step's own ring comes back after the presses, which may have left its view: quietly, then.
      ring: target => (target ? setHighlight({ target, label: null }) : setHighlight(before, { quiet: true })),
      resume,
      into,
      since,
      onEntryDone: entryIndex => {
        if (inFlight?.actionIndex === index) inFlight = { ...inFlight, entriesDone: entryIndex + 1 };
      },
      focusSignal: () => formFocus?.signal ?? null,
    };
  }

  /**
   * The cue's actions from the `done`-th on (the ones before it are in the scene a seek showed). A seek that landed
   * inside a numeric wait (`from` past its start) waits only for the rest of it; one that landed inside an action that
   * works through Studio controls (`resume`, the number of its fill entries whose words have passed) does it at once
   * up to there, even while paused, and goes on from there at its pace.
   */
  async function runActions(run, cue, narration, cueTime, marks, done, from, { resume, into, since } = {}) {
    const { starts } = cueSchedule(cue, narration, marks);
    const anchors = actionAnchors(cue, narration, marks);
    for (const [index, entry] of cue.do.entries()) {
      if (index < done) continue;
      actionsDone = index;
      const resumed = index === done && resume !== undefined;
      if (!resumed) await within(run, cueTime.until(Math.max(cueTime.now(), anchors[index].at?.time ?? 0)));
      const action = Object.keys(hostActions).find(key => key in entry);
      if (action === 'change') {
        inFlight = {
          stepIndex: place.stepIndex, cueIndex: place.cueIndex, actionIndex: index,
          path: entry.by ?? null, entriesDone: resumed ? resume : 0,
        };
      }
      const soughtInto = index === done && typeof entry.wait === 'number' && from > starts[index];
      const waitEnd = soughtInto ? starts[index] + entry.wait * 1000 : undefined;
      const context = { index, cueTime, anchors: anchors[index], waitEnd, ...(resumed && { resume, into, since }) };
      await within(run, hostActions[action](entry[action], entry, context));
      inFlight = null;
      actionsDone = index + 1;
      if (action === 'change') layWaitingWork();
      noteLayout();
    }
  }

  /** The cue's subtitles in time; after a seek, the sentence being said where it landed shows at once, even paused. */
  async function showSubtitles(run, say, narration, cueTime, marks, seeking) {
    const sentences = subtitleSentences(say, narration, marks);
    const said = seeking ? sentences.filter(sentence => sentence.start <= cueTime.now()).length : 0;
    if (seeking) update({ subtitle: said ? sentences[said - 1].text : '' });
    try {
      for (const sentence of sentences.slice(said)) {
        await cueTime.until(sentence.start);
        if (!isCurrent(run)) return;
        update({ subtitle: sentence.text });
      }
    } catch (error) {
      if (error !== stale) throw error;
    }
  }

  /**
   * Narration and actions together, then the cue's pause. The cue's time is in ms at speed 1 and runs at the student's
   * speed, fixed when the cue starts, so the narration (at that speed times the script's `speech.speed`), the pause,
   * waits and the typing into forms all scale with it. While a recording is heard, the speaker keeps the cue's time on
   * the recording (`follow`), so anchors and subtitles keep to its words. A cue that starts while the tour is paused
   * (Pause pressed while its scene was being shown) starts paused.
   * A seek plays the cue `from` ms (at speed 1) into it, without the first `done` actions, which its scene shows.
   * A speaker that is still getting ready (a recording on its way) is waited for first, so no cue starts unheard.
   */
  async function playCue(run, cue, { from = 0, done = 0, resume, into, since, seeking = false } = {}) {
    if (speaker.ready) await within(run, speaker.ready);
    const { speed } = current;
    actionsDone = done;
    const cueTime = cueTimeline(clock, { start: from, rate: speed });
    cueClock = cueTime;
    place = { ...place, time: cueTime };
    if (current.status === 'paused') cueTime.hold('tour');
    const follow = {
      hold: () => cueTime.hold('audio'),
      release: () => cueTime.release('audio'),
      at: seconds => cueTime.set(seconds * 1000 / speechSpeed),
    };
    speech = speaker.speak(cue, { speed: speed * speechSpeed, from: from * speechSpeed / 1000, follow });
    if (current.status === 'paused') speech.pause();
    const narration = speech.duration * 1000 / speechSpeed;
    // A recording's word times (seconds at speed 1), on the cue's time: anchors and subtitles keep to the words.
    const marks = (speech.words ?? []).map(([offset, start]) => [offset, start * 1000 / speechSpeed]);
    showSubtitles(run, cue.say, narration, cueTime, marks, seeking);
    await within(run, Promise.all([speech.done, runActions(run, cue, narration, cueTime, marks, done, from, { resume, into, since })]));
    // A seek into the pause after the narration waits only what is left of it.
    const intoPause = Math.max(0, from - cueSchedule(cue, narration, marks).end);
    await within(run, cueTime.until(cueTime.now() + Math.max(0, cue.pause_after * 1000 - intoPause)));
  }

  /** The step's end: the student's turn, with the control its task uses (`turn.show`) ringed while it is open. */
  function endStep(step) {
    if (highlighted) setHighlight(null);
    const last = current.stepIndex === tour.steps.length - 1;
    update({ status: last ? 'finished' : 'your-turn', subtitle: '', message: messages.yourTurn(step), turnOpen: false });
    if (step.turn?.show) setHighlight({ target: step.turn.show, label: null });
  }

  function fail() {
    stopCue();
    if (highlighted) setHighlight(null);
    update({ status: 'failed', subtitle: '', message: messages.failed, turnOpen: false });
  }

  /**
   * Show the scene at the start of cue `cueIndex` of step `stepIndex` and play from there to the step's end. A seek
   * (`seek`: { from, done, scene, paused }) shows `scene`, the state `from` ms into the cue, and plays on from there,
   * or stays paused there.
   */
  async function playFrom(stepIndex, cueIndex, message = '', seek = null) {
    stopCue();
    const run = token;
    const step = tour.steps[stepIndex];
    place = { stepIndex, cueIndex, from: seek?.from ?? 0, time: null };
    update({ status: seek?.paused ? 'paused' : 'playing', stepIndex, cueIndex, message, turnOpen: false });
    try {
      await showScene(run, seek?.scene ?? scenes[stepIndex].scenes[cueIndex], sceneOrder(stepIndex, cueIndex));
      for (let index = cueIndex; index < step.cues.length; index += 1) {
        const first = index === cueIndex;
        if (!first) place = { stepIndex, cueIndex: index, from: 0, time: null };
        // A message about how the step began (the design back) holds only until the next cue speaks.
        const opening = step.cues[index].opens_turn === true;
        update({ cueIndex: index, turnOpen: opening, ...(!first && { message: '' }) });
        // The turn opens with its instructions: its control is ringed while they are read, until a highlight of the
        // cue's own (which a seek into the cue has shown already when it came before that moment).
        const ringedSince = first && seek ? step.cues[index].do.slice(0, seek.done).some(entry => 'highlight' in entry) : false;
        if (opening && step.turn.show && !ringedSince) setHighlight({ target: step.turn.show, label: null });
        await playCue(run, step.cues[index], first && seek ? { ...seek, seeking: true } : {});
      }
      stopCue();
      endStep(step);
    } catch (error) {
      if (error !== stale && isCurrent(run)) fail();
    }
  }

  const playStep = (stepIndex, message) => playFrom(stepIndex, 0, message);

  /** Stop what plays and show the end of step `stepIndex`: its student's turn. */
  async function turnAt(stepIndex) {
    stopCue();
    const run = token;
    const step = tour.steps[stepIndex];
    update({ stepIndex, cueIndex: step.cues.length - 1, turnOpen: false });
    try {
      await showScene(run, scenes[stepIndex].end, sceneOrder(stepIndex, 'end'));
      endStep(step);
    } catch (error) {
      if (error !== stale && isCurrent(run)) fail();
    }
  }

  /**
   * Go to `time` (ms at speed 1) on the tour's timeline and leave the Studio as the script has it there: the cue's
   * starting scene with its actions before that moment applied as data, without animation. A paused tour stays
   * paused; otherwise it plays on from there, as Continue does after a turn or a change of the student's, and like
   * Continue it puts the tour's design back. The timeline's end is the last step's turn.
   */
  function seekTo(time, { keepWork = true } = {}) {
    const paused = current.status === 'paused';
    const line = timeline();
    const target = timelinePlace(line, time);
    const finished = keepWork ? keepStudentWork({ toStep: target.stepIndex }) : '';
    if (target.end) return turnAt(target.stepIndex);
    const cue = tour.steps[target.stepIndex].cues[target.cueIndex];
    // An action that has started is done: its result shows at once. A numeric wait is still waited out (what is left of
    // it), and an action that works through Studio controls and has not ended goes on from where its words are: the
    // scene is the one before it: its fill entries that have ended by then (`resume`) are done at once, and the one under
    // way goes on from `into` ms into it, a field from the character it had reached.
    const timed = line.steps[target.stepIndex].cues[target.cueIndex];
    const unfinished = (entry, index) => typeof entry.wait === 'number' || timed.entries[index] !== null;
    const started = (entry, index) => (unfinished(entry, index) ? timed.ends[index] : timed.starts[index]) < target.offset;
    const firstLeft = cue.do.findIndex((entry, index) => !started(entry, index));
    const done = firstLeft < 0 ? cue.do.length : firstLeft;
    const inside = done < cue.do.length && timed.entries[done] !== null && timed.starts[done] < target.offset;
    const resume = inside ? timed.entryEnds[done].filter(end => end <= target.offset).length : undefined;
    const intoStart = inside ? timed.entries[done][resume] : undefined;
    const into = intoStart !== undefined && intoStart < target.offset ? target.offset - intoStart : undefined;
    let scene;
    try {
      scene = sceneWithin(scenes[target.stepIndex].scenes[target.cueIndex], cue, done, studio);
    } catch {
      stopCue();
      update({ stepIndex: target.stepIndex, cueIndex: target.cueIndex });
      return fail();
    }
    const since = inside ? target.offset - timed.starts[done] : undefined;
    return playFrom(target.stepIndex, target.cueIndex, finished, { from: target.offset, done, resume, into, since, scene, paused });
  }

  /**
   * Move `delta` ms (at speed 1) along the timeline. Back may go into the step before. Forward never passes a step's
   * end: it stops at that step's turn; in a turn, the step ahead is the next one.
   */
  function skip(delta) {
    const target = position() + delta;
    if (delta <= 0) return seekTo(target);
    if (current.status === 'finished') return undefined;
    const ahead = current.status === 'your-turn' ? current.stepIndex + 1 : current.stepIndex;
    if (target >= timeline().steps[ahead].end) {
      keepStudentWork({ toStep: ahead });
      return turnAt(ahead);
    }
    return seekTo(target);
  }

  function resume() {
    if (formFocus?.signal.aborted) formFocus = new AbortController();
    speech?.resume();
    cueClock?.release('tour');
    update({ status: 'playing', message: '' });
  }

  function nextStep() {
    const from = current.stepIndex;
    const next = (from + 1) % tour.steps.length;
    const finished = keepStudentWork({ toStep: next });
    if (finished) finishTurn(from, next, finished, whole);
    else playStep(next);
  }

  /**
   * Finish the turn of step `stepIndex` in sight, then play step `next`: the turn's scene with the student's work (the
   * task's records the tour's again), then the turn's `complete` made through the Studio as the tour's own actions (a
   * change applied, a run, a version, a comparison). Should the Studio not make one, the next step's scene, which holds
   * the result, shows it anyway.
   */
  async function finishTurn(stepIndex, next, finished, studentWork) {
    stopCue();
    const run = token;
    if (highlighted) setHighlight(null);
    update({ status: 'playing', subtitle: '', message: finished });
    finishing = { run, stepIndex, done: 0, acting: false, whole: studentWork };
    try {
      await showScene(run, scenes[stepIndex].end, sceneOrder(stepIndex, 'end'));
      // Its presses keep the tour's pace on a time of their own, which Pause holds as it holds a cue's.
      const finishTime = cueTimeline(clock, { rate: current.speed });
      cueClock = finishTime;
      if (current.status === 'paused') finishTime.hold('tour');
      for (const entry of completeActions(tour.steps[stepIndex].turn.complete)) {
        finishing.acting = true;
        await within(run, completeAction(entry, finishTime));
        finishing.acting = false;
        finishing.done += 1;
      }
    } catch (error) {
      if (error === stale || !isCurrent(run)) return;
      // A run or comparison that did not finish: stopped by the student (Cancel) or failed. The tour goes back to the
      // turn, paused, with all of the student's work; Continue tries again.
      warn('The tour could not finish the turn, so it waits in the turn:', error);
      kept = finishing.whole;
      finishing = null;
      backToTurn(stepIndex, messages.notFinished);
      return;
    }
    finishing = null;
    playStep(next, finished);
  }

  /** Show the turn of step `stepIndex` again, with `message` in the status. */
  async function backToTurn(stepIndex, message) {
    await turnAt(stepIndex);
    if (current.status === 'your-turn' && current.stepIndex === stepIndex) update({ message });
  }

  /**
   * One action of a turn's `complete` (completeActions), made as the tour's own: a change applied; a run, a comparison
   * or a version through the same visible presses as in a cue (hostActions), on `cueTime`, with no words to wait for.
   */
  async function completeAction(entry, cueTime) {
    if (entry.change) {
      // A change the Studio refuses on the design on screen is in the next step's scene all the same.
      if (!host.apply(changeDesign(host.design(), entry.change, studio))) warn('The Studio refused a change of the turn\'s complete:', entry);
      return;
    }
    const action = ['run', 'compare', 'version'].find(key => key in entry);
    const context = { index: -1, cueTime, anchors: { fill: [], submit: undefined } };
    await hostActions[action](entry[action], entry, context);
  }

  /** Forget the student's kept work: the tour shows its own design from then on. */
  function dropStudentWork() {
    kept = [];
    shownOps = [];
    update({ kept: false, differs: false });
  }

  /** What the one main button does in each status. Start again starts from the tour's own design. */
  const onPlay = {
    ready: () => playStep(0),
    // While the cue that opens the turn plays, the main button is Continue: it ends the cue and goes on.
    playing: () => { if (current.turnOpen) nextStep(); },
    paused: resume,
    'took-over': () => {
      keepStudentWork();
      playFrom(current.stepIndex, current.cueIndex);
    },
    'your-turn': nextStep,
    finished: () => {
      dropStudentWork();
      playStep(0);
    },
    failed: nextStep,
  };

  /** Run `move`, which shows another scene, after keeping the student's work. */
  const keeping = move => (...args) => {
    keepStudentWork();
    move(...args);
  };

  const unlessDisposed = action => (...args) => { if (!disposed) action(...args); };

  return {
    state,
    play: unlessDisposed(() => onPlay[current.status]()),
    pause: unlessDisposed(() => {
      if (current.status !== 'playing') return;
      formFocus?.abort();
      speech?.pause();
      cueClock?.hold('tour');
      update({ status: 'paused' });
    }),
    changeInFlight,
    /** Where the tour is and how long it is, in ms at speed 1 (see tourTimeline), and its timeline's steps. */
    position,
    timeline,
    seek: unlessDisposed(time => { if (current.status !== 'ready') seekTo(time); }),
    skip: unlessDisposed(delta => { if (current.status !== 'ready') skip(delta); }),
    replayStep: unlessDisposed(keeping(() => playStep(current.stepIndex))),
    previousStep: unlessDisposed(keeping(() => playStep(Math.max(0, current.stepIndex - 1)))),
    goToStep: unlessDisposed(id => {
      const index = tour.steps.findIndex(step => step.id === id);
      if (index >= 0) playStep(index, keepStudentWork({ toStep: index }));
    }),
    /**
     * Put the tour's design back: forget the student's kept work and show the tour's own design where the tour is,
     * its turn at a turn, else the same moment of the narration.
     */
    restoreTourDesign: unlessDisposed(() => {
      dropStudentWork();
      if (turnStatuses.has(current.status)) turnAt(current.stepIndex);
      else if (current.status !== 'ready') seekTo(position(), { keepWork: false });
    }),
    /**
     * Change the student's Speed at once, in the cue that plays (or is paused, or waits on a run, or finishes a turn):
     * the cue's time runs at the new rate from now on, so its anchors, subtitles, typing, holds, waits and pause move
     * with it, and the narration plays at the new rate from where it is. Nothing is replayed or skipped.
     */
    setSpeed: unlessDisposed(rate => {
      if (!tourSpeeds.includes(rate)) return;
      update({ speed: rate });
      cueClock?.setRate(rate);
      speech?.setSpeed?.(rate * speechSpeed);
    }),
    /**
     * Read the turn's instructions again: play the cue that opens the turn (its narration and subtitles, no actions)
     * without moving the tour, which stays in the turn. Anything that moves the tour stops it.
     */
    readTurnAgain: unlessDisposed(() => {
      const cue = tour.steps[current.stepIndex].cues.find(candidate => candidate.opens_turn);
      if (!turnStatuses.has(current.status) || !cue) return;
      stopCue();
      const run = token;
      const cueTime = cueTimeline(clock, { rate: current.speed });
      cueClock = cueTime;
      const follow = {
        hold: () => cueTime.hold('audio'), release: () => cueTime.release('audio'), at: seconds => cueTime.set(seconds * 1000 / speechSpeed),
      };
      speech = speaker.speak(cue, { speed: current.speed * speechSpeed, from: 0, follow });
      const marks = (speech.words ?? []).map(([offset, start]) => [offset, start * 1000 / speechSpeed]);
      showSubtitles(run, cue.say, speech.duration * 1000 / speechSpeed, cueTime, marks, false);
      within(run, speech.done).then(() => {
        speech = null;
        update({ subtitle: '' });
      }, () => {});
    }),
    studentChanged: unlessDisposed(() => {
      const finish = finishingNow();
      if (finish) {
        // The Studio reporting the tour's own run, comparison or press while it is under way.
        if (finish.acting && current.status === 'playing') return;
        // The student changed something while the tour finished the turn: back to the turn, with their work.
        keepStudentWork();
        backToTurn(finish.stepIndex, messages.tookOver);
        return;
      }
      // While the turn is open its instructions play on: working in it is what the student is asked to do.
      if (current.turnOpen) update({ kept: true });
      else if (current.status === 'playing' || current.status === 'paused') {
        stopCue();
        update({ status: 'took-over', message: messages.tookOver });
      } else if (current.status === 'your-turn' || current.status === 'finished') {
        update({ kept: true });
      }
    }),
    dispose() {
      stopCue();
      disposed = true;
    },
  };
}

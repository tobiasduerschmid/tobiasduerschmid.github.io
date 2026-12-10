/**
 * The guided tour's panel on a tour page (`_includes/architecture-studio-tour.html`): it reads the page's tour script,
 * plays it in the live Studio through `host` (tour-host.mjs) and shows the player's state: the step line
 * (*Tour step N of M · title*), the subtitle, the status, the *Your turn* block, and the control bar of the narration
 * players (editor-tour-bar.mjs): the position line, the main button whose name follows the player (Start tour, Pause,
 * Play, Continue, Start again), Back and Forward 5 seconds, Previous step, Replay step, the time, Steps, Transcript,
 * Speed and mute (only when the script names a recording); then Exit tour and Hide tour panel; and, before the start
 * and at the end, *More guided tours*, the links to the other tours' pages that the page lists. On a phone the
 * subtitle, the main button, the skips and the time stay; the position line and the other controls sit behind one
 * disclosure button, More.
 *
 * *Your turn* shows a step's `try` text, or its `turn` (tour-turns.mjs) through editor-tour-turn.mjs: the task, its
 * steps, the checklist (Done or Open in words, read again on the live Studio whenever the design changes, a run's
 * results come or a comparison is shown, each new Done said once), "Continue finishes what is still open." and the
 * questions as radio groups with their feedback. The turn's `show` is ringed while it is open. Continue finishes what
 * is open (the player, tour-player.mjs) and the status says what the tour finished.
 *
 * What the student does is theirs for the rest of the tour (the player keeps it, tour-delta.mjs): while there is any,
 * the panel says *Your changes are kept.* with *Put the tour's design back*, and, where their work can change the
 * results, that their numbers can differ from the ones the narration says, and, where a scene cannot take part of
 * their work, which part it shows the tour's for. Two things ask first, in the panel (editor-tour-confirm.mjs, which
 * pauses the tour and starts on the answer that loses nothing): putting the tour's design back or starting again with
 * work kept, and any step that shows another scene while a requirement form holds the student's unsaved edits (a form
 * the tour itself is filling in is not theirs).
 *
 * The panel never takes focus on its own initiative: the main button keeps it while its name changes. Two exceptions:
 * when a tour action removes, hides or makes inert the control that had focus (a sheet opens over the canvas or
 * closes), focus goes to the main button; and a question the student's press asks takes focus until it is answered.
 * The status (a polite live region, seen by screen readers only) announces a new step, the student's turn, whether
 * the numbers can differ, and the messages; the messages that need seeing also show in the panel. The subtitle is a
 * polite live region while no recording is heard.
 *
 * The current step is kept in the address (`#step=<id>`, with history.replaceState); opening the page with a known
 * step shows that step's first scene, paused.
 */
import { checkTour, tourMinutes, tourScenes } from './tour-spec.mjs';
import { createTourPlayer } from './tour-player.mjs';
import { silentSpeaker } from './tour-speech.mjs';
import { findTourTarget } from './tour-targets.mjs';
import { createTourHighlight } from './tour-highlight.mjs';
import { createTourSound } from './editor-tour-sound.mjs';
import { mountTourBar } from './editor-tour-bar.mjs';
import { createPanelConfirm } from './editor-tour-confirm.mjs';
import { mountTurnBlock } from './editor-tour-turn.mjs';
import { mountTourFullScreen } from './editor-tour-full-screen.mjs';
import { closedByStudent, fillTourForm, reopenScene } from './tour-form.mjs';
import { createControlPerformer } from './tour-controls.mjs';

const mainButtonNames = {
  ready: 'Start tour', playing: 'Pause', paused: 'Play', 'took-over': 'Continue', 'your-turn': 'Continue',
  finished: 'Start again', failed: 'Continue',
};
const turnStatuses = new Set(['your-turn', 'finished']);
const differsText = 'Your design differs from the tour\'s, so your numbers can differ from the ones you hear.';
/** The questions the panel asks before a step would lose something of the student's. */
const questions = {
  draft: { text: 'You have a requirement that is not saved. Going on discards it.', yes: 'Discard it and go on', no: 'Keep editing' },
  restore: { text: 'Put the tour\'s design back? Your changes in this tour are set aside.', yes: 'Put it back', no: 'Keep my changes' },
  startAgain: { text: 'Start again from the tour\'s own design? Your changes in this tour are set aside.', yes: 'Start again', no: 'Keep my changes' },
};
const unreadable = 'This step of the tour could not be shown.';
const soundFailed = 'The narration\'s sound could not be played. The tour continues with subtitles.';
/** The host's calls that change what is on screen, and so may hide the control that has focus. */
const visibleActions = ['show', 'apply', 'openView', 'openScope', 'select', 'setOverlay', 'run', 'compare', 'newVersion', 'openVersion'];

/** The player's clock: the page's own time and timers. */
const pageClock = {
  now: () => performance.now(),
  after(milliseconds, callback) {
    const timer = setTimeout(callback, milliseconds);
    return () => clearTimeout(timer);
  },
};

/** "9 steps, about 8 minutes": the tour's length, from the length of its timeline (ms), the bar's total. */
function tourLength(tour, total) {
  const minutes = tourMinutes(total);
  return `${tour.steps.length} steps, about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** Set `element`'s text unless it already reads so, so a live region does not announce the same words again. */
function showText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** The step named in the page's address (`#step=<id>`), or null. */
function stepInAddress(location) {
  return new URLSearchParams(location.hash.slice(1)).get('step');
}

/**
 * Whether a keydown in the tour panel toggles Play / Pause: K, or Space where focus is on no control of its own
 * (a control keeps Space for itself, so Space on the main button presses it once, and the Transcript scrolls with it).
 * Never in a text field or a list.
 */
function isPlayPauseKey(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return false;
  if (event.key === 'k' || event.key === 'K') return true;
  return event.key === ' ' && !event.target.closest('button, a, summary, [data-studio-tour-transcript]');
}

/** Mount the tour of the page's script on the Studio `root`, played through `host` (createTourHost). */
export function mountStudioTour(root, host) {
  const document = root.ownerDocument;
  const window = document.defaultView;
  const panel = root.querySelector('[data-studio-tour-panel]');
  const find = name => panel.querySelector(`[data-studio-tour-${name}]`);
  const mainButton = find('play');
  const stepLine = find('step');
  const about = find('about');
  const subtitle = find('subtitle');
  const message = find('message');
  const status = find('status');
  const turn = find('turn');
  const tryText = find('try');
  const task = find('task');
  const readAgain = find('read-again');
  // A turn's task, checks and questions (editor-tour-turn.mjs), read from the live Studio.
  const turnBlock = mountTurnBlock(task, { status: find('turn-status'), context: () => host.turnContext() });
  const differs = find('differs');
  const keptLine = find('kept');
  const notCombined = find('not-combined');
  const restore = find('restore');
  const controls = find('controls');
  const previous = find('previous');
  const replay = find('replay');
  const stepsPopover = panel.querySelector('.studio-tour-steps');
  const stepsCurrent = find('steps-current');
  const stepList = find('step-list');
  const speed = find('speed');
  const openStudio = find('open-studio');
  // The other tours' links (the page lists them only when there are others), offered before the start and at the end.
  const otherTours = find('others');
  const exit = find('exit');
  const hideButton = find('hide');
  const moreButton = find('more');
  const transcript = find('transcript');
  panel.hidden = false;

  let tour;
  let scenes;
  try {
    tour = checkTour(JSON.parse(root.querySelector('[data-studio-tour-spec]').textContent));
    scenes = tourScenes(tour, host.studio);
  } catch (error) {
    console.error('The guided tour\'s script has a fault:', error);
    showText(message, unreadable);
    message.hidden = false;
    showText(status, unreadable);
    controls.hidden = true;
    return;
  }
  // Skip to tour leads to the main button, so it shows only once there is a tour to play.
  root.querySelector('[data-studio-tour-skip-link]').hidden = false;

  const stepName = index => `Tour step ${index + 1} of ${tour.steps.length}`;
  // What the status says about the recording: once, when it fails, until the next step.
  let soundMessage = '';
  let shownStep = -1;
  const sound = tour.media?.audio && tour.media?.timing
    ? createTourSound({ tour, clock: pageClock, base: document.baseURI, onFallback: () => {
      soundMessage = soundFailed;
      render(player.state());
    } })
    : null;

  const highlight = createTourHighlight(root, {
    find: target => findTourTarget(root, target, host.elementFor),
    // A label keeps off the Studio's panels, the tour's own included, so it never covers a control.
    avoid: () => [...root.querySelectorAll('[data-studio-float]')],
    warn: panel.hasAttribute('data-studio-tour-warnings'),
  });

  /**
   * `action`, after which focus goes to the main button if the action took it from a control in the Studio: the control
   * was removed, hidden (a sheet closed) or made inert (a sheet opened over the canvas), so focus would fall to the
   * page. The tour does not move focus otherwise.
   */
  const keepingFocus = action => (...args) => {
    const before = document.activeElement;
    const inStudio = before && root.contains(before) && !panel.contains(before);
    const result = action(...args);
    const lost = !before?.isConnected || before.closest('[hidden], [inert]') || document.activeElement === document.body;
    if (inStudio && lost && !mainButton.closest('[hidden]')) mainButton.focus({ preventScroll: true });
    return result;
  };
  const warnings = panel.hasAttribute('data-studio-tour-warnings');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Where a press puts a new element on the canvas is the Studio's to choose: the layout is not part of the change.
  const printed = ({ diagramLayout, ...design }) => host.studio.printDesign(design);
  const sameDesign = (a, b) => printed(a) === printed(b);

  /**
   * Give focus back to `element`, which had it before a press of the tour's took it; to no element when none had it.
   * A control of the Studio that the press removed, hid or made inert (a view closed) cannot take it back: focus goes
   * to the main button then, as for any tour action.
   */
  function refocus(element) {
    if (!element || element === document.body) document.activeElement?.blur();
    else if (element.isConnected && !element.closest('[hidden], [inert]')) element.focus({ preventScroll: true });
    else if (root.contains(element) && !panel.contains(element) && !mainButton.closest('[hidden]')) mainButton.focus({ preventScroll: true });
  }

  // How many forms saved as a whole the tour is filling in now: a requirement or scenario form open meanwhile is the
  // tour's own, not the student's draft (`studentHasDraft`).
  let tourForms = 0;
  /** Whether a requirement or scenario form holds the student's own unsaved edits, not a form the tour is filling in. */
  const studentHasDraft = () => tourForms === 0 && host.hasUnsavedForm();
  /** fillTourForm, counting a form saved as a whole as the tour's while it is filled in. */
  async function fillAsTour(by, options) {
    const whole = by.submit !== undefined;
    if (whole) tourForms += 1;
    try {
      return await fillTourForm(by, options);
    } finally {
      if (whole) tourForms -= 1;
    }
  }

  /** The options of fillTourForm that every press of the tour shares: the page, its finder, the tour's act, focus and motion. */
  const formOptions = () => ({
    document,
    find: (target, within) => findTourTarget(within ?? root, target, host.elementFor),
    act: host.act, refocus, instant: reducedMotion.matches,
  });

  /**
   * Make the change whose result is `design` through the Studio's own form, as `by` says (tour-form.mjs), at the pace
   * of `showing.wait`, saving when the narration reaches `by.submit_at` (`showing.untilSubmit`). The tour moves no
   * focus: what a press or the opening form takes goes back.
   * - A form with the student's unsaved edits stays theirs: the tour does not open its form, and applies the change.
   * - The student closing the tour's form while it is filled in is a change of theirs: the tour pauses as for any.
   * - Should a target be missing, the form refuse to save, or save something else, the change is applied as the
   *   script writes it, so the tour stays right, and development and test builds warn.
   */
  async function changeBy(by, design, showing) {
    if (host.hasUnsavedForm()) return host.apply(design);
    const outcome = await fillAsTour(by, { ...formOptions(), ...showing });
    if (outcome === closedByStudent) {
      player.studentChanged();
      return true;
    }
    if (!outcome && sameDesign(host.design(), design)) return true;
    if (warnings) {
      console.warn('The guided tour\'s form did not make the change, so the script\'s change is applied:',
        outcome ?? 'the form saved a different design', by);
    }
    return host.apply(design);
  }

  const tourHost = {
    ...host,
    ...Object.fromEntries(visibleActions.map(name => [name, keepingFocus(host[name])])),
    changeBy,
    // The one way a scene is brought on screen (a seek, a step chosen, Replay step, a reload, a turn): its design, view,
    // selection, overlays and results by the host, then what the tour had opened by then and not closed, pressed open
    // again at once.
    show: async scene => {
      await keepingFocus(host.show)(scene);
      reopenScene(scene, formOptions());
    },
    // Every other action that presses Studio controls (tour-controls.mjs); its direct call is the fallback.
    perform: createControlPerformer(root, host, {
      formOptions, sameDesign, fill: fillAsTour, studentClosed: () => player.studentChanged(),
      warn: (...args) => { if (warnings) console.warn(...args); },
    }),
    highlight: (target, label, options) => (target ? highlight.show(target, label, options) : highlight.clear()),
    pulse: () => highlight.pulse(),
  };

  /**
   * What the status says for `state`, only what is true now: while a step plays or is paused, the step (after the
   * player's message, such as the design being back); otherwise the player's message, such as the student's turn.
   */
  let differsSaid = false;
  function announcement(state) {
    if (state.status === 'ready') return '';
    const step = tour.steps[state.stepIndex];
    const stepNow = state.status === 'playing' || state.status === 'paused' ? `${stepName(state.stepIndex)}: ${step.title}.` : '';
    // That the numbers can differ is said when it becomes true, not again at every step.
    const differsNews = state.differs && !differsSaid ? differsText : '';
    differsSaid = state.differs;
    return [state.message, differsNews, state.notCombined, soundMessage, stepNow].filter(Boolean).join(' ');
  }

  function renderSteps(state) {
    showText(stepsCurrent, `${stepName(state.stepIndex)} · ${tour.steps[state.stepIndex].title}`);
    [...stepList.querySelectorAll('button')].forEach((choice, index) => {
      if (index === state.stepIndex) choice.setAttribute('aria-current', 'step');
      else choice.removeAttribute('aria-current');
    });
  }

  function renderTranscript(step) {
    transcript.replaceChildren(...step.cues.map(cue => {
      const paragraph = document.createElement('p');
      paragraph.textContent = cue.say;
      return paragraph;
    }));
  }

  function render(state) {
    const step = tour.steps[state.stepIndex];
    const started = state.status !== 'ready';
    // The turn is on screen at the step's end, and already while the cue that opens it reads its instructions.
    const turnShown = turnStatuses.has(state.status) || state.turnOpen;
    if (shownStep !== state.stepIndex) {
      if (shownStep >= 0) soundMessage = '';
      shownStep = state.stepIndex;
      renderTranscript(step);
    }
    const address = `#step=${encodeURIComponent(step.id)}`;
    if (started && window.location.hash !== address) window.history.replaceState(window.history.state, '', address);
    showText(stepLine, started ? `${stepName(state.stepIndex)} · ${step.title}` : tour.title);
    about.hidden = started;
    showText(subtitle, state.subtitle);
    subtitle.setAttribute('aria-live', sound?.heard() ? 'off' : 'polite');
    // The turn's message is the try text, shown in its own block.
    const shownMessage = [turnShown ? '' : state.message, soundMessage].filter(Boolean).join(' ');
    showText(message, shownMessage);
    message.hidden = !shownMessage;
    turn.hidden = !turnShown;
    showText(tryText, step.try ?? '');
    tryText.hidden = step.try === undefined;
    task.hidden = !(turnShown && step.turn);
    if (turnShown && step.turn) turnBlock.show(step.turn, state.stepIndex, { last: state.stepIndex === tour.steps.length - 1 });
    else turnBlock.hide();
    differs.hidden = !state.differs;
    keptLine.hidden = !state.kept;
    showText(notCombined, state.notCombined);
    notCombined.hidden = !state.notCombined;
    bar?.render(state, mainName(state));
    readAgain.hidden = !(turnStatuses.has(state.status) && step.cues.some(cue => cue.opens_turn));
    previous.hidden = !started;
    replay.hidden = !started;
    openStudio.hidden = state.status !== 'finished';
    if (otherTours) otherTours.hidden = started && state.status !== 'finished';
    exit.hidden = state.status === 'finished';
    renderSteps(state);
    showText(status, announcement(state));
  }

  let bar = null;
  const player = createTourPlayer({
    tour, scenes, studio: host.studio, host: tourHost,
    speaker: sound?.speaker ?? silentSpeaker(pageClock), clock: pageClock, onChange: render,
    warn: (...args) => { if (warnings) console.warn(...args); },
  });
  const confirm = createPanelConfirm(panel, { fallback: () => mainButton });

  /**
   * `move`, a step that shows another scene, once the student has agreed to lose a requirement form's unsaved edits,
   * if one holds any (`also`, a question asked after that one). Their saved work is kept whatever they do.
   */
  async function asking(move, also = null) {
    // A form the tour is filling in is the tour's, not the student's: nothing of theirs is lost.
    const studentDraft = host.hasUnsavedForm() && !player.changeInFlight();
    if (studentDraft && !await ask(questions.draft)) return;
    if (also && !await ask(also)) return;
    move();
  }

  /** Ask `question` in the panel; the tour does not play on under an open question. */
  function ask(question) {
    player.pause();
    return confirm.ask(question);
  }

  bar = mountTourBar({
    panel, player, sound, onSound: () => render(player.state()), guard: move => asking(move),
    stepTitles: tour.steps.map(step => step.title),
  });

  /** The main button's name: the player's status's, but Continue while the cue that opens a turn plays. */
  const mainName = state => (state.turnOpen && state.status === 'playing' ? 'Continue' : mainButtonNames[state.status]);

  // Start tour, Start again and a first Play enter the Studio's Full screen mode (editor-tour-full-screen.mjs).
  const fullScreen = mountTourFullScreen(root);
  exit.addEventListener('click', () => fullScreen.release());
  openStudio.addEventListener('click', () => fullScreen.release());
  otherTours?.addEventListener('click', event => {
    if (event.target.closest('a')) fullScreen.release();
  });
  const togglePlay = () => {
    const { status: now, kept } = player.state();
    if (now === 'playing') player.pause();
    else if (now === 'paused' || now === 'ready') {
      if (now === 'ready') fullScreen.start();
      else fullScreen.play();
      player.play();
    } else {
      asking(() => {
        if (now === 'finished') fullScreen.start();
        player.play();
      }, now === 'finished' && kept ? questions.startAgain : null);
    }
  };
  mainButton.addEventListener('click', () => {
    const now = player.state();
    if (now.turnOpen && now.status === 'playing') asking(() => player.play());
    else togglePlay();
  });
  readAgain.addEventListener('click', () => player.readTurnAgain());
  previous.addEventListener('click', () => asking(() => player.previousStep()));
  replay.addEventListener('click', () => asking(() => player.replayStep()));
  restore.addEventListener('click', () => asking(() => player.restoreTourDesign(), questions.restore));
  stepList.replaceChildren(...tour.steps.map(step => {
    const item = document.createElement('li');
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.textContent = step.title;
    choice.addEventListener('click', () => {
      stepsPopover.open = false;
      stepsPopover.querySelector('summary').focus({ preventScroll: true });
      asking(() => player.goToStep(step.id));
    });
    item.append(choice);
    return item;
  }));
  speed.addEventListener('change', () => player.setSpeed(Number(speed.value)));
  // On a phone the panel shows the subtitle and the playback; More shows its other controls (CSS hides them).
  moreButton.addEventListener('click', () => {
    const open = panel.classList.toggle('is-more-open');
    moreButton.setAttribute('aria-expanded', String(open));
  });
  hideButton.addEventListener('click', () => {
    const chip = panel.classList.toggle('is-chip');
    hideButton.textContent = chip ? 'Show tour panel' : 'Hide tour panel';
    hideButton.setAttribute('aria-expanded', String(!chip));
  });
  panel.addEventListener('keydown', event => {
    if (!isPlayPauseKey(event)) return;
    const { status: now } = player.state();
    if (now !== 'playing' && now !== 'paused') return;
    event.preventDefault();
    togglePlay();
  });
  host.onStudentChange(() => player.studentChanged());
  // A turn's checks are read again when the design changes, a run's results come and a comparison is shown.
  host.onStudentChange(() => turnBlock.refresh());
  host.onEvidence?.(() => turnBlock.refresh());
  showText(about, `${tour.summary} ${tourLength(tour, player.timeline().total)}.`);
  render(player.state());

  // A step named in the address opens at its first scene, paused: nothing plays before the student presses Play.
  const named = stepInAddress(window.location);
  if (tour.steps.some(step => step.id === named)) {
    player.goToStep(named);
    player.pause();
  }
}

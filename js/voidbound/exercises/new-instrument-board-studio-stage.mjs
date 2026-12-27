/**
 * Exercise 2's stage: Architecture Studio in mission mode, drawing the game's pipeline as cards in rows with plain
 * pipes, items moving through it (tmp/stargazer-exercise-2/studio-interface.md). The game's design stays the truth: the
 * Studio asks the game's guard before every edit the student makes on the diagram, reports the edits it made, and after
 * every change of the game's state is given the game's design again (`replaceDesign`), with its folds, names, notes, the
 * kinds of data on its pipes and the replay's marks (`showFlow`). Pure parts: new-instrument-board-studio.mjs.
 *
 * mountStudioStage(container, { emit, hear }) → { show(model), openView(view), view(), highlight(target), describe(),
 *   dispose() }
 * - `show(model)`: { phase, design, sources, goal, open, views, guard, recording, flow, doubled, notes, patch } as the board's
 *   state has it now. A change of phase or of the views offered loads the Studio again with its mission; any other
 *   change is sent to the loaded one.
 * - `emit(detail)`: the board's own events (board-view.mjs): `select` with `{ pipe: 'from->to' }`, `{ box: id }` or
 *   `{ fold: id }`, and `view`.
 * The game's design is the truth: after any edit, undo or redo (the stage's or the board's Undo key), the stage is
 *   given the game's design again, so the Studio's own history can never leave it showing something else.
 * - `hear(detail)`: what the student did on the stage, for the phase's logic: `{ kind: 'edit', edits }` (the game's edits,
 *   made as one), `{ kind: 'refused', edit, code, sentence }`, `{ kind: 'undo' }`, `{ kind: 'redo' }`.
 */
import { element, button } from '../board-dom.mjs';
import { mountExerciseStudio } from '../exercise-studio.mjs';
import { fitIfCut, hideStudioChrome } from '../board-studio-fallbacks.mjs';
import { dressFrame, plainLook } from '../board-ship-look.mjs';
import { filterOf, fromStudioEdit, gameEditsOf, gameId, pipeEnds, pipeKey, studioDesign, studioId, studioPipeline, timelineOf } from './new-instrument-board-studio.mjs';

/**
 * The stage's views, the board's names for them and the Studio's. Exercise 2 offers the pipeline only: the deployment
 * view cannot hold the whole design at a readable size, so "Runs on" is a control in Kite's column.
 */
export const STAGE_VIEWS = Object.freeze({ pipeline: 'Pipeline', 'runs-on': 'Runs on' });
const STUDIO_VIEWS = Object.freeze({ pipeline: 'topology', 'runs-on': 'deployment-diagram' });
const BOARD_VIEWS = Object.freeze({ topology: 'pipeline', 'deployment-diagram': 'runs-on' });

// A phone held upright: the whole chain fitted would be too small to read, so the cards keep their size and the student
// pans the stage (the Studio's own drag); wider windows fit the whole chain.
const upright = () => matchMedia('(max-width: 40em)');

/** The cards' second lines: each Match's window, and the walk's captions that stay under a box (Understand). */
const notesOf = model => ({ ...model.notes, ...Object.fromEntries(Object.entries(model.captions ?? {}).map(([id, words]) => [studioId(id), words])) });
/** The cards' names: the pipeline's own, with the phase's over them (no "A" in Understand). */
const namesOf = (pipeline, model) => ({ ...pipeline.names, ...Object.fromEntries(Object.entries(model.names ?? {}).map(([id, words]) => [studioId(id), words])) });
/** Kite's patch while it stays: a dashed line, not a pipe, from the optical camera whose file Report reads (studio-interface.md, round 6). */
const bypassOf = model => (model.patch ? [{ id: 'kites-patch', from: 'camera', to: 'report', label: 'Kite’s patch: reads the raw file' }] : []);

/** The least size of a card's name, in px: exercise 1's names at 1280 by 720. */
const READABLE_NAME_PX = 12.7;

/** Whether items move on the stage in `phase`. */
const moves = phase => phase === 'design' || phase === 'review';

/** The keys `setPipeline` replaces, as JSON, for the pipeline and model drawn now. */
const pipelineKeys = (pipeline, model) => JSON.stringify({ folds: pipeline.folds, open: pipeline.open, names: namesOf(pipeline, model), notes: notesOf(model), kinds: { ...pipeline.kinds, ...model.kinds }, bypass: bypassOf(model), ...namingOf(model) });
/**
 * Which cards are named yet, and whether «source» and «sink» show: in Understand Kite names each box as his walk
 * reaches it, and the marks come with the heat camera in Design (studio-interface.md, Round 7, section 2).
 */
const namingOf = model => ({ unnamed: (model.unnamed ?? []).map(studioId), marks: model.marks ?? true, ports: model.ports ?? true, foldable: model.foldable ?? false });

/** The mission for a phase: Understand only moves (and that only once the pipes are read), Design every edit. */
function missionOf(model, pipeline) {
  const views = model.views.map(view => STUDIO_VIEWS[view]);
  return {
    show: {
      // Items move on the stage in Design and the review only, where they show what an edit or a replay does; in
      // Understand and Requirements the chain stands still (the stream instrument carries Understand).
      views, layout: 'rows', cards: 'pipeline', flow: moves(model.phase) ? 'simulator' : false, announce: false,
      ...(model.phase === 'design' ? {} : { edits: model.phase === 'understand' ? ['move'] : [] }),
      // The build bar holds the chosen box's Move as well as Filters; the Studio offers Filters only where inserting is open.
      menu: false, run: false, palette: true, properties: false, banner: false, help: false, toasts: false,
      notation: false, guide: false, assistant: false, overlays: false, more: false, results: [], history: true,
      canvas: false, fill: true, zoom: upright().matches ? 0.9 : 'fit',
    },
    // Connect with no box to go to: the bar names the box; Kite says what a second stream needs (x-two-ports).
    // A card's name never smaller than exercise 1's at 1280 by 720 (the stage pans instead); Match's second port is
    // "readings", and the legend says so (Studio round 11).
    pipeline: { ...pipeline, slow: 10, pipeMs: 50, readable: READABLE_NAME_PX, foldable: model.foldable ?? false,
      words: { connectNone: 'No box can take a pipe from {box}: every input port has a pipe already.', unpaired: 'without its readings' } },
  };
}

/**
 * The stage's and the instruments' styles, linked once into the page that shows the board. They live in their own
 * module (css/voidbound-board-pipeline.css); an @import in the board's styles would be read relative to every document
 * that copies those styles, the crew's face frames included.
 */
function linkStyles() {
  if (document.querySelector('link[data-ni-styles]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../../../css/voidbound-board-pipeline.css', import.meta.url).href;
  link.dataset.niStyles = '';
  document.head.append(link);
}

// The game's "still pictures" (html.still) or the reader's reduced motion: the stage shows counts and static bars.
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reducedMotion().matches || document.documentElement.classList.contains('still');

export function mountStudioStage(container, { emit, hear }) {
  linkStyles();
  // The setting can change while the stage is shown.
  const settings = new AbortController();
  const watching = new MutationObserver(() => sync());
  // The Studio fits the diagram only when it loads; the stage fits it again whenever a card would be cut off: after
  // the frame has settled at a new size, and after each change of the design or the folds. Focus stays where it was.
  const frameDocument = () => frameBox.querySelector('iframe')?.contentDocument ?? null;
  let refit = null;
  // `whole`: fit even when nothing is cut off (the room for the diagram grew, so it can be drawn larger).
  let wholePending = false;
  const fitSoon = ({ whole = false } = {}) => {
    clearTimeout(refit);
    if (upright().matches) return;
    whole = wholePending ||= whole;
    refit = setTimeout(() => {
      wholePending = false;
      const focused = document.activeElement;
      const fitted = whole ? (frameDocument()?.querySelector('[data-studio-diagram-fit]')?.click(), true) : fitIfCut(frameDocument());
      if (fitted && focused?.isConnected && focused !== document.activeElement) focused.focus({ preventScroll: true });
    }, 250);
  };
  const resizing = new ResizeObserver(() => fitSoon({ whole: true }));
  watching.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  reducedMotion().addEventListener('change', () => sync(), { signal: settings.signal });
  // Turned between upright and wider, the Studio loads again with the other zoom.
  upright().addEventListener('change', () => { if (model) { key = null; api.show(model); } }, { signal: settings.signal });
  const root = element('div', '', 'ni-studio-stage');
  const views = element('div', '', 'ni-stage-views');
  const frameBox = element('div', '', 'ni-studio-frame');
  // Sophia's opening: the report, large, in the diagram's place; the Studio loads behind it, unseen.
  const opening = element('section', '', 'ni-opening-report');
  opening.setAttribute('aria-labelledby', 'ni-opening-title');
  opening.hidden = true;
  root.append(views, opening, frameBox);
  resizing.observe(frameBox);
  container.append(root);
  let studio = null, handle = null, key = null, model = null, view = 'pipeline';
  let sent = { design: null, pipeline: null, flow: null, motion: null };
  /** The Studio model of the design on screen now, with the palette of its goal. */
  const modelOf = m => studioDesign(m.design, { sources: m.sources, measuredOn: m.recording,
    palette: studioPipeline(m.design, { built: m.built, sources: m.sources, goal: m.goal }).palette.map(entry => filterOf(entry.type)) });
  // The guard asks the model on screen now, so a later state's guard is used without loading the Studio again.
  const guard = edit => model?.guard?.(edit) ?? true;

  // The Studio's events, read here and not passed on as they are: the board hears its own shapes.
  frameBox.addEventListener('studio-event', event => {
    event.stopPropagation();
    const detail = event.detail;
    if (detail.kind === 'select') {
      const target = detail.target;
      if (!target) return;
      if (target.kind === 'connection') { const ends = pipeEnds(target.id); if (ends) emit({ kind: 'select', target: { pipe: `${ends.from}->${ends.to}` } }); }
      else if (target.kind === 'instance') emit({ kind: 'select', target: { box: gameId(target.id) } });
      else if (target.kind === 'fold') emit({ kind: 'select', target: { fold: target.id } });
    } else if (detail.kind === 'fold') {
      if (detail.open) emit({ kind: 'select', target: { fold: detail.id } });
    } else if (detail.kind === 'view') {
      view = BOARD_VIEWS[detail.view] ?? view;
      renderViews();
      emit({ kind: 'view', view });
    } else if (detail.kind === 'edit') {
      const edit = detail.edit;
      if (edit.op === 'undo' || edit.op === 'redo') return hear({ kind: edit.op });
      const made = edit.op === 'batch' ? edit.edits : [edit];
      // The open palette takes half the stage's height and the fitted diagram shrinks with it: once a filter is placed,
      // the palette closes (one press on Filters opens it again).
      if (made.some(one => one.op === 'insert')) {
        frameDocument()?.querySelector('[aria-label="Close Filters"]')?.click();
        fitSoon({ whole: true });
      }
      const edits = gameEditsOf(made, model.design);
      if (edits.length) hear({ kind: 'edit', edits });
    } else if (detail.kind === 'refused') {
      const ours = fromStudioEdit(detail.edit ?? {});
      hear({ kind: 'refused', edit: ours?.many ? ours.many[0] : ours, code: detail.code, sentence: detail.sentence });
    }
  });

  function renderViews() {
    const offered = model?.views ?? ['pipeline'];
    views.hidden = offered.length < 2;
    views.replaceChildren(...offered.map(id => {
      const pressed = button(STAGE_VIEWS[id], () => openView(id), 'board-view-button');
      pressed.setAttribute('aria-pressed', String(id === view));
      return pressed;
    }));
  }

  function load() {
    studio?.dispose();
    handle = null;
    sent = { design: null, pipeline: null, flow: null, motion: null };
    const design = modelOf(model);
    const pipeline = studioPipeline(model.design, { built: model.built, sources: model.sources, goal: model.goal, open: model.open });
    // What the loaded Studio holds is what it was given here, not the model at connect time: a change in between (the
    // patch kept while the Studio loads) is sent on connect.
    const loaded = { design: JSON.stringify(model.design), pipeline: pipelineKeys(pipeline, model) };
    studio = mountExerciseStudio(frameBox, {
      design, mission: missionOf(model, { ...pipeline, names: namesOf(pipeline, model), kinds: { ...pipeline.kinds, ...model.kinds }, notes: notesOf(model), bypass: bypassOf(model), ...namingOf(model),
        // Room under the row for what the walk shows in its pipes (Understand), so a sample moves nothing.
        ...(model.phase === 'understand' && { samples: true }) }), onApplied: () => {}, onReport: () => null,
      // A fault here is the game's own (its model or mission): it fails loudly, so a test sees it.
      onFault: sentence => console.error(`The stage's mission: ${sentence}`),
      onConnect(api) {
        try { connect(api); } catch (error) { console.error('studio stage', error); throw error; }
        // Exercise 1's blue glass on the diagram, before the stage shows (studio-interface.md, Round 7, section 1).
        return plainLook() ? null : dressFrame(frameBox.querySelector('iframe').contentDocument);
      },
    });
    function connect(api) {
        handle = api;
        hideStudioChrome(frameBox.querySelector('iframe')?.contentDocument, { pipeline: true });
        sent.design = loaded.design;
        sent.pipeline = loaded.pipeline;
        api.openView(STUDIO_VIEWS[view] ?? 'topology');
        sync();
    }
    const frame = frameBox.querySelector('iframe');
    if (frame?.studioExercise) frame.studioExercise.guard = edit => guard(edit);
  }

  /** The loaded Studio brought in line with the model: the design, the pipeline's keys, the marks, the motion. */
  function sync() {
    if (!handle || !model) return;
    const designNow = JSON.stringify(model.design);
    if (designNow !== sent.design) {
      handle.replaceDesign(modelOf(model));
      sent.design = designNow;
    }
    const pipeline = studioPipeline(model.design, { built: model.built, sources: model.sources, goal: model.goal, open: model.open });
    const pipelineNow = pipelineKeys(pipeline, model);
    if (pipelineNow !== sent.pipeline) { handle.setPipeline(JSON.parse(pipelineNow)); sent.pipeline = pipelineNow; }
    // The walk's samples under the pipes, sent once per change.
    const samplesNow = JSON.stringify(model.samples ?? {});
    if (samplesNow !== sent.samples && handle.showSample) {
      handle.clearSamples?.();
      for (const [connection, sample] of Object.entries(model.samples ?? {})) handle.showSample(connection, sample);
      sent.samples = samplesNow;
    }
    if (!moves(model.phase)) { fitSoon(); return; }
    const flowNow = model.flow ? JSON.stringify([designNow, model.doubled, model.recording === null, model.heat]) : 'none';
    if (flowNow !== sent.flow) {
      handle.showFlow(model.flow ? timelineOf(model.design, { recording: model.recording, doubled: model.doubled, heat: model.heat }) : null);
      sent.flow = flowNow;
    }
    const motion = still() ? 'still' : 'moving';
    if (motion !== sent.motion) { handle.flowMotion(motion); sent.motion = motion; }
    fitSoon();
  }

  /**
   * The report as the opening shows it (`opening`: { heading, under, rows: [{ line, count }], lit, found, onPress }), or
   * none. Each line is a button; nothing marks a wrong one until the student has found it (`found`: "found" after it).
   * Lines in `lit` glow while Sophia counts them.
   */
  function showOpening(report) {
    opening.hidden = !report;
    frameBox.classList.toggle('is-behind', Boolean(report));
    if (!report) { opening.replaceChildren(); delete opening.dataset.key; return; }
    // Rebuilt only when the report itself changes, so a key keeps the student's focus and the page its scroll.
    const key = JSON.stringify([report.heading, report.rows, report.lit]);
    if (opening.dataset.key !== key) {
      const focused = opening.contains(document.activeElement) ? document.activeElement.dataset.line : null;
      opening.dataset.key = key;
      const title = element('h3', report.heading, 'ni-opening-title');
      title.id = 'ni-opening-title';
      const list = element('ol', '', 'ni-opening-lines');
      for (const row of report.rows) {
        const item = element('li', '', 'ni-opening-line');
        const press = button('', () => report.onPress(row.line), 'ni-opening-key');
        press.dataset.line = String(row.line);
        press.dataset.count = String(row.count);
        // Lit in turn while Sophia counts: its place in that count, for the glow's delay (css/voidbound-board-pipeline.css).
        if (report.lit.includes(row.line)) { press.dataset.lit = ''; press.style.setProperty('--lit', report.lit.indexOf(row.line)); }
        item.append(press);
        list.append(item);
      }
      opening.replaceChildren(title, element('p', report.under, 'ni-opening-under'), list);
      if (focused) [...list.querySelectorAll('button')].find(press => press.dataset.line === focused)?.focus({ preventScroll: true });
    }
    // A line the student found says so in place (item 29), so nothing is redrawn under their eyes.
    for (const press of opening.querySelectorAll('.ni-opening-key')) {
      const found = (report.found ?? []).includes(Number(press.dataset.line));
      press.textContent = `Line ${press.dataset.line}: ${press.dataset.count}${found ? ' · found' : ''}`;
      press.toggleAttribute('data-found', found);
    }
  }

  function openView(next) {
    view = STAGE_VIEWS[next] ? next : 'pipeline';
    renderViews();
    handle?.openView(STUDIO_VIEWS[view]);
    emit({ kind: 'view', view });
  }

  const api = {
    show(next) {
      model = next;
      showOpening(model.opening);
      if (!model.views.includes(view)) view = 'pipeline';
      // A new phase, views, palette, order of the list's groups or camera loads the Studio again: `setPipeline` changes
      // neither the palette nor the rows (one per camera).
      const listed = studioPipeline(model.design, { built: model.built, sources: model.sources, goal: model.goal });
      const loadKey = JSON.stringify([model.phase, model.views, listed.palette.map(entry => entry.type), listed.groups.map(group => group.id), model.sources]);
      renderViews();
      if (loadKey !== key) { key = loadKey; load(); return; }
      sync();
    },
    openView,
    view: () => view,
    /** A replay pressed: the stage's motion from the start of its window, where the Studio can play it (`playFlow`). */
    play() { handle?.playFlow?.({ from: 0 }); },
    /** How far the played replay has got: { playing, progress } (0 to 1); not playing, the whole run. */
    progress() {
      const state = handle?.flowState?.();
      return state?.playing ? { playing: true, progress: state.progress ?? 1 } : { playing: false, progress: 1 };
    },
    /** Points at a box (`{ component: id }`) or a pipe (`{ pipe: 'from->to' }`); null takes it away. */
    highlight(target) {
      if (!handle) return;
      if (!target) return handle.clearHighlight?.();
      if (target.component) handle.highlight({ component: studioId(target.component) });
      else if (target.pipe) { const [from, to] = target.pipe.split('->'); handle.highlight({ connector: pipeKey(from, to) }); }
    },
    /** The stage in words, for its text alternative: the Studio's own summary of the flow, or the pipes in order. */
    describe() {
      const summary = handle?.flowState?.()?.summary;
      if (summary) return summary;
      if (!model) return '';
      // In the boxes' own names, as the stage shows them (play-through 3, item 10: it read "optical1-calibrateA").
      const { names } = studioPipeline(model.design, { built: model.built, sources: model.sources, goal: model.goal });
      const named = ref => (model.unnamed?.includes(ref) ? 'a box not named yet' : model.names?.[ref] ?? names[ref] ?? names[studioId(ref)] ?? ref);
      return `The pipeline: ${model.design.nodes.flatMap(node => node.in.map(ref => `${named(ref)} to ${named(node.id)}`)).join('; ')}.`;
    },
    dispose() {
      watching.disconnect();
      resizing.disconnect();
      clearTimeout(refit);
      settings.abort();
      studio?.dispose();
      root.remove();
    },
  };
  return api;
}

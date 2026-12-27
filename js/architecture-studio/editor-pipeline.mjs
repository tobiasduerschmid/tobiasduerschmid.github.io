/**
 * A pipeline stage: the Studio under a mission with `pipeline` (pipeline-mission.mjs), as a game's stage for the
 * pipes-and-filters style. It owns what the stage adds to the editor:
 *
 * - the drawing (pipeline-graph.mjs): a row per branch, closed folds as one card, stage names, plain pipes;
 * - the direct edits (pipeline-edits.mjs): a palette filter dropped on a pipe, or chosen and then a pipe chosen; a box
 *   dragged onto a pipe, or Move and then a pipe; Delete, which joins the chain behind the box; a folded branch dragged
 *   onto a processor. Every change of the design, these and the Studio's own, is asked of the page's `guard` first,
 *   and reported as the event `edit` or `refused` with its sentence;
 * - the flow: the simulator's first run moving on the stage (diagram-flow.mjs), restarted by every run, with the page's
 *   marks, holds and labels over it (`showFlow`).
 *
 * The editor calls the hooks it returns at its seams (editor.mjs, diagram-editor.mjs); `handle` is what the page's
 * handle adds.
 */
import { applyPipelineEdit, describeChange, editSentence, pipeKey } from './pipeline-edits.mjs';
import { foldOf, foldsAfter, pipelineSources, stageName, withPipeline } from './pipeline-mission.mjs';
import { pipelineGraph } from './pipeline-graph.mjs';
import { indexTimeline, readTimeline, withAnnotations } from './flow-timeline.mjs';
import { mountDiagramFlow } from './diagram-flow.mjs';
import { isAvailabilityView } from './monitoring-filter.mjs';
import { mountStageBar } from './editor-pipeline-bar.mjs';
import { mountPipeSamples } from './editor-pipeline-samples.mjs';
import { mountRunState } from './pipeline-run-state.mjs';
import { runStateAt } from './flow-timeline.mjs';

/** The simulator's flow a run records for the stage: 10 s of model time, at most 20,000 records. */
export const stageFlowRequest = Object.freeze({ windowMs: 10000, maxItems: 20000 });
/** The smallest a card's name may be drawn (CSS px) before the stage pans rather than shrinks. */
const READABLE_PX = 12;
/** How near a pipe (drawing px) a dropped card's centre must be to go into it. */
const DROP_REACH = 36;

const connectionOf = edgeId => (edgeId?.startsWith('connection:') ? edgeId.slice('connection:'.length) : null);
const instanceOf = nodeId => (nodeId?.startsWith('instance:') ? nodeId.slice('instance:'.length) : null);

/** The edit as the page hears it, without the stage's own bookkeeping. */
const withoutMarks = ({ guarded, refusal, ...edit }) => edit;

/** The distance from (x, y) to a route's polyline. */
function distanceTo(route, x, y) {
  let best = Infinity;
  for (let index = 1; index < route.points.length; index += 1) {
    const [x0, y0] = route.points[index - 1];
    const [x1, y1] = route.points[index];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)));
  }
  return best;
}

/**
 * The legend, at the end of the palette's bar, hidden until a flow shows: the two take one band at the canvas's top,
 * and a wide pipeline keeps the height below them. Without the palette it is a floating panel of the top row.
 */
function floatingLegend(root, inBar) {
  const legend = root.ownerDocument.createElement('div');
  legend.className = 'studio-flow-legend';
  legend.setAttribute('role', 'group');
  legend.setAttribute('aria-label', 'Moving stage');
  legend.hidden = true;
  if (inBar) {
    root.querySelector('[data-studio-float="build"]').append(legend);
  } else {
    legend.classList.add('studio-float');
    legend.dataset.studioFloat = 'flow';
    root.querySelector('.studio-float-row-top').append(legend);
  }
  return legend;
}

/**
 * `host`: { mission (readMission's), page (the embedding page's host object), getModel(), commit(next, options) →
 * boolean, report(sentence) (shown where the Studio shows its refusals), redraw() (the open diagram drawn again) }.
 */
export function mountPipeline(root, host) {
  const { mission, page } = host;
  const shows = () => mission.show();
  let pipeline = mission.pipeline;
  const sources = () => pipelineSources(pipeline);
  // A box by the name the stage shows, in `model` (the design now, or the one an edit makes): never by its id. A box
  // the model does not hold is named by its type's palette label, else "a box".
  // (A second argument that is not a design, as Array.map's index, means the design now.)
  const nameOf = (id, given) => {
    const model = Array.isArray(given?.instances) ? given : host.getModel();
    if (model.instances.some(item => item.id === id)) return stageName(pipeline, model, id);
    return 'a box';
  };
  const announcing = () => shows().announce !== false;
  // The edit the stage is making now, so the guard and the event name it as it was made; else the change is named
  // from the designs (describeChange).
  let pending = null;
  // A filter type chosen in the palette, or a box chosen to move, waiting for a pipe.
  let armed = null;
  let drawnGraph = null;
  let flow = null;
  let simulated = null;
  // The page's own run, with `flow: 'page'`.
  let pageRun = null;
  let annotations = { marks: [], holds: [], labels: {}, traces: {} };
  const status = root.querySelector('[data-studio-diagram-status]');
  const diagnostics = root.querySelector('[data-studio-diagnostics]');
  root.classList.add('studio-mission-pipeline');
  // The flow's legend is a floating panel of its own, made before the panels are measured (editor-panels.mjs), so the
  // diagram keeps clear of it as of the others.
  const legend = shows().flow ? floatingLegend(root, shows().palette !== false) : null;

  /** Refusals are shown where the Studio shows its own; with `announce: false` the page says them, so the region is quiet. */
  function applyAnnounce() {
    if (announcing()) {
      diagnostics.setAttribute('role', 'alert');
      diagnostics.removeAttribute('aria-live');
    } else {
      diagnostics.removeAttribute('role');
      diagnostics.setAttribute('aria-live', 'off');
    }
  }
  applyAnnounce();

  const event = detail => page.event?.(detail);
  // The stage's prompt ("Choose where … goes") and its note on panning, visible in the bar's line and said through the
  // status line; never over the diagram.
  const prompt = root.ownerDocument.createElement('p');
  prompt.className = 'studio-stage-prompt';
  (legend ?? root.querySelector('[data-studio-float="build"]')).append(prompt);
  let promptWords = '';
  let panNote = '';
  // What the chosen pipe, or the pipe under the pointer or focus, carries (its name with the page's `kinds`).
  let pipeNote = '';
  // Why the last change was refused, until the next change, choice or step: in the bar's line, so it covers no card
  // and moves nothing (the Studio's own note over the canvas would narrow the fit).
  let refusalNote = '';
  // A phase where nothing can be changed and nothing moves (the walk): the bar would only ever hold a chosen pipe's
  // name, so it is left out and its room goes to the diagram; the pipe's name is its own accessible name there.
  // A phase with no edits at all (the walk, the review) keeps only the legend in a one-line bar: a chosen pipe's name is
  // its own accessible name there, not words that could wrap the bar.
  const readOnly = () => !['insert', 'move', 'remove', 'connect', 'disconnect', 'host'].some(allows);
  const quiet = () => readOnly() && shows().flow === false;
  const showPrompt = () => {
    prompt.textContent = promptWords || refusalNote || (readOnly() ? '' : pipeNote) || panNote;
    prompt.classList.toggle('is-refusal', !promptWords && Boolean(refusalNote));
  };
  const refusal = words => { refusalNote = words; showPrompt(); };
  // A refusal stands until the student's next action on the stage: a press or a key (before that action's own work, so a
  // refusal it causes stands in turn).
  const clearRefusal = () => {
    if (!refusalNote) return;
    refusalNote = '';
    showPrompt();
  };
  for (const kind of ['pointerdown', 'keydown']) root.addEventListener(kind, clearRefusal, { capture: true });
  const say = words => {
    status.textContent = words;
  };
  const promptFor = words => {
    promptWords = words;
    refusalNote = '';
    showPrompt();
    say(words);
  };

  function refuse(edit, sentence, code) {
    host.report(sentence);
    refusal(sentence);
    markRefusedPorts(edit);
    event({ kind: 'refused', edit, sentence, code });
    return sentence;
  }

  /** The edits the mission allows now (`show.edits`; every one when it is left out). */
  const allows = op => !shows().edits || shows().edits.includes(op) || op === 'batch';

  /** The page's guard on `edit` giving `next`: true, a refusal sentence, or `{ then: [edits] }` to make in the same step. */
  const ask = (edit, next) => (page.guard ? page.guard(structuredClone(edit), structuredClone(next)) : true);

  /**
   * Make `edit` as the student would: the guard decides, and may add edits of its own; the design then changes as one
   * undoable edit, and the page hears one `edit`.
   */
  function make(edit) {
    if (!allows(edit.op)) return refuse(edit, 'That change is not open yet.', 'not-now');
    let made = applyPipelineEdit(host.getModel(), edit, { sources: sources() });
    if (made.refused) return refuse(edit, made.refused, made.code);
    const answer = ask(made.edit, made.model);
    if (answer !== true && !Array.isArray(answer?.then)) {
      return refuse(made.edit, typeof answer === 'string' && answer.trim() ? answer : 'This change is not allowed here.', 'guard');
    }
    if (answer !== true) {
      const followed = applyPipelineEdit(made.model, { op: 'batch', edits: answer.then }, { sources: sources() });
      if (followed.refused) return refuse(made.edit, followed.refused, followed.code);
      made = { model: followed.model, edit: { op: 'batch', edits: [made.edit, ...followed.edit.edits] } };
    }
    pending = { ...made.edit, guarded: true };
    const sentence = editSentence(made.edit, id => nameOf(id, made.model.instances.some(item => item.id === id) ? made.model : host.getModel()));
    try {
      const committed = host.commit(made.model, { notice: announcing() ? sentence : undefined });
      return committed ? true : (pending?.refusal ?? 'The Studio could not make that change.');
    } finally {
      pending = null;
    }
  }

  function disarm(words) {
    armed = null;
    root.classList.remove('studio-pipeline-armed', 'studio-pipeline-connecting');
    stageBar.pause(false);
    markConnectTargets([]);
    promptWords = '';
    showPrompt();
    say(words ?? '');
  }

  function arm(next) {
    armed = next;
    root.classList.add('studio-pipeline-armed');
    stageBar.pause(true);
    if (next.op === 'connect') {
      // Connect chooses a box, not a pipe: the boxes that can take the pipe (a free input port) are ringed instead.
      root.classList.add('studio-pipeline-connecting');
      const targets = connectTargets(next.instance);
      markConnectTargets(targets);
      if (!targets.length) {
        const words = pipeline.words.connectNone
          ?? `No box can take a pipe from {box} now: every input port has a pipe already. Put in a filter with a free input port first.`;
        disarm();
        const sentence = words.replaceAll('{box}', nameOf(next.instance));
        refusal(sentence);
        // The page hears it as any refused edit, so its guide can say where to look.
        event({ kind: 'refused', edit: { op: 'connect', from: next.instance }, sentence, code: 'no-port' });
        return;
      }
      promptFor(`Choose the box ${nameOf(next.instance)} feeds: a ringed box. Esc stops.`);
      return;
    }
    const what = next.op === 'insert' ? (pipeline.palette.find(entry => entry.type === next.type)?.label ?? next.type) : nameOf(next.instance);
    const where = next.op === 'insert' ? 'a pipe, or the box it follows' : 'a pipe';
    promptFor(`Choose where ${what} goes: ${where}. Esc stops.`);
  }

  root.addEventListener('keydown', keydown => {
    if (keydown.key !== 'Escape' || !armed) return;
    keydown.stopPropagation();
    disarm('Stopped: nothing was changed.');
  }, { capture: true });

  /**
   * The pipe from box `from`'s first output to box `to`'s first input with no pipe yet (a Match's partner once its
   * counted stream is in), or a refusal when every input of `to` has one.
   */
  function connectEdit(from, to) {
    const model = host.getModel();
    const typeOf = id => model.types.find(type => type.id === model.instances.find(item => item.id === id)?.type);
    const output = typeOf(from)?.outputs[0];
    const input = typeOf(to)?.inputs.find(port => !model.connections.some(link => link.to === `${to}.${port.id}`));
    if (!output) return { refused: `${nameOf(from)} has no output.`, code: 'open-output' };
    if (!input) return { refused: `Every input port of ${nameOf(to)} has a pipe already.`, code: 'no-port' };
    return { op: 'connect', from: `${from}.${output.id}`, to: `${to}.${input.id}` };
  }

  /** The boxes drawn now that can take a pipe from `from`: a free input port, and not `from` itself. */
  function connectTargets(from) {
    const drawn = [...root.querySelectorAll('[data-studio-viewport] .studio-diagram-node[data-diagram-node^="instance:"]')]
      .map(card => instanceOf(card.dataset.diagramNode));
    // A source's input is where the run's arrivals come in, not a pipe's end.
    return drawn.filter(id => id && id !== from && !sources().has(id) && !connectEdit(from, id).refused);
  }
  /** Ring the cards of `ids` as Connect's targets (and no others). */
  function markConnectTargets(ids) {
    for (const card of root.querySelectorAll('[data-studio-viewport] .studio-diagram-node')) {
      card.classList.toggle('is-connect-target', ids.includes(instanceOf(card.dataset.diagramNode)));
    }
  }

  /** The instance whose drawn card holds (x, y) in drawing px, or null. */
  function cardAt(x, y) {
    for (const card of root.querySelectorAll('[data-studio-viewport] .studio-diagram-node[data-diagram-node^="instance:"]')) {
      if (x >= card.offsetLeft && x <= card.offsetLeft + card.offsetWidth && y >= card.offsetTop && y <= card.offsetTop + card.offsetHeight) {
        return instanceOf(card.dataset.diagramNode);
      }
    }
    return null;
  }

  /** The pipe whose drawn line passes nearest to (x, y) in drawing px, within reach. */
  function pipeNear(x, y) {
    if (!flow) return null;
    let best = null;
    for (const [edgeId, route] of flow.routes()) {
      const connection = connectionOf(edgeId);
      if (!connection || !route) continue;
      const distance = distanceTo(route, x, y);
      if (distance <= DROP_REACH && (!best || distance < best.distance)) best = { connection, distance };
    }
    return best?.connection ?? null;
  }

  // ---------------------------------------------------------------- the drawing
  function graph(snapshot, view) {
    // What the mission does not allow now is not offered (show.edits): the palette with insert, the bar's actions each.
    stageBar.offerPalette(allows('insert'));
    stageBar.show(actionsOn(chosen), partOf(chosen));
    // Port squares wait until the page turns them on (pipeline.ports): each pipe then ends at its card's edge.
    root.classList.toggle('studio-pipeline-no-ports', !pipeline.ports);
    root.classList.toggle('studio-pipeline-quiet', quiet());
    root.classList.toggle('studio-pipeline-read-only', readOnly());
    root.classList.toggle('studio-pipeline-no-move', !allows('move'));
    root.classList.toggle('studio-pipeline-columns', shows().layout === 'columns');
    if (!snapshot || view.assembly !== undefined || isAvailabilityView(view)) return snapshot;
    const rows = ['rows', 'columns'].includes(shows().layout);
    const cards = shows().cards === 'pipeline';
    if (view.kind === 'topology' && (rows || cards)) {
      const drawn = pipelineGraph(snapshot, pipeline, host.getModel(), { layout: shows().layout });
      const palette = pipeline.palette.map(entry => ({ id: `type:${entry.type}`, label: entry.label, group: 'Filters',
        note: 'Drop it on a pipe, or choose it and then a pipe.' }));
      return { ...drawn, ...(rows ? {} : { layout: undefined }), palette };
    }
    if (view.kind === 'deployment' && cards) return pipelineGraph(snapshot, pipeline, host.getModel());
    return snapshot;
  }

  /** The stage the flow draws on: the diagram drawn now, and how a run's names map onto its cards and lines. */
  const stage = () => {
    const edges = drawnGraph?.edges ?? [];
    const nodes = new Set((drawnGraph?.nodes ?? []).map(node => node.id));
    const incoming = card => edges.filter(edge => edge.kind === 'connection' && edge.to.node === card);
    return {
      edgeOf: connection => (edges.some(edge => edge.id === `connection:${connection}`) ? `connection:${connection}` : null),
      cardOf(instance) {
        if (nodes.has(`instance:${instance}`)) return `instance:${instance}`;
        const fold = foldOf(pipeline, instance);
        return fold && nodes.has(`fold:${fold}`) ? `fold:${fold}` : null;
      },
      incomingRoute(card, geometry) {
        const node = drawnGraph.nodes.find(item => item.id === card);
        const first = node?.ports.find(port => port.direction === 'input')?.id;
        const edge = incoming(card).find(item => item.to.port === first) ?? incoming(card)[0];
        return edge ? geometry.routes.get(edge.id) ?? null : null;
      },
      portPoint(card, port, geometry) {
        const edge = incoming(card).find(item => item.to.port === port || item.to.port.endsWith(`.${port}`));
        const route = edge && geometry.routes.get(edge.id);
        if (!route) return null;
        const [x, y] = route.points.at(-1);
        return { x, y };
      },
      receiverOf: connection => edges.find(edge => edge.id === `connection:${connection}`)?.to.node ?? null,
      bypass: () => pipeline.bypass,
      /** Whether the page keeps the clock itself (pipeline.clock 'page'). */
      pageClock: () => pipeline.clock === 'page',
      /** The run's state at `clockMs` on the cards (a connector stage's queues, tones and bus). */
      showState: (timeline, clockMs) => {
        runState.apply(runStateAt(timeline, clockMs));
        // A chosen queue's keys follow the items waiting in it.
        if (queueOf(chosen) && JSON.stringify(runState.heldIn(queueOf(chosen))) !== shownHeld) stageBar.show(actionsOn(chosen), partOf(chosen));
      },
      /** The legend's words for the tones and losses on the stage now. */
      runLegend: () => runState.legend(),
      /** The page's words for a mark in the legend (pipeline.words), if it gave them. */
      markWords: kind => pipeline.words[kind],
      pipeName: connection => edges.find(edge => edge.id === `connection:${connection}`)?.name ?? 'a pipe',
      describe(summary, { slow, still }) {
        const pipes = [...summary.pipes].filter(([connection]) => edges.some(edge => edge.id === `connection:${connection}`))
          .map(([connection, rate]) => `${edges.find(edge => edge.id === `connection:${connection}`).name}: ${rate} items a second`);
        const queues = [...summary.cards].filter(([, card]) => card.longestQueue > 1)
          .map(([instance, card]) => `up to ${card.longestQueue} items wait at ${nameOf(instance)}`);
        const pace = still ? 'The stage shows a still picture of the run' : `The stage shows the run moving, ${slow} times slower than real time`;
        // Sentences without their full stops, joined: each ends with one.
        return [pace, ...pipes, ...(queues.length ? queues : ['No queue builds up'])].join('. ').concat('.');
      },
    };
  };

  /**
   * The rows fill the stage's frame: fitted again once a change is drawn (an edit, a fold, a card that grew) and
   * whenever the frame changes size, after the layout settles (two frames). The student's own zoom lasts until then.
   */
  let fitFrame = 0;
  let watchedViewport = null;
  let resized = null;
  // Whether the stage shows the whole pipeline now; then the wheel does not pan it out of view.
  let fittedWhole = false;
  // The box a page named last (pipeline.unnamed): a stage wider than its frame shows it.
  let namedLast = null;
  /** Watch the frame and every card drawn now: a card that grows after it was drawn (a note, the fonts) refits too. */
  function watchSizes(viewport) {
    const window = root.ownerDocument.defaultView;
    if (watchedViewport !== viewport) {
      watchedViewport = viewport;
      resized = new window.ResizeObserver(() => fitStage(viewport));
      // A whole pipeline fitted to its frame stays in view: the wheel neither pans nor zooms it away. A pipeline wider
      // than its frame pans as anywhere in the Studio.
      viewport.addEventListener('wheel', wheel => {
        if (!fittedWhole || drawnGraph?.layout !== 'rows') return;
        wheel.preventDefault();
        wheel.stopImmediatePropagation();
      }, { capture: true, passive: false });
    }
    resized.disconnect();
    resized.observe(viewport);
    // The bar's line grows and shrinks with its words (a prompt, a pipe's kind): the area the fit may use changes too.
    resized.observe(buildBar);
    for (const card of viewport.querySelectorAll('.studio-diagram-node')) resized.observe(card);
  }
  function fitStage(viewport) {
    const window = root.ownerDocument.defaultView;
    if (fitFrame) window.cancelAnimationFrame(fitFrame);
    fitFrame = window.requestAnimationFrame(() => {
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = 0;
        if (drawnGraph?.layout === 'rows') fitNow(viewport);
      });
    });
  }

  /**
   * Fit the rows, unless the frame is too narrow to show them whole with names of READABLE_PX (or at the zoom the
   * mission asks for, `show.zoom`): then that zoom, from the working branch's first box, with the panning said.
   */
  function fitNow(viewport) {
    // The smallest name on the stage sets the least zoom (a fold's or a note's card may set its name smaller).
    const window = root.ownerDocument.defaultView;
    const labels = [...viewport.querySelectorAll('.studio-diagram-node [data-diagram-select-node]')];
    const font = Math.min(...labels.map(label => parseFloat(window.getComputedStyle(label).fontSize)).filter(Boolean)) || 17;
    const asked = typeof shows().zoom === 'number' ? shows().zoom : 0;
    // (A little over the size asked, so a name measured from its card's rounded height still reads at it.)
    const least = Math.max(asked, ((pipeline.readable ?? READABLE_PX) + 0.15) / font);
    const working = pipeline.open ? pipeline.folds[pipeline.open].members[0] : null;
    // A stage wider than its frame starts at the box named last (Kite's walk), else at the open branch's first box.
    const start = namedLast ? `instance:${namedLast}` : working ? `instance:${working}` : null;
    const { whole, wide = true } = host.fitReadable({ least, start });
    fittedWhole = whole;
    const note = whole ? '' : wide ? 'Wider than the stage: slide it sideways to see the rest.'
      : 'Taller than the stage: slide it up or down to see the rest.';
    if (note !== panNote) {
      panNote = note;
      showPrompt();
      if (note && !promptWords) say(note);
    }
  }

  /** Fold `id` again, focus on its card's name, where the student can open it again. */
  function foldUpAndFocus(id) {
    fold(id, false);
    root.ownerDocument.defaultView.requestAnimationFrame(() => {
      root.querySelector(`[data-diagram-select-node="fold:${id}"]`)?.focus({ preventScroll: true });
    });
  }

  /** Open fold `id` (closing the one open), or fold it again; the page hears it. */
  function fold(id, open) {
    if (!Object.hasOwn(pipeline.folds, id)) return false;
    const next = open ? id : (pipeline.open === id ? null : pipeline.open);
    if (next === pipeline.open) return true;
    pipeline = { ...pipeline, open: next };
    host.redraw();
    event({ kind: 'fold', id, open: Boolean(open) });
    say(open ? `${pipeline.folds[id].label} opened.` : `${pipeline.folds[id].label} folded.`);
    return true;
  }

  /** The two boxes a removed pipe joined, for its sentence. */
  function namedEdit(edit, before) {
    if (edit.op !== 'disconnect' || edit.between) return edit;
    const link = before.connections.find(item => item.id === edit.connection);
    return link ? { ...edit, between: [link.from.split('.')[0], link.to.split('.')[0]] } : edit;
  }

  function showFlow() {
    if (!flow) return;
    const run = shows().flow === 'page' ? pageRun : simulated;
    flow.setTimeline(run ? withAnnotations(run, annotations) : null, { restart: true, from: shows().flow === 'page' ? 'page' : 'simulator' });
  }

  // ---------------------------------------------------------------- a connector stage's state in a run
  const runState = mountRunState(root, { pressable: () => Boolean(pipeline.pressItems), nameOf: id => (host.getModel().instances.some(item => item.id === id) ? nameOf(id)
    : pipeline.names[id] ?? (host.getModel().connectorInstances ?? []).find(item => item.id === id)?.id ?? id) });

  // A waiting item pressed (pipeline.pressItems): the page hears which, in which queue. A press on its cell is a pointer
  // shortcut; the chosen queue's keys (actionsOn) are the control that keeps 24 px and takes the keyboard.
  const pressItem = (queue, item) => {
    const [connector, receiver] = queue.split(':');
    event({ kind: 'select', target: { kind: 'item', connector, ...(receiver && { receiver }), item } });
  };
  const itemOf = value => (value !== '' && !Number.isNaN(Number(value)) ? Number(value) : value);
  root.addEventListener('click', click => {
    const cell = click.target.closest?.('[data-stage-item]');
    if (!cell) return;
    click.stopPropagation();
    const tray = cell.closest('.studio-stage-tray');
    pressItem(tray.dataset.receiver ? `${tray.dataset.connector}:${tray.dataset.receiver}` : tray.dataset.connector, itemOf(cell.dataset.stageItem));
  }, { capture: true });
  /** The queue a choice is, when it is a tray: `connector` or `connector:receiver`. */
  const queueOf = target => (target?.kind === 'connector-tray' ? String(target.id) : null);
  let shownHeld = '';

  // ---------------------------------------------------------------- what travels in a pipe, under it
  const pipeNameOf = connection => drawnGraph?.edges.find(edge => edge.id === `connection:${connection}`)?.name ?? 'a pipe';
  const samples = mountPipeSamples(root, { pipeName: pipeNameOf });

  // ---------------------------------------------------------------- a press anywhere on a box
  // A press on a box's caption, its ports or its edge chooses the box, as a press on its name does.
  root.addEventListener('click', click => {
    if (!viewportOf()?.contains(click.target) || click.target.closest('button, a, input, select, textarea')) return;
    const card = click.target.closest('.studio-diagram-node.studio-pipeline-card');
    card?.querySelector('[data-diagram-select-node]')?.click();
  });

  // ---------------------------------------------------------------- focus after an edit
  /** Focus box `id`'s name once the stage has drawn the change. */
  function focusBox(id) {
    if (!id) return;
    const window = root.ownerDocument.defaultView;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      root.querySelector(`[data-diagram-select-node="instance:${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }));
  }
  /** The box a filter just put in is: the last new instance of the design now. */
  const lastMade = () => host.getModel().instances.at(-1)?.id;
  /** Remove box `instance`; focus goes to the box its output fed (else the one feeding it), on the stage. */
  function removeAndKeepFocus(instance) {
    const model = host.getModel();
    const of = address => address.split('.')[0];
    const next = model.connections.find(link => of(link.from) === instance)?.to;
    const previous = model.connections.find(link => of(link.to) === instance)?.from;
    if (make({ op: 'remove', instance }) === true) focusBox(next ? of(next) : previous && of(previous));
  }

  // ---------------------------------------------------------------- the bar, the chosen part, the keys
  let chosen = null;
  const buildBar = root.querySelector('[data-studio-float="build"]');
  const stageBar = mountStageBar(buildBar, {
    entries: () => pipeline.palette,
    groups: () => pipeline.groups,
    choose(type) {
      arm({ op: 'insert', type });
      // The pipes take the keyboard next: the first one has focus.
      root.querySelector('[data-studio-viewport] .studio-diagram-edge[data-notation="pipe"]')?.focus({ preventScroll: true });
    },
    drop(type, clientX, clientY) {
      const point = drawingPoint(clientX, clientY);
      if (!point) return;
      const connection = pipeNear(point.x, point.y);
      const card = !connection && cardAt(point.x, point.y);
      if (connection) make({ op: 'insert', type, connection });
      else if (card) make({ op: 'insert', type, after: card });
      else arm({ op: 'insert', type });
    },
    act,
    pressItem: item => queueOf(chosen) && pressItem(queueOf(chosen), item),
  });

  /** The point in drawing coordinates under (clientX, clientY), or null off the canvas. */
  function drawingPoint(clientX, clientY) {
    const viewport = root.querySelector('[data-studio-viewport]');
    const box = viewport.getBoundingClientRect();
    if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) return null;
    const matrix = viewport.querySelector('.studio-diagram-links')?.getScreenCTM();
    return matrix ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()) : null;
  }

  /** The keys follow their part when the camera pans or zooms (the viewport's camera variables change). */
  let watchedCamera = null;
  function watchCamera(viewport) {
    if (watchedCamera === viewport) return;
    watchedCamera = viewport;
    new (root.ownerDocument.defaultView.MutationObserver)(() => stageBar.place())
      .observe(viewport, { attributes: true, attributeFilter: ['style'] });
  }

  /** The drawn element `target` stands for: its card, or its pipe's line. */
  function partOf(target) {
    if (!target) return null;
    const viewport = viewportOf();
    if (target.kind === 'connection') return viewport?.querySelector(`path.studio-diagram-route-hit[data-diagram-edge="connection:${target.id}"]`);
    if (queueOf(target)) {
      const [connector, receiver] = queueOf(target).split(':');
      return [...(viewport?.querySelectorAll('.studio-stage-tray') ?? [])]
        .find(tray => tray.dataset.connector === connector && (tray.dataset.receiver ?? '') === (receiver ?? '')) ?? null;
    }
    const node = target.kind === 'instance' ? `instance:${target.id}` : target.kind === 'fold' ? `fold:${target.id}` : target.id;
    return viewport?.querySelector(`.studio-diagram-node[data-diagram-node="${node}"]`);
  }

  /** The actions the stage offers on `target` (a box, a folded branch, a pipe) now. */
  function actionsOn(target) {
    if (!target) return null;
    if (target.kind === 'fold') return { label: pipeline.folds[target.id]?.label ?? target.id, actions: ['open'] };
    if (queueOf(target)) {
      const held = pipeline.pressItems ? runState.heldIn(queueOf(target)) : [];
      shownHeld = JSON.stringify(held);
      const label = partOf(target)?.querySelector('[data-diagram-select-node]')?.dataset.baseName ?? 'the queue';
      return { label, actions: [], items: held.map(item => ({ item, name: `picture ${item}` })) };
    }
    if (target.kind === 'connection') {
      // A pipe no longer drawn (an edit just took it away) offers nothing, and is never called by its id.
      const name = drawnGraph?.edges.find(edge => edge.id === `connection:${target.id}`)?.name;
      if (!name) return null;
      return { label: name, actions: allows('disconnect') ? ['remove'] : [] };
    }
    if (target.kind !== 'instance') return null;
    const fold = foldOf(pipeline, target.id);
    // Fold only where the page allows it (pipeline.foldable): folding is explained in its own time.
    const list = [allows('move') && 'move', allows('connect') && 'connect', allows('remove') && 'remove', pipeline.foldable && fold && fold === pipeline.open && 'fold'];
    return { label: nameOf(target.id), actions: list.filter(Boolean), ...(fold && { names: { fold: `Fold ${pipeline.folds[fold].label}` } }) };
  }

  function act(action) {
    if (!chosen) return;
    const node = { id: chosen.kind === 'instance' ? `instance:${chosen.id}` : chosen.id };
    if (action === 'move' && chosen.kind === 'instance') arm({ op: 'move', instance: chosen.id });
    else if (action === 'connect' && chosen.kind === 'instance') arm({ op: 'connect', instance: chosen.id });
    else if (action === 'remove' && chosen.kind === 'instance') removeAndKeepFocus(chosen.id);
    else if (action === 'remove' && chosen.kind === 'connection') make({ op: 'disconnect', connection: chosen.id });
    else if (action === 'fold' && chosen.kind === 'instance') foldUpAndFocus(foldOf(pipeline, chosen.id));
    else if (action === 'open' && chosen.kind === 'fold') fold(chosen.id, true);
    return node;
  }

  // The pipe with focus, or the chosen one, says what it carries in the bar's line. Not the pipe under the pointer: the
  // words change the bar, the bar's change refits the stage, the refit moves the pipe from under the pointer, and the
  // words go again, over and over (a flicker).
  const viewportOf = () => root.querySelector('[data-studio-viewport]');
  const pipeUnder = target => target?.closest?.('[data-diagram-edge^="connection:"]');
  const notePipe = target => {
    const edge = pipeUnder(target);
    const named = edge && drawnGraph?.edges.find(item => item.id === edge.dataset.diagramEdge)?.name;
    pipeNote = named ?? (chosen?.kind === 'connection' ? actionsOn(chosen)?.label ?? '' : '');
    showPrompt();
  };
  root.addEventListener('focusin', event => {
    if (viewportOf()?.contains(event.target)) notePipe(event.target);
  });

  // Keys while the stage has focus: A palette, M move, C connect, F fold or open, Delete; Escape stops (above).
  const KEYS = { a: 'palette', m: 'move', c: 'connect', f: 'fold' };
  root.addEventListener('keydown', keydown => {
    if (keydown.ctrlKey || keydown.metaKey || keydown.altKey || keydown.isComposing) return;
    const stage = viewportOf()?.contains(keydown.target) || buildBar.contains(keydown.target);
    if (!stage || keydown.target.closest('input, textarea, select, [contenteditable]')) return;
    const key = keydown.key.toLowerCase();
    if (KEYS[key] === 'palette' && allows('insert')) {
      keydown.preventDefault();
      stageBar.openPalette();
    } else if (KEYS[key] && KEYS[key] !== 'palette' && chosen) {
      const offered = actionsOn(chosen)?.actions ?? [];
      const action = KEYS[key] === 'fold' && offered.includes('open') ? 'open' : KEYS[key];
      if (!offered.includes(action)) return;
      keydown.preventDefault();
      act(action);
    } else if ((keydown.key === 'Delete' || keydown.key === 'Backspace') && chosen && buildBar.contains(keydown.target)) {
      keydown.preventDefault();
      act('remove');
    }
  });

  /** A refused pipe: both its ports marked until the next change, and the two kinds said where the page named them. */
  function markRefusedPorts(edit) {
    for (const port of root.querySelectorAll('.studio-diagram-port.is-refused')) port.classList.remove('is-refused');
    const ends = edit?.op === 'connect' ? [edit.from, edit.to] : [];
    for (const end of ends) {
      const [instance, portId] = end.split('.');
      root.querySelector(`[data-diagram-port='${JSON.stringify([`instance:${instance}`, portId])}']`)?.classList.add('is-refused');
    }
    if (ends.length) {
      const [from, to] = ends.map(end => end.split('.')[0]);
      const kindOut = Object.entries(pipeline.kinds).find(([id]) => id.startsWith(`${from}--`))?.[1];
      const kindIn = Object.entries(pipeline.kinds).find(([id]) => id.split('--')[1] === to)?.[1];
      if (kindOut && kindIn) {
        pipeNote = `${nameOf(from)} sends ${kindOut}; ${nameOf(to)} takes ${kindIn}.`;
        showPrompt();
      }
    }
  }

  return {
    sources,
    graph,
    /**
     * A choice as the page hears it: a connector stage's tray, bus or call line is the connector, with the receiver whose
     * queue was chosen on a bus: `{ kind: 'connector', id, receiver? }`.
     */
    selectionOf(target) {
      if (!target || !['connector-tray', 'connector-bus', 'connector-line', 'connector-call'].includes(target.kind)) return target;
      const [id, receiver] = String(target.id).split(':');
      return { kind: 'connector', id, ...(receiver && { receiver }) };
    },
    /** The student chose `target` (or nothing): the bar offers what can be done with it. */
    selected(target) {
      if (target && chosen && (target.kind !== chosen.kind || target.id !== chosen.id)) refusalNote = '';
      chosen = target;
      stageBar.show(actionsOn(target), partOf(target));
      notePipe(null);
    },
    /** The diagram was drawn: the flow follows it. */
    drawn(viewport, drawn) {
      drawnGraph = drawn;
      const onStage = drawn?.key === 'topology' && shows().flow && shows().flow !== false;
      if (!flow && onStage) {
        const moving = mountDiagramFlow(viewport, stage, { slow: pipeline.slow, pipeMs: pipeline.pipeMs, legend,
          onClock: ms => event({ kind: 'clock', ms: Math.round(ms) }) });
        let routes = null;
        flow = {
          ...moving,
          geometryChanged() { routes = null; moving.geometryChanged(); },
          routes() {
            routes ??= moving.routes();
            return routes;
          },
        };
        showFlow();
      }
      flow?.setActive(onStage);
      flow?.geometryChanged();
      samples.place();
      stageBar.show(actionsOn(chosen), partOf(chosen));
      watchCamera(viewport);
      // A drawing made anew while Connect waits rings its targets again.
      if (armed?.op === 'connect') markConnectTargets(connectTargets(armed.instance));
      if (drawn?.layout === 'rows') {
        watchSizes(viewport);
        fitStage(viewport);
      }
    },
    /** A palette filter dropped at `position` (drawing px): into the pipe there, else chosen, waiting for a pipe. */
    add(toolId, position) {
      if (!toolId.startsWith('type:') || !pipeline.palette.some(entry => `type:${entry.type}` === toolId)) return false;
      const type = toolId.slice('type:'.length);
      const connection = position && (pipeNear(position.x + 60, position.y + 30) ?? pipeNear(position.x, position.y));
      const card = position && !connection && cardAt(position.x + 60, position.y + 30);
      if (connection) make({ op: 'insert', type, connection });
      else if (card) make({ op: 'insert', type, after: card });
      else arm({ op: 'insert', type });
      return true;
    },
    /** A card dragged to `point`: onto a pipe it moves there; anywhere else it goes back to its row. */
    position(nodeId, point, size = { width: 120, height: 60 }) {
      if (!['rows', 'columns'].includes(shows().layout)) return false;
      if (!allows('move')) {
        host.redraw();
        return true;
      }
      const instance = instanceOf(nodeId);
      const connection = instance && pipeNear(point.x + size.width / 2, point.y + size.height / 2);
      // A move the guard or the Studio refuses puts the box back where it was, as a drop anywhere else does.
      if (!connection || make({ op: 'move', instance, connection }) !== true) host.redraw();
      return true;
    },
    /** Boxes dragged onto a host in Deployment; a fold's card carries all its members. */
    allocate(sources_, to) {
      const host_ = to?.node?.startsWith('host:') ? to.node.slice('host:'.length) : null;
      if (!host_) return false;
      const instances = sources_.flatMap(({ node }) => (node.startsWith('fold:') ? pipeline.folds[node.slice('fold:'.length)]?.members ?? []
        : instanceOf(node) ? [instanceOf(node)] : []));
      if (!instances.length) return false;
      if (allows('host')) make({ op: 'host', instances, host: host_ });
      else host.redraw();
      return true;
    },
    /** Delete on a box: it comes out and the chain joins behind it. */
    remove(item) {
      const instance = instanceOf(item?.id);
      if (!instance) return false;
      removeAndKeepFocus(instance);
      return true;
    },
    /** A selection while a filter or a box waits: a pipe takes it, and a new filter may follow the box chosen. */
    choosePipe(selection) {
      // A folded branch chosen opens in place.
      if (selection?.kind === 'node' && selection.id?.startsWith('fold:')) {
        if (armed) disarm();
        return fold(selection.id.slice('fold:'.length), true);
      }
      if (!armed) return false;
      if (armed.op === 'connect') {
        const target = selection?.kind === 'node' ? instanceOf(selection.id) : null;
        if (!target) return false;
        const from = armed.instance;
        disarm();
        const edit = connectEdit(from, target);
        if (edit.refused) refuse({ op: 'connect', from, to: target }, edit.refused, edit.code);
        else make(edit);
        return true;
      }
      const connection = selection?.kind === 'edge' ? connectionOf(selection.id) : null;
      const after = armed.op === 'insert' && selection?.kind === 'node' ? instanceOf(selection.id) : null;
      if (!connection && !after) return false;
      const edit = connection ? { ...armed, connection } : { ...armed, after };
      disarm();
      // After a box moved or a filter went in, focus is on that box, not lost to the page.
      if (make(edit) === true) focusBox(edit.op === 'move' ? edit.instance : lastMade());
      return true;
    },
    fold,
    /** Before a change is committed: the page's guard, asked with the edit it is. Returns the refusal, or ''. */
    check(before, next) {
      // The stage's own edits were asked before they were made (make).
      if (pending?.guarded) return '';
      const edit = describeChange(before, next);
      if (edit.op !== 'update' && !allows(edit.op)) {
        event({ kind: 'refused', edit, sentence: 'That change is not open yet.', code: 'not-now' });
        return 'That change is not open yet.';
      }
      const answer = ask(edit, next);
      if (answer === true) return '';
      // A change made by the Studio's own means is one step: a guard's further edits are for the stage's edits.
      const sentence = typeof answer === 'string' && answer.trim() ? answer : 'This change is not allowed here.';
      event({ kind: 'refused', edit, sentence, code: 'guard' });
      return sentence;
    },
    /** `next` with every pipe the change adds named `from--to` by its ends (pipeline-edits.mjs `pipeKey`). */
    named(before, next) {
      const known = new Set(before.connections.map(link => link.id));
      const added = next.connections.filter(link => !known.has(link.id));
      if (!added.length || added.every(link => /--/.test(link.id))) return next;
      const draft = { ...next, connections: next.connections.filter(link => known.has(link.id)) };
      for (const link of added) {
        draft.connections.push({ ...link, id: /--/.test(link.id) ? link.id : pipeKey(draft, link.from.split('.')[0], link.to.split('.')[0]) });
      }
      return draft;
    },
    /** The Studio's own checks refused a change (an invalid design, a given part): the page hears it as refused. */
    studioRefused(before, next, sentence, code = 'invalid') {
      const edit = pending ? withoutMarks(pending) : describeChange(before, next);
      if (pending) pending.refusal = sentence;
      refusal(sentence);
      event({ kind: 'refused', edit, sentence, code });
    },
    /** A change was committed: the folds follow it, and the page hears what changed. */
    committed(before, next, { history } = {}) {
      const edit = history ? { op: history } : pending ? withoutMarks(pending) : describeChange(before, next);
      refusalNote = '';
      pipeline = { ...pipeline, folds: foldsAfter(pipeline, edit, next) };
      const sentence = editSentence(namedEdit(edit, before), nameOf);
      event({ kind: 'edit', edit, model: structuredClone(next), sentence });
    },
    /** What a run asks the simulator for: the stage's flow while the mission's flow is the simulator's. */
    payload: () => (shows().flow === 'simulator' ? { flow: stageFlowRequest } : null),
    /** A run's results: its flow moves on the stage from the start. */
    showRun(result) {
      if (shows().flow !== 'simulator' || !result?.flow) return;
      simulated = indexTimeline(result.flow);
      showFlow();
    },
    /** Whether the mission allows `op` now (`show.edits`). */
    allows,
    /** Whether the stage shows its whole pipeline fitted to the frame (then nothing pans it). */
    fittedWhole: () => fittedWhole && drawnGraph?.layout === 'rows',
    /** The page put a design in place (replaceDesign): a step in progress ends without a word, as its box may be gone. */
    replaced() {
      if (armed) disarm();
      // A design nobody has run yet shows no run's state: its queues are empty and its parts have no tone until the page
      // sends the run of this design (showFlow). The clock's held moment stays.
      if (annotations.queues?.length || annotations.states?.length || annotations.onBus?.length || annotations.lost?.length) {
        annotations = { ...annotations, queues: [], states: [], onBus: [], lost: [] };
        runState.clear();
        const run = shows().flow === 'page' ? pageRun : simulated;
        flow?.setTimeline(run ? withAnnotations(run, annotations) : null);
      }
    },
    handle: {
      edit: edit => make(edit),
      /** Stop a choice in progress (a filter or a box waiting for a pipe), as Escape does. */
      endPlacement: () => { if (armed) disarm('Stopped: nothing was changed.'); },
      fold,
      setPipeline(change) {
        // The page's own change ends a step in progress: what it waited for may be gone.
        if (armed) disarm();
        const before = pipeline;
        pipeline = withPipeline(pipeline, change, host.getModel());
        // A step named now is said, in the row's order: "Step 2 is Calibrate A."
        const named = before.unnamed.filter(id => !pipeline.unnamed.includes(id));
        if (named.length) namedLast = named.at(-1);
        if (named.length && announcing()) {
          const column = id => drawnGraph?.nodes.find(node => node.id === `instance:${id}`)?.column ?? 0;
          say(named.sort((left, right) => column(left) - column(right)).map(id => `Step ${column(id) + 1} is ${nameOf(id)}.`).join(' '));
        }
        host.redraw();
      },
      showFlow(raw) {
        if (raw === null) {
          annotations = { marks: [], holds: [], labels: {}, traces: {} };
          runState.clear();
          if (shows().flow === 'page') pageRun = null;
        } else {
          const timeline = readTimeline(raw);
          annotations = { marks: timeline.marks, holds: timeline.holds, labels: timeline.labels, traces: timeline.traces,
            queues: timeline.queues, states: timeline.states, onBus: timeline.onBus, lost: timeline.lost };
          // A run given only as states (a connector stage's) is a run all the same: its length is the page's.
          const stateOnly = !timeline.items && !timeline.services && [timeline.queues, timeline.states, timeline.onBus, timeline.lost].some(list => list.length);
          if (timeline.items || timeline.services || stateOnly) {
            const stateEnd = Math.max(1, ...[...timeline.queues, ...timeline.states, ...timeline.lost].map(entry => entry.atMs + 1),
              ...timeline.onBus.map(entry => entry.toMs));
            pageRun = indexTimeline({ windowMs: timeline.windowMs ?? (stateOnly ? stateEnd : undefined), items: timeline.items ?? [], services: timeline.services ?? [] });
            if (shows().flow === 'page') return showFlow();
          }
        }
        // Annotations only: the motion goes on where it is.
        const run = shows().flow === 'page' ? pageRun : simulated;
        flow?.setTimeline(run ? withAnnotations(run, annotations) : null);
        return true;
      },
      flowMotion: motion => flow?.setStill(motion === 'still'),
      /**
       * Show what travels in pipe `connection` under it ({ text, chart?: { values, alt }, tiles?: { count, dark } }), or
       * take it away with null. Said when `show.announce` is on.
       */
      showSample(connection, sample) {
        if (!drawnGraph?.edges.some(edge => edge.id === `connection:${connection}`)) return false;
        samples.set(connection, sample);
        if (sample && announcing()) say(`On the ${pipeNameOf(connection).replace(/^Pipe/, 'pipe')}: ${sample.text}`);
        return true;
      },
      /** Take away every sample. */
      clearSamples: () => samples.clear(),
      /** Play the run visibly from `from` (model ms) at `speed` times the stage's pace, as a Replay on the page does. */
      /** Stand the stage still at model time `ms` (also through replaceDesign and showFlow), or let go with null. */
      showFlowAt: ms => {
        if (!flow) return false;
        flow.holdAt(ms === null || ms === undefined ? null : Number(ms));
        return true;
      },
      playFlow: ({ from = 0, speed = 1 } = {}) => {
        clearRefusal();
        return Boolean(flow?.play({ from, speed }) ?? flow);
      },
      flowState: () => flow?.state() ?? { clockMs: 0, durationMs: 0, slow: pipeline.slow, motion: 'none', source: null, summary: '' },
    },
  };
}

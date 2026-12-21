/**
 * The guided tour's host: the functions a tour may call on the live Studio (spec section "The editor seam"), built
 * from the functions `mountStudio` hands over (`tourSeam()` in editor.mjs).
 *
 * The host speaks the script's language and the editor speaks its own: this module maps the script's view names to the
 * Studio's view keys, its elements ({ component: orders }) to diagram targets ({ kind: 'node', id: 'instance:orders' })
 * and its scopes ({ behavior: Orders }) to diagram views. It also tells the tour's own changes from the student's: a
 * change made while one of its calls runs is the tour's, any other reaches `onStudentChange`.
 */
import { convertConnector } from './connector-conversion.mjs';
import { connectorView } from './diagram-connector-view.mjs';
import { diagramWatchWith } from './diagram-model.mjs';
import { blankModel } from './model.mjs';
import { parseDesignDsl, printDesignDsl } from './studio-dsl.mjs';
import { scenarioChecks } from './scenario-checks.mjs';
import { tourOverlays } from './tour-spec.mjs';
import { expectContext } from './tour-turns.mjs';

/** The Studio's view key of each of the script's view names; `deployment` is the Deployment diagram, not its forms. */
export const studioViewOf = {
  requirements: 'requirements', components: 'library', architecture: 'topology', availability: 'availability',
  deployment: 'deployment-diagram', workloads: 'workload-diagram', results: 'results', comparison: 'comparison',
  tactics: 'design',
};

const lineModes = new Set(['queue', 'call', 'dispatch']);
const topologyView = { kind: 'topology' };

function connectorItem(design, id) {
  const line = design.connections.find(connection => connection.id === id);
  if (line) return { kind: 'connection', id, record: line };
  const instance = (design.connectorInstances ?? []).find(candidate => candidate.id === id);
  if (instance) return { kind: 'connector-instance', id, record: instance };
  throw new Error(`The design has no connector "${id}".`);
}

/**
 * The Studio functions the script's rules need (tour-spec.mjs takes them injected): parsing and printing a design, a
 * blank design, and the two commands, `watch` as Watch with does and `convert` as the Connector type field does.
 */
export const tourStudio = {
  parseDesign: text => parseDesignDsl(text),
  printDesign: design => printDesignDsl(design),
  blankDesign: () => blankModel(),
  watch: (design, { component, with: method }) => diagramWatchWith(
    design, { kind: 'topology', concern: 'availability' }, { componentId: component, choice: `new:${method}` },
  ).model,
  convert: (design, { connector, to }) => convertConnector(
    design, topologyView, connectorItem(design, connector), lineModes.has(to) ? `direct:${to}` : `kind:${to}`,
  ).model,
};

/** The diagram targets an element of the script may be drawn as, in the order they are tried. */
export function diagramTargets(element) {
  const [[kind, name]] = Object.entries(element);
  const node = id => ({ kind: 'node', id });
  if (kind === 'type') return [node(`type:${name}`)];
  if (kind === 'component') return [node(`instance:${name}`)];
  if (kind === 'host') return [node(`host:${name}`)];
  if (kind === 'workload') return [node(`workload:${name}`)];
  if (kind === 'connector') return [{ kind: 'edge', id: `connection:${name}` }, node(`connector-instance:${name}`)];
  // A requirement or scenario is an entry of the Requirements list, not of a diagram: only its press selects it.
  if (kind !== 'port') return [];
  const [component, port] = name.split('.');
  return [{ ...node(`instance:${component}`), port }];
}

/** The diagram view of a scope of the script: a component type's behavior or a connector type's elements. */
const scopeView = scope => (scope.behavior !== undefined ? { kind: 'behavior', typeId: scope.behavior } : connectorView(scope.connector));

/**
 * Create the host of a tour from `editor`, the functions `tourSeam()` in editor.mjs returns:
 * { replaceProject, apply, design, project, openView, enterScope, select, setOverlay, run, runInBackground, results,
 *   compare, newVersion, openVersion, elementFor, act, hasUnsavedForm, onChange }. `act(action)` runs `action` as
 *   the tour's own: what it does through the Studio's controls (a form filled in and saved) is not the student's
 *   change. `hasUnsavedForm()` says whether a requirement form holds the student's unsaved edits.
 *   For a turn's checks the editor also gives `runState()`, `result()`, `comparison()`, `cachedRun(design, settings)`
 *   and `onEvidence(listener)`, called when a run's results or a comparison are shown; the host reads them as
 *   `turnContext()` (tour-turns.mjs expectContext) and passes `onEvidence` on.
 */
export function createTourHost(editor) {
  let acting = 0;
  const studentListeners = new Set();
  editor.onChange(() => {
    if (!acting) for (const listener of studentListeners) listener();
  });

  /** `action` as the tour's own: the changes it makes while it runs are not the student's. */
  const asTour = action => (...args) => {
    acting += 1;
    try {
      return action(...args);
    } finally {
      acting -= 1;
    }
  };

  const select = element => {
    if (element === null) return editor.select(null);
    return diagramTargets(element).some(target => editor.select(target));
  };
  const openView = name => editor.openView(studioViewOf[name]);
  const openScope = scope => editor.enterScope(scopeView(scope));
  const setOverlay = (kind, on) => editor.setOverlay(kind, on);
  const compare = () => editor.compare();

  /**
   * Replace the project with the scene's, without asking and without moving focus, then open its view and scope, set
   * its selection and overlays, and bring its results back in the background when they were fresh. The scene's
   * highlight is the player's to draw. A design the Studio refuses is an error, so the step says it could not be shown.
   */
  function show(scene) {
    if (!editor.replaceProject(scene.project)) throw new Error('The Studio refused the scene\'s design.');
    openView(scene.view);
    if (scene.scope) openScope(scene.scope);
    if (scene.selection) select(scene.selection);
    for (const kind of tourOverlays) setOverlay(kind, scene.overlays.includes(kind));
    if (!scene.fresh) return;
    // A comparison's results come back by comparing again; anything else by a run.
    if (scene.view === 'comparison') compare().catch(() => {});
    else editor.runInBackground();
  }

  return {
    show: asTour(async scene => show(scene)),
    apply: asTour(design => editor.apply(design)),
    design: () => editor.design(),
    project: () => editor.project(),
    openView: asTour(openView),
    openScope: asTour(openScope),
    select: asTour(select),
    setOverlay: asTour(setOverlay),
    run: asTour(() => editor.run()),
    results: () => editor.results(),
    compare: asTour(compare),
    newVersion: asTour(name => editor.newVersion(name)),
    openVersion: asTour(name => editor.openVersion(name)),
    // An action that returns a promise stays the tour's until it settles (a form that saves asynchronously).
    act: action => {
      acting += 1;
      let result;
      try {
        result = editor.act(action);
      } catch (error) {
        acting -= 1;
        throw error;
      }
      if (typeof result?.then !== 'function') {
        acting -= 1;
        return result;
      }
      return Promise.resolve(result).finally(() => { acting -= 1; });
    },
    hasUnsavedForm: () => editor.hasUnsavedForm(),
    elementFor: element => diagramTargets(element).map(target => editor.elementFor(target)).find(Boolean) ?? null,
    onStudentChange(listener) {
      studentListeners.add(listener);
      return () => studentListeners.delete(listener);
    },
    /** What a turn's checks and an `expect` read on the live Studio now (tour-turns.mjs expectContext). */
    turnContext: () => expectContext({
      project: () => editor.project(), runState: () => editor.runState(), result: () => editor.result(),
      comparison: () => editor.comparison(), cachedRun: (design, settings) => editor.cachedRun(design, settings), scenarioChecks,
    }),
    onEvidence: listener => editor.onEvidence(listener),
    studio: tourStudio,
  };
}

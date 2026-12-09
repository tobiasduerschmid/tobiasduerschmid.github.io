// A design-path step can share a canvas with another step. Forms and diagrams
// for the same activity use the same chat, regardless of its editable name.
export const activityChats = [
  ['requirements', 'Requirements', 'User stories, acceptance criteria and quality attribute scenarios.', ['requirements/stories', 'requirements/scenarios']],
  ['library', 'Components', 'Component types and their responsibilities, assemblies and interfaces.', ['design-review/ownership']],
  ['topology', 'Architecture', 'Components, connections and the overall design.', ['views', 'design-review']],
  ['availability', 'Availability', 'Failure assumptions, detection and recovery.', ['tactics/availability']],
  ['deployment', 'Deployment', 'Hosts, placement, network routes and shared resources.', ['views/mappings']],
  ['workload', 'Workloads', 'Arrival rates, request paths, deadlines and expected outputs.', ['simulation/metrics', 'requirements/scenarios']],
  ['simulate', 'Results', 'Simulation outcomes, bottlenecks and scenario checks.', ['simulation/metrics']],
  ['components', 'Component forms', 'Component types, instances and ports as forms.', ['design-review/ownership']],
  ['connectors', 'Connectors', 'Event flow, attachments and delivery rules.', ['styles/coordination']],
  ['behavior', 'Behavior', 'Handlers, processing times, state transitions and timers.', ['views', 'design-review/ownership']],
  ['improve', 'Styles and tactics', 'Design alternatives and their quality tradeoffs.', ['styles', 'tactics']],
  ['comparison', 'Compare versions', 'Differences between versions under comparable experiments.', ['simulation/metrics', 'design-review']],
  ['scalability', 'Scalability', 'Capacity limits and performance under changing load.', ['simulation/metrics', 'tactics/performance']],
  ['review', 'Architecture review', 'Design risks, evidence and open decisions.', ['design-review/ownership', 'views/mappings']],
  ['definitions', 'Definitions', 'How simulation rules and calculations work.', ['simulation/metrics']],
  ['json', 'Model DSL', 'Read, edit and validate the model source.', ['dsl/transactions']],
];

const activityForView = new Map([
  ['deployment-diagram', 'deployment'], ['workload-diagram', 'workload'],
  ['connections', 'connectors'], ['design', 'improve'], ['results', 'simulate'],
]);

// A design-path step that works in a view shares that view's chat.
const activityForStep = new Map([['types', 'library'], ['architecture', 'topology']]);

/** The chat a design-path step's action opens. */
export const stepActivity = stepId => activityForStep.get(stepId) ?? stepId;

export function chatActivity(view, scopeKind) {
  if (scopeKind === 'behavior') return 'behavior';
  if (scopeKind === 'connector') return 'connectors';
  return activityForView.get(view) ?? view;
}

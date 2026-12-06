// A design-path step can share a canvas with another step. Forms and diagrams
// for the same activity use the same chat, regardless of its editable name.
export const activityChats = [
  ['requirements', 'Requirements', 'User stories, acceptance criteria and quality scenarios.', ['requirements/stories', 'requirements/scenarios']],
  ['topology', 'Architecture', 'Components, connections and the overall design.', ['views', 'design-review']],
  ['availability', 'Availability', 'Failure assumptions, detection and recovery.', ['tactics/availability']],
  ['deployment', 'Deployment', 'Hosts, placement, network routes and shared resources.', ['views/mappings']],
  ['workload', 'Workloads', 'Arrival rates, request paths, deadlines and expected outputs.', ['simulation/metrics', 'requirements/scenarios']],
  ['library', 'Library', 'Reusable types, assemblies and interfaces.', ['design-review/ownership']],
  ['simulate', 'Results', 'Simulation outcomes, bottlenecks and scenario checks.', ['simulation/metrics']],
  ['components', 'Components', 'Component responsibilities, instances and ports.', ['design-review/ownership']],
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

export function chatActivity(view, scopeKind) {
  if (scopeKind === 'behavior') return 'behavior';
  if (scopeKind === 'connector') return 'connectors';
  return activityForView.get(view) ?? view;
}

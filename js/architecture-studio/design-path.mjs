import { diagramProblems } from './diagram-issues.mjs';
import { memberDefinition } from './diagram-projection.mjs';

/*
 * Where a design stands in the modeling method, and what to do next. Reads an authored design, its
 * run-readiness issues (validateArchitecture with forRun) and the run state; returns plain data that
 * the editor guide renders. Run states: 'none' (never run), 'current' and 'stale' results.
 */

const stepLabels = new Map([
  ['requirements', 'Requirements'],
  ['components', 'Components'], ['connectors', 'Connectors'], ['behavior', 'Behavior'], ['deployment', 'Deployment'],
  ['workload', 'Workload'], ['simulate', 'Simulate'], ['improve', 'Improve'],
]);

const only = list => (list?.length === 1 ? list[0] : undefined);

/** True while a component type still has the behavior that New component gives it. */
export function isStarterBehavior(type) {
  const input = only(type.inputs);
  const output = only(type.outputs);
  const handler = only(type.handlers);
  const outcome = only(handler?.outcomes);
  const starterPorts = input?.id === 'receive' && input.event === 'Event' && output?.id === 'send' && output.event === 'Event';
  const unguarded = handler?.input === 'receive' && handler.state === undefined && handler.requestClass === undefined;
  const tenMillisecondsThenSend = outcome?.durationMs === 10 && only(outcome.emit) === 'send' &&
    !outcome.timers?.length && outcome.nextState === undefined;
  return starterPorts && unguarded && tenMillisecondsThenSend && !type.states?.length && !type.routes?.length;
}

/** True while a host still has the settings of the host the Studio adds automatically. */
export function isStarterHost(host) {
  return host.slots === 1 && host.mttfMs === null && host.mttrMs === null &&
    host.idleW === 0 && host.activeW === 0 && host.downW === 0;
}

const add = (label, view, tool) => ({ label, kind: 'add', view, tool });
const open = (label, view) => ({ label, kind: 'view', view });
const locate = (label, target) => ({ label, kind: 'locate', target });
const run = () => ({ label: 'Run simulation', kind: 'run' });
const count = (amount, noun) => `${amount} ${noun}${amount === 1 ? '' : 's'}`;

function joinNames(names) {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

const issueCollections = new Map([
  ['connections', 'connectors'], ['connectorInstances', 'connectors'], ['hosts', 'deployment'],
  ['networkLinks', 'deployment'], ['sites', 'deployment'], ['siteLinks', 'deployment'], ['workloads', 'workload'], ['experiment', 'workload'],
]);

/** A run-blocking issue points at the one step whose element causes it. */
function issueStep(issue) {
  if (issue.missingHandler) return 'behavior';
  if (issue.networkRoute || issue.networkSites) return 'deployment';
  return issueCollections.get(/^(?:assemblyLibrary\[\d+\]\.)?(\w+)/.exec(issue.path)?.[1]);
}

function readFacts(model, issues, runState) {
  const members = [...model.instances, ...(model.assemblies ?? [])];
  const connectorInstances = model.connectorInstances ?? [];
  const located = diagramProblems(model, issues);
  const problems = new Map();
  for (const [index, issue] of issues.entries()) {
    const step = issueStep(issue);
    if (step) problems.set(step, [...(problems.get(step) ?? []), located[index]]);
  }
  const typesInUse = new Set([model, ...(model.assemblyLibrary ?? [])].flatMap(scope => (scope.instances ?? []).map(item => item.type)));
  return {
    model, members, problems, run: runState, typesInUse,
    memberTypes: new Set(members.map(item => ('definition' in item ? `assembly:${item.definition}` : item.type))).size,
    connectorCount: model.connections.length + connectorInstances.length,
    attached: model.connections.length > 0 || connectorInstances.some(item => item.attachments?.length),
    starterTypes: model.types.filter(type => typesInUse.has(type.id) && isStarterBehavior(type)).map(type => type.id),
  };
}

function problemGuidance(step) {
  return facts => {
    const [first, ...others] = facts.problems.get(step);
    const [action] = first.actions;
    return {
      status: count(others.length + 1, 'problem'),
      advice: first.message,
      action: action ? locate(action.label, action.target) : open('Open Architecture', 'topology'),
    };
  };
}

function firstOutputPort({ model, members }) {
  for (const member of members) {
    const port = memberDefinition(model, member)?.outputs[0];
    if (!port) continue;
    const kind = 'definition' in member ? 'assembly' : 'instance';
    return locate(`Show ${member.id}.${port.id}`, { view: { kind: 'topology' }, kind: 'node', id: `${kind}:${member.id}`, port: port.id });
  }
  return open('Open Architecture', 'topology');
}

/** What each step says, and offers to do, in each of its states. */
const guidance = {
  requirements: {
    todo: () => ({
      status: 'no requirements yet',
      advice: 'Describe what a user needs or how well the system should respond. You can link a scenario to the model later.',
      action: open('Define requirements', 'requirements'),
    }),
    done: ({ model: { review } }) => ({
      status: count(review.requirements?.length ?? 0, 'functional requirement') + ' and ' +
        count(review.scenarios?.length ?? 0, 'quality scenario'),
      advice: 'Review the requirements and link quality scenarios to your workloads.',
      action: open('Open Requirements', 'requirements'),
    }),
  },
  components: {
    todo: () => ({
      status: 'no components yet',
      advice: 'Add a runtime component that helps fulfill a requirement. Each component is an instance of a component type.',
      action: add('Add component', 'topology', 'component'),
    }),
    done: facts => ({
      status: `${count(facts.members.length, 'component')} of ${count(facts.memberTypes, 'type')}`,
      advice: 'Add components, or place another instance of a type you already have.',
      action: open('Open Architecture', 'topology'),
    }),
  },
  connectors: {
    todo: facts => ({
      status: 'no connectors yet',
      advice: 'Connect an output port to an input port that accepts the same event type: select the + on the output, then the input.',
      action: firstOutputPort(facts),
    }),
    attention: problemGuidance('connectors'),
    done: facts => ({
      status: facts.connectorCount ? count(facts.connectorCount, 'connector') : 'none needed yet',
      advice: 'Connectors carry events from an output port to the input ports that accept them.',
      action: open('Open Architecture', 'topology'),
    }),
  },
  behavior: {
    todo: () => ({
      status: 'no components yet',
      advice: 'Behavior belongs to component types. Add a component to create its type.',
      action: add('Add component', 'topology', 'component'),
    }),
    attention: problemGuidance('behavior'),
    defaults: ({ starterTypes }) => ({
      status: `${count(starterTypes.length, 'type')} on the starter behavior`,
      advice: `${joinNames(starterTypes)} still ${starterTypes.length === 1 ? 'uses' : 'use'} the starter behavior: ` +
        '10 ms of processing, then one event out. Set the processing times your design assumes.',
      action: locate(`Open ${starterTypes[0]} behavior`, { view: { kind: 'behavior', typeId: starterTypes[0] } }),
    }),
    done: facts => ({
      status: `${count(facts.typesInUse.size, 'type')} in use`,
      advice: 'Each component type sets how its instances process the events they receive.',
      action: open('Open Library', 'library'),
    }),
  },
  deployment: {
    todo: () => ({
      status: 'no hosts yet',
      advice: 'Hosts are the machines your components run on. Adding a component creates an automatic host.',
      action: add('Add host', 'deployment-diagram', 'host'),
    }),
    attention: problemGuidance('deployment'),
    defaults: () => ({
      status: 'one automatic host',
      advice: 'Every component runs on one automatic host with a single processing lane. Add hosts and lanes to model your hardware.',
      action: open('Open Deployment', 'deployment-diagram'),
    }),
    done: facts => ({
      status: count(facts.model.hosts.length, 'host'),
      advice: 'Components on the same host share its processing lanes and its failures.',
      action: open('Open Deployment', 'deployment-diagram'),
    }),
  },
  workload: {
    todo: () => ({
      status: 'no workloads yet',
      advice: 'No workload yet. A workload says how the system is used and what response you need.',
      action: add('Add workload', 'workload-diagram', 'workload'),
    }),
    attention: problemGuidance('workload'),
    done: facts => ({
      status: count(facts.model.workloads.length, 'workload'),
      advice: 'Each workload sets how requests arrive and the response they need.',
      action: open('Open Workloads', 'workload-diagram'),
    }),
  },
  simulate: {
    todo: () => ({ status: 'no results yet', advice: 'Run the workloads against this design.', action: run() }),
    attention: () => ({ status: 'Results are stale', advice: 'The design changed after the last run.', action: run() }),
    done: () => ({
      status: 'Results are current',
      advice: 'The results describe the design as it is now.',
      action: open('Open Results', 'results'),
    }),
  },
  improve: {
    locked: () => ({ status: 'needs results', advice: 'Run the design first. Its results show where to improve it.', action: run() }),
    open: () => ({
      status: 'styles and tactics',
      advice: 'Save a version, change one thing, and compare the versions.',
      action: open('Open styles and tactics', 'design'),
    }),
  },
};

/** Each step's state; Needs attention means a run-blocking problem points at the step. */
const stateRules = {
  requirements: ({ model: { review } }) => review?.requirements?.length || review?.scenarios?.length ? 'done' : 'todo',
  components: ({ members }) => (members.length ? 'done' : 'todo'),
  connectors({ members, attached, problems }) {
    if (problems.has('connectors')) return 'attention';
    return members.length < 2 || attached ? 'done' : 'todo';
  },
  behavior({ members, problems, starterTypes }) {
    if (!members.length) return 'todo';
    if (problems.has('behavior')) return 'attention';
    return starterTypes.length ? 'defaults' : 'done';
  },
  deployment({ model: { hosts }, problems }) {
    if (!hosts.length) return 'todo';
    if (problems.has('deployment')) return 'attention';
    return hosts.length === 1 && isStarterHost(hosts[0]) ? 'defaults' : 'done';
  },
  workload({ model: { workloads }, problems }) {
    if (!workloads.length) return 'todo';
    return problems.has('workload') ? 'attention' : 'done';
  },
  simulate: facts => ({ none: 'todo', current: 'done', stale: 'attention' })[facts.run],
  improve: facts => (facts.run === 'none' ? 'locked' : 'open'),
};

function nextStep(steps) {
  return (steps.find(step => step.state === 'todo' || step.state === 'attention') ??
    steps.find(step => step.state === 'defaults') ?? steps.at(-1)).id;
}

/** Report each step of the method with its state, and name the step to take next. */
export function designPath(model, { issues = [], run: runState = 'none' } = {}) {
  const facts = readFacts(model, issues, runState);
  const steps = [...stepLabels].map(([id, label]) => {
    const state = stateRules[id](facts);
    return { id, label, state, ...guidance[id][state](facts) };
  });
  // Keep the first step available without interrupting a design that already has runtime components.
  const suggestions = facts.members.length ? steps.filter(step => step.id !== 'requirements') : steps;
  return { steps, next: nextStep(suggestions) };
}

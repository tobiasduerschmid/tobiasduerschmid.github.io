import { diagramProblems } from './diagram-issues.mjs';
import { memberDefinition } from './diagram-projection.mjs';
import {
  isAvailabilityView, isMonitoringConnector, isMonitoringTypePort, isWatchdog, shownLocation,
} from './monitoring-filter.mjs';

/*
 * Where a design stands in the modeling method, and what to do next. Reads an authored design, its
 * run-readiness issues (validateArchitecture with forRun) and the run state; returns plain data that
 * the editor guide renders. Run states: 'none' (never run), 'current' and 'stale' results.
 */

const stepLabels = new Map([
  ['requirements', 'Requirements'], ['types', 'Component types'], ['architecture', 'Architecture'],
  ['availability', 'Availability'], ['deployment', 'Deployment'], ['workload', 'Workload'], ['simulate', 'Simulate'],
  ['improve', 'Improve'],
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
const defineType = () => add('Define a component type', 'library', 'component');
// Watchdog types are added in Availability and are no component type of the work.
const componentTypesOf = model => model.types.filter(type => !type.watch);

/** The design's first component type (not a watchdog type), the one a first component is placed of; undefined without one. */
export function firstComponentType(model) {
  return componentTypesOf(model)[0];
}

// Place one component of the first component type, or define a type first while there is none.
const placeOrDefine = first => (first ? add('Place a component', 'topology', `type:${first.id}`) : defineType());

/** The second call to action of the empty Architecture's start card: the Architecture step's own first action. */
export function startCardAction(model) {
  return placeOrDefine(firstComponentType(model));
}
const editType = typeId => locate(`Edit ${typeId}`, { view: { kind: 'library' }, kind: 'node', id: `type:${typeId}` });
const count = (amount, noun) => `${amount} ${noun}${amount === 1 ? '' : 's'}`;

function joinNames(names) {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

const issueCollections = new Map([
  ['connections', 'architecture'], ['connectorInstances', 'architecture'], ['hosts', 'deployment'],
  ['networkLinks', 'deployment'], ['sites', 'deployment'], ['siteLinks', 'deployment'], ['workloads', 'workload'], ['experiment', 'workload'],
]);

/** Whether a located problem is on a watchdog, a monitoring connector or one of their lines, which Availability shows. */
function concernsMonitoring(model, problem) {
  const [target] = problem?.targets ?? [];
  return Boolean(target) && isAvailabilityView(shownLocation(model, target).view);
}

/** A run-blocking issue points at the one step whose element causes it; `problem` is where the diagrams show it. */
function issueStep(model, issue, problem) {
  if (issue.missingHandler || issue.missingRule || issue.ambiguousRule) return 'types';
  if (issue.networkRoute || issue.networkSites) return 'deployment';
  if (/^types\[\d+\]\.(watch|heartbeats)/.test(issue.path)) return 'availability';
  const step = issueCollections.get(/^(?:assemblyLibrary\[\d+\]\.)?(\w+)/.exec(issue.path)?.[1]);
  return step === 'architecture' && concernsMonitoring(model, problem) ? 'availability' : step;
}

function readFacts(model, issues, runState) {
  // Architecture counts what its view shows: no watchdog, no monitoring connector, no line to a watchdog.
  const watchdogIds = new Set(model.instances.filter(item => isWatchdog(model, item)).map(item => item.id));
  const atWatchdog = address => watchdogIds.has(address.split('.')[0]);
  const members = [...model.instances.filter(item => !watchdogIds.has(item.id)), ...(model.assemblies ?? [])];
  const connections = model.connections.filter(link => !atWatchdog(link.from) && !atWatchdog(link.to));
  const connectorInstances = (model.connectorInstances ?? []).filter(item => !isMonitoringConnector(model, item));
  const located = diagramProblems(model, issues);
  const problems = new Map();
  for (const [index, issue] of issues.entries()) {
    const step = issueStep(model, issue, located[index]);
    if (step) problems.set(step, [...(problems.get(step) ?? []), located[index]]);
  }
  // Watchdog types belong to Availability: their Watch is their behavior, so they have no rule of their own.
  const componentTypes = componentTypesOf(model);
  const scopeInstances = [model, ...(model.assemblyLibrary ?? [])].flatMap(scope => scope.instances ?? []);
  return {
    model, members, problems, run: runState, componentTypes,
    connectorCount: connections.length + connectorInstances.length,
    attached: connections.length > 0 || connectorInstances.some(item => item.attachments?.length),
    starterTypes: componentTypes.filter(isStarterBehavior).map(type => type.id),
    typesWithoutRule: componentTypes.filter(type => !type.handlers?.length).map(type => type.id),
    typesWithoutResponsibilities: componentTypes.filter(type => !type.purpose && !type.responsibilities?.length).map(type => type.id),
    failureTimes: [...scopeInstances, ...model.hosts].filter(item => (item.mttfMs ?? null) !== null).length,
    watchdogs: scopeInstances.filter(item => isWatchdog(model, item)).length,
  };
}

/** A step's guidance while problems need attention there: the first problem, and its action or else `fallback`. */
function problemGuidance(step, fallback) {
  return facts => {
    const [first, ...others] = facts.problems.get(step);
    const [action] = first.actions;
    return {
      status: count(others.length + 1, 'problem'),
      advice: first.message,
      action: action ? locate(action.label, action.target) : fallback,
    };
  };
}

function firstOutputPort({ model, members }) {
  for (const member of members) {
    // Monitoring ports (echo, heartbeat) are Availability's: Architecture does not show them.
    const definition = memberDefinition(model, member);
    const port = definition?.outputs.find(output => !isMonitoringTypePort(model, definition.id, output.id));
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
        count(review.scenarios?.length ?? 0, 'quality attribute scenario'),
      advice: 'Review the requirements and link quality attribute scenarios to your workloads.',
      action: open('Open Requirements', 'requirements'),
    }),
  },
  types: {
    todo: () => ({
      status: 'no component types yet',
      advice: 'Say which kinds of parts the system has. A component type states what it receives, how long it works, and what it sends.',
      action: defineType(),
    }),
    attention: problemGuidance('types', open('Open Components', 'library')),
    // A type without a rule first, then the starter behavior, then a type that does not say what it is responsible for.
    defaults: ({ typesWithoutRule, starterTypes, typesWithoutResponsibilities }) => {
      if (typesWithoutRule.length) {
        return {
          status: `${count(typesWithoutRule.length, 'type')} without a rule`,
          advice: typesWithoutRule.length === 1
            ? `${typesWithoutRule[0]} receives nothing yet. Say what it receives, how long it works, and what it sends.`
            : `${joinNames(typesWithoutRule)} receive nothing yet. Say what each receives, how long it works, and what it sends.`,
          action: editType(typesWithoutRule[0]),
        };
      }
      if (starterTypes.length) {
        return {
          status: `${count(starterTypes.length, 'type')} on the starter behavior`,
          advice: `${joinNames(starterTypes)} still ${starterTypes.length === 1 ? 'uses' : 'use'} the starter behavior: ` +
            '10 ms of processing, then one event out. Set the processing times your design assumes.',
          action: editType(starterTypes[0]),
        };
      }
      const [first] = typesWithoutResponsibilities;
      return {
        status: `${count(typesWithoutResponsibilities.length, 'type')} without responsibilities`,
        advice: `${first} has no responsibilities yet. Say what it must know, do or decide.`,
        action: editType(first),
      };
    },
    done: facts => ({
      status: count(facts.componentTypes.length, 'component type'),
      advice: 'Each component type sets how its components process what they receive.',
      action: open('Open Components', 'library'),
    }),
  },
  architecture: {
    todo: facts => (facts.members.length ? {
      status: 'no connectors yet',
      advice: 'Connect an output port to an input port that accepts the same event type: select the + on the output, then the input.',
      action: firstOutputPort(facts),
    } : {
      status: 'no components yet',
      advice: 'Place a component of each type the system needs.',
      action: placeOrDefine(facts.componentTypes[0]),
    }),
    attention: problemGuidance('architecture', open('Open Architecture', 'topology')),
    done: facts => ({
      status: `${count(facts.members.length, 'component')}, ${count(facts.connectorCount, 'connector')}`,
      advice: 'Components are instances of your types. Connectors carry events from an output port to the input ports that accept them.',
      action: open('Open Architecture', 'topology'),
    }),
  },
  availability: {
    attention: problemGuidance('availability', open('Open Availability', 'availability')),
    defaults: () => ({
      status: 'nothing can fail',
      advice: 'No component or host fails in this design. Give one a mean time to failure to see how the design copes.',
      action: open('Open Availability', 'availability'),
    }),
    done: facts => ({
      status: `${count(facts.failureTimes, 'failure time')}, ${count(facts.watchdogs, 'watchdog')}`,
      advice: 'Failure times and watchdogs decide how long the system is up.',
      action: open('Open Availability', 'availability'),
    }),
  },
  deployment: {
    todo: () => ({
      status: 'no hosts yet',
      advice: 'Hosts are the machines your components run on. Adding a component creates an automatic host.',
      action: add('Add host', 'deployment-diagram', 'host'),
    }),
    attention: problemGuidance('deployment', open('Open Deployment', 'deployment-diagram')),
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
    attention: problemGuidance('workload', open('Open Workloads', 'workload-diagram')),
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
  types({ componentTypes, problems, starterTypes, typesWithoutRule, typesWithoutResponsibilities }) {
    if (!componentTypes.length) return 'todo';
    if (problems.has('types')) return 'attention';
    return starterTypes.length || typesWithoutRule.length || typesWithoutResponsibilities.length ? 'defaults' : 'done';
  },
  architecture({ members, attached, problems }) {
    if (!members.length) return 'todo';
    if (problems.has('architecture')) return 'attention';
    return members.length < 2 || attached ? 'done' : 'todo';
  },
  availability({ problems, failureTimes, watchdogs }) {
    if (problems.has('availability')) return 'attention';
    return failureTimes || watchdogs ? 'done' : 'defaults';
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

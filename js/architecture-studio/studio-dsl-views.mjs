import { behavior } from './studio-dsl-behavior.mjs';
import { connectorDefinition, splitConnectorDeclarations } from './studio-dsl-connectors.mjs';
import { representation, scopedAttachments, systemStructure } from './studio-dsl-structure.mjs';
import {
  alternatives, fail, fieldPath, id, listOf, mapped, measured, milliseconds, nullable, number, percentage, property, record, slot, symbolReference,
  text, watts,
} from './studio-dsl-schema.mjs';

const required = { required: true };
const many = { required: true, repeat: true };
const repeat = empty => ({ repeat: true, empty });

const outage = record(['At', ['atMs', milliseconds], 'For', ['forMs', milliseconds]]);
const host = record([id()], [
  property('Lanes', 'slots', number, required),
  property('Scheduling', 'scheduling', alternatives('arrival', 'priority', 'deadline')),
  property('MeanFailure', 'mttfMs', nullable(milliseconds, 'never'), required),
  property('MeanRepair', 'mttrMs', nullable(milliseconds, 'never'), required),
  property('IdlePower', 'idleW', watts, required), property('ActivePower', 'activeW', watts, required),
  property('DownPower', 'downW', watts, required), property('Site', 'site', symbolReference('site')),
  slot('Outage', 'outages', outage, repeat('Outages')),
]);
const placement = record([id('instance', 'instance'), 'To', id('host', 'host')]);
const roleBinding = record([id('memberRole', 'memberHostRole'), 'To', id('host', 'host')]);
const allocations = [slot('Allocate', 'allocations', placement, many), slot('Bind', 'bindings', roleBinding, many)];

const link = record([id()], [
  property('From', 'from', symbolReference('physicalHost'), required),
  property('To', 'to', symbolReference('networkDestination'), required),
  property('Latency', 'latencyMs', milliseconds, required),
  property('Bandwidth', 'bandwidthMbps', measured(number, 'Mbps'), required),
  property('Bidirectional', 'bidirectional', alternatives(true, false)),
  slot('Outage', 'outages', outage, repeat('Outages')),
]);
const bandwidth = measured(number, 'Mbps');
const site = record([id()], [
  property('Latency', 'latencyMs', milliseconds, required), property('Bandwidth', 'bandwidthMbps', bandwidth, required),
]);
const siteLink = record([id()], [
  property('From', 'from', symbolReference('site'), required), property('To', 'to', symbolReference('siteDestination'), required),
  property('Latency', 'latencyMs', milliseconds, required), property('Bandwidth', 'bandwidthMbps', bandwidth, required),
  slot('Outage', 'outages', outage, repeat('Outages')),
]);
const eventSize = record([id('event', 'event'), ['bytes', measured(number, 'B')]]);
const deploymentFields = record([], [
  slot('Host', 'hosts', host, many), slot('Site', 'sites', site, repeat('Sites')), slot('SiteLink', 'siteLinks', siteLink, repeat('SiteLinks')),
  slot('Link', 'networkLinks', link, repeat('Links')),
  slot('EventSize', 'eventSizeRecords', eventSize, repeat('EventSizes')), ...allocations,
]);
const deployment = mapped(deploymentFields, ({ eventSizeRecords, ...design }, _note, { locations }, path) => {
  if (eventSizeRecords === undefined) return design;
  const sizes = new Map();
  for (const [index, { event, bytes }] of eventSizeRecords.entries()) {
    const source = fieldPath(path, `eventSizeRecords[${index}]`);
    const target = fieldPath(path, `eventSizes.${event}`);
    if (sizes.has(event)) fail(`Give ${event} one payload size.`, locations.get(source), target);
    sizes.set(event, bytes);
    locations.copyPrefix(`${source}.bytes`, target);
  }
  return { ...design, eventSizes: Object.fromEntries(sizes) };
}, ({ eventSizes, ...design }) => ({
  ...design, ...(eventSizes !== undefined && { eventSizeRecords: Object.entries(eventSizes).map(([event, bytes]) => ({ event, bytes })) }),
}));
const scopedDeployment = record([id()], [property('HostRole', 'hostRoles', undefined, many), ...allocations]);

const assertion = record([id('output', 'outputEndpoint')], [
  property('Count', 'count', number, required), property('Within', 'withinMs', milliseconds),
]);
const observation = record([id(), 'At', id('output', 'outputEndpoint')], [
  property('Deadline', 'deadlineMs', milliseconds),
  property('RequestClasses', 'requestClasses', listOf(symbolReference('requestClass'))),
], { optionalBody: true });
const workload = record([id()], [
  property('Target', 'target', symbolReference('inputEndpoint'), required),
  property('Completion', 'completion', symbolReference('outputEndpoint'), required),
  property('Schedule', 'schedule', alternatives('once', 'periodic', 'poisson'), required),
  property('RequestClass', 'requestClass', symbolReference('requestClass')),
  property('Priority', 'priority', number),
  property('Start', 'startMs', milliseconds, required), property('Interval', 'intervalMs', nullable(milliseconds, 'none')),
  property('Until', 'untilMs', nullable(milliseconds, 'none')), property('Deadline', 'deadlineMs', milliseconds, required),
  property('OnTime', 'onTimeTarget', percentage),
  slot('Assert', 'assertions', assertion, repeat('Assertions')),
  slot('Observe', 'observations', observation, repeat('Observations')),
]);
const experiment = record([], [
  property('Horizon', 'horizonMs', milliseconds, required), property('Replications', 'replications', number, required),
  property('Seed', 'seed', number, required), property('ObserveFrom', 'observationStartMs', milliseconds),
  property('ObserveUntil', 'observationEndMs', milliseconds),
]);
const workloads = record([], [
  slot('Workload', 'workloads', workload, many), slot('Experiment', 'experiment', experiment, required),
]);

const library = record([], [
  slot('ComponentType', 'types', behavior, many),
  slot('ConnectorType', 'connectorTypes', connectorDefinition, repeat('ConnectorTypes')),
  slot('Representation', 'assemblyLibrary', representation, repeat('Representations')),
]);
const systemSections = [
  slot('Library', 'librarySection', library), slot('Deployment', 'deploymentSection', deployment),
  slot('Workloads', 'workloadsSection', workloads),
];
export const systemSectionNames = systemSections.map(section => section.name);
const point = record([['name', text], 'At', ['x', number], ['y', number]]);
const positions = mapped(record([['name', text]], [slot('Position', 'positions', point, many)]),
  ({ name, positions }, _note, { locations }, path) => {
    const points = new Map();
    for (const [index, { name: member, x, y }] of positions.entries()) {
      if (points.has(member)) fail('Position a member only once per view.', locations.get(`${path}.positions[${index}]`), path);
      points.set(member, { x, y });
    }
    return { name, points: Object.fromEntries(points) };
  }, ({ name, points }) => ({ name, positions: Object.entries(points).map(([name, point]) => ({ name, ...point })) }));
const layout = mapped(record([], [slot('View', 'views', positions, many)]), ({ views }, _note, { locations }, path) => {
  const result = new Map();
  for (const [index, { name, points }] of views.entries()) {
    if (result.has(name)) fail('Declare a layout view only once.', locations.get(`${path}.views[${index}]`), path);
    result.set(name, points);
  }
  return Object.fromEntries(result);
}, value => ({ views: Object.entries(value).map(([name, points]) => ({ name, points })) }));
const system = scopedAttachments(splitConnectorDeclarations(record([['title', text]], [...systemStructure, ...systemSections, slot('Layout', 'diagramLayout', layout)])));

/** The projection and parser use the same view's declaration names and fields. */
export function viewGrammar({ kind, assembly }) {
  if (kind === 'topology') return assembly ? ['Representation', representation] : ['System', system];
  if (kind === 'deployment') return ['Deployment', assembly ? scopedDeployment : deployment];
  if (kind === 'behavior') return ['Behavior', behavior];
  if (kind === 'connector') return ['ConnectorType', connectorDefinition];
  if (kind === 'workload') return ['Workloads', workloads];
  if (kind === 'library') return ['Library', library];
  return undefined;
}

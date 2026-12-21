import { analyzeArchitecture, elaborateArchitecture, validateArchitecture } from '../architecture-studio/analysis.mjs';
import { missionDesign, queueJobs, rescueJobs } from './studio-model.mjs';

// Studio's text editor can reorder object fields while preserving array order.
function equivalent(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return Array.isArray(left) === Array.isArray(right) && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && equivalent(left[key], right[key]));
}

export class MissionConstraint extends Error {}

function requireDesign(condition, correction) {
  if (!condition) throw new MissionConstraint(correction);
}

function instance(design, id) {
  const component = design.instances.find(item => item.id === id);
  requireDesign(component, `Restore the ${id} instance so the crew can test its service.`);
  return component;
}

function behavior(design, id) {
  const { type } = instance(design, id);
  const definition = design.types.find(item => item.id === type);
  requireDesign(definition, `Choose a component type for ${id}.`);
  return definition;
}

function action(design, id, input, output) {
  const handlers = behavior(design, id).handlers.filter(handler => handler.input === input);
  const outcome = handlers[0]?.outcomes[0];
  const valid = handlers.length === 1 && handlers[0].outcomes.length === 1 && !handlers[0].requestClass
    && !handlers[0].state && !outcome.timers?.length && (!output || equivalent(outcome.emit, [output]));
  requireDesign(valid, `Restore the ${id} handler for ${input}${output ? ' so it emits ' + output + ' once' : ''}.`);
  return outcome;
}

function airPlan(design) {
  const services = design.instances.filter(item => item.id !== 'monitor');
  requireDesign(instance(design, 'monitor').host === 'Reserve', 'Keep the monitor on reserve power.');
  requireDesign(services.length && services.every(s => ['RailA', 'RailB'].includes(s.host)),
    'Deploy the air controllers on RailA or RailB. Only the monitor has reserve power.');
  action(design, 'monitor', 'sample', 'check');
  action(design, 'monitor', 'confirm', 'ready');
  const probes = services.map(({ id }) => {
    action(design, id, 'probe', 'result');
    const probe = design.connections.find(link => link.from === 'monitor.check' && link.to === id + '.probe');
    const reply = design.connections.find(link => link.from === id + '.result' && link.to === 'monitor.confirm');
    requireDesign(probe && reply, `Connect the monitor to ${id}.probe and return ${id}.result to monitor.confirm.`);
    return probe.mode;
  });
  requireDesign(design.connections.length === 2 * services.length && new Set(probes).size === 1
    && ['queue', 'dispatch'].includes(probes[0]), 'Use one probe and one reply per controller. Choose the same probe mode for each.');
  const replication = probes[0] === 'dispatch' ? 'replicated' : 'active';
  return {
    replication: services.length === 1 ? 'single' : replication,
    placement: new Set(services.map(s => s.host)).size === 2 ? 'isolated' : 'together',
  };
}

function transmission(design, id, option) {
  const { durationMs } = action(design, id, 'start', 'done');
  const short = rescueJobs({ [option]: 'short' })[id].duration;
  const full = rescueJobs({ [option]: 'full' })[id].duration;
  requireDesign(durationMs === short || durationMs === full,
    `The ${id} service needs ${short} ticks for a short message or ${full} for a full one.`);
  return durationMs === full ? 'full' : 'short';
}

function schedulePlan(design, rescue) {
  const processor = rescue ? 'RailA' : 'ShipProcessor';
  requireDesign(design.hosts.find(host => host.id === processor)?.slots === 1
    && design.instances.every(item => item.host === processor), `Only one processor slot on ${processor} is available for this burst.`);
  const plan = rescue ? { voice: transmission(design, 'signal', 'voice'), charts: transmission(design, 'archive', 'charts') } : {};
  const jobs = rescue ? rescueJobs(plan) : queueJobs;
  const { emit } = action(design, 'scheduler', 'start');
  for (const [id, job] of Object.entries(jobs)) {
    const { durationMs } = action(design, id, 'start', 'done');
    requireDesign(durationMs === job.duration, `${job.name} needs ${job.duration} ticks on this processor. Restore its service time.`);
  }
  const requests = emit.map(output => design.connections.find(link => link.from === 'scheduler.' + output));
  const order = requests.map(link => link?.to.split('.')[0]);
  const count = Object.keys(jobs).length;
  const complete = requests.length === count && design.connections.length === count && new Set(order).size === count
    && order.every((id, index) => Object.hasOwn(jobs, id) && requests[index].to === id + '.start');
  requireDesign(complete, 'Have the scheduler release each required job once through its start port.');
  if (!rescue) plan.communication = requests[order.indexOf('archive')].mode === 'call' ? 'blocking' : 'async';
  // A blocking archive first in line leaves the scheduler only the remaining jobs to prioritize.
  const queued = plan.communication === 'blocking' && order[0] === 'archive' ? order.slice(1) : order;
  plan.scheduling = queued.every((id, index) => !index || jobs[queued[index - 1]].deadline <= jobs[id].deadline)
    ? 'deadline' : 'arrival';
  return plan;
}

function launchPlan(design) {
  action(design, 'radio', 'deliver', 'delivery');
  action(design, 'bay', 'fire', 'sent');
  const linked = (from, to) => design.connections.some(link => link.from === from && link.to === to);
  const receiver = linked('radio.delivery', 'filter.request') && linked('filter.forward', 'bay.fire');
  const sender = linked('filter.forward', 'radio.deliver') && linked('radio.delivery', 'bay.fire');
  requireDesign(design.connections.length === 2 && (sender || receiver), 'Connect the radio, order filter and launch bay in one delivery path.');
  const deployed = instance(design, 'radio').host === 'Bridge' && instance(design, 'bay').host === 'Hangar'
    && instance(design, 'filter').host === (receiver ? 'Hangar' : 'Bridge');
  requireDesign(deployed, 'Place the sender on the bridge and the receiver in the hangar. Check which side of the radio link runs the filter.');
  const { states = [] } = behavior(design, 'filter');
  return {
    location: receiver ? 'receiver' : 'sender',
    key: states.includes('SeenText') || states.includes('SeenFlightText') ? 'payload' : 'number',
    history: states.includes('SeenBoth') || states.includes('SeenFlightText') ? 'all' : 'last',
  };
}

const inferPlan = [airPlan, model => schedulePlan(model, false), launchPlan, model => schedulePlan(model, true)];

/** Preserve the student's deployment and behavior. Only the experiment and crew workload are fixed. */
export function crewTrial(index, design, result, air) {
  requireDesign(design?.version === 1 && Array.isArray(design.instances) && Array.isArray(design.connections)
    && Array.isArray(design.types) && Array.isArray(design.hosts),
    'Open this mission’s starter design in Architecture Studio.');
  requireDesign(!design.connectorInstances?.length,
    'Use the starter components and direct connections so the crew can follow each request.');
  const operative = design.assemblies?.length || design.tacticApplications?.length ? elaborateArchitecture(design).model : design;
  const plan = inferPlan[index](operative);
  const { experiment, workloads, review } = missionDesign(index, plan, air);
  const model = { ...design, experiment, workloads, review };
  const [issue] = validateArchitecture(model, { forRun: true });
  if (issue) throw new MissionConstraint(`Check ${issue.path}. ${issue.message}`);
  const changed = !equivalent(design.workloads, workloads) || !equivalent(design.experiment, experiment);
  const current = !changed && equivalent(result?.experiment, experiment);
  const run = current ? result : analyzeArchitecture(model);
  return { design: model, instances: operative.instances, plan, run, changed };
}

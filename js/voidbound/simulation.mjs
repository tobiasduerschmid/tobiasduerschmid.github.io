import { singlePointsOfFailure } from '../architecture-studio/analysis.mjs';
import { crewTrial, MissionConstraint } from './mission-checks.mjs';
import { missionDesign, queueJobs, rescueJobs } from './studio-model.mjs';

export { queueJobs, rescueJobs };

function railFailures({ design, plan, instances }) {
  const [check] = singlePointsOfFailure(design);
  return ['A', 'B'].map(rail => {
    const survivor = rail === 'A' ? 'B' : 'A';
    const powered = check.reachable && !check.hosts.includes('Rail' + rail);
    let outcome = instances.length === 3 ? 'Both replicas lost power.' : 'All replicas lost power.';
    if (plan.replication === 'single') outcome = 'The only controller lost power.';
    if (powered) {
      const service = instances.find(item => item.host === 'Rail' + survivor);
      const label = plan.replication === 'active' ? 'an active replica' : 'the ' + service.id;
      outcome = `The monitor can reach ${label} on rail ${survivor}.`;
    }
    return { rail, powered, observation: `Rail ${rail} failed. ${outcome}` };
  });
}

function airFeedback(air, passed) {
  if (passed && air.replication === 'active') {
    return 'Each active replica handles every probe. The monitor accepts duplicate readings, but that extra work costs power.';
  }
  if (passed) return 'Fault isolation kept the service reachable. Dispatch sends each probe to one available copy and relies on detecting outages.';
  if (air.replication === 'single') {
    return 'Only one copy runs. A placement rule for a backup cannot help until there is a second service instance.';
  }
  return 'The replicas share a power supply. A single rail failure can still disable the entire service.';
}

function checkAir(trial) {
  const [reading] = trial.run.simulated.workloads[0].observations;
  const replies = reading.observed + reading.duplicates;
  const trace = [`Both rails online. One probe returned ${replies} reading${replies === 1 ? '' : 's'}.`];
  const expected = trial.plan.replication === 'active' ? trial.instances.length - 1 : 1;
  if (replies !== expected) {
    return { passed: false, trace, feedback: 'Check the controller response times and reply connections with both rails online.' };
  }
  const cuts = railFailures(trial);
  const passed = cuts.every(cut => cut.powered);
  trace.push(...cuts.map(cut => cut.observation));
  return { passed, trace, feedback: airFeedback(trial.plan, passed) };
}

// An editor can change which job finishes first without changing a single label.
function runSchedule({ run }, jobs) {
  const [burst] = run.simulated.workloads;
  const observations = [...burst.observations].sort((a, b) => (a.latency.meanMs ?? Infinity) - (b.latency.meanMs ?? Infinity));
  const trace = observations.map(({ id, latency, onTime, deadlineMs, observed, duplicates }) => {
    if (!observed) return `${jobs[id].name} had no completion by tick ${deadlineMs}.`;
    if (duplicates) return `${jobs[id].name} reported more than one completion.`;
    return `${jobs[id].name} finished at tick ${latency.meanMs}, due by ${deadlineMs}. ${onTime ? 'On time.' : 'Late.'}`;
  });
  const failed = observations.find(job => job.onTime !== 1 || job.duplicates);
  const passed = !failed && observations.length === Object.keys(jobs).length && burst.assertions.every(job => job.passed === 1);
  const feedback = failed
    ? `${jobs[failed.id].name} needs one completion by tick ${failed.deadlineMs}. Check what ran ahead of it and how long each message waited.`
    : 'Check that each job runs once and meets its deadline.';
  return { passed, trace, feedback };
}

function checkQueue(trial) {
  const result = runSchedule(trial, queueJobs);
  if (trial.plan.communication === 'blocking') {
    result.feedback = result.passed
      ? 'The blocking call worked because the scheduler released both urgent jobs first. An earlier archive call could delay them.'
      : 'A blocking call makes the scheduler wait for the archive. Which urgent requests can it release before it has to wait?';
  } else if (result.passed) {
    result.feedback = 'An asynchronous queue let the scheduler prioritize urgent work by deadline. The archive waited and still finished in time.';
  }
  return result;
}

function launchFeedback(location, counts, passed) {
  if (passed) return 'An idempotent receiver gives a retry no extra effect. The hangar remembered both orders for this flight.';
  if (location === 'sender') {
    return 'The link delivered 41 again after the sender’s check. The hangar needs to recognize repeated deliveries.';
  }
  if (counts[0] === 1 && counts[1] === 0) return 'Request 42 needs its own pod. Two different requests can contain the same command text.';
  if (counts[2] > 0) return 'The retry launched another pod. When request 41 comes back, the receiver still needs its earlier record.';
  return 'Check the filter’s state after each delivery. The hangar needs one pod for each distinct request.';
}

function checkLaunch({ design, plan, run }) {
  const { workloads, instances } = run.simulated;
  const counts = workloads.map(job => job.assertions[0].observed);
  const filter = instances.find(item => item.id === 'filter');
  let pods = 0;
  const trace = counts.map((launched, index) => {
    const number = design.workloads[index].requestClass.slice('Order'.length);
    pods += launched;
    if (launched > 1) return `Request ${number} launched ${launched} pods at once.`;
    return launched ? `Request ${number} launched pod ${pods}.` : `Request ${number} launched no pod.`;
  });
  if (plan.location === 'receiver' && filter.execution.n !== 3) {
    return { passed: false, trace, feedback: 'The receiver must process all three deliveries. A lost or unfinished request can hide a duplicate launch.' };
  }
  const passed = plan.location === 'receiver' && counts.length === 3 && counts[0] === 1 && counts[1] === 1 && counts[2] === 0;
  if (passed && workloads[2].assertions.some(assertion => assertion.observed !== 0)) {
    return { passed: false, trace, feedback: 'The receiver forwarded the retry. A delayed or lost launch command can still release another pod.' };
  }
  return { passed, trace, feedback: launchFeedback(plan.location, counts, passed) };
}

function checkRescue(trial, air) {
  const cut = railFailures(air).find(({ rail }) => rail === 'B');
  if (!cut.powered) {
    return { passed: false, trace: [cut.observation], feedback: 'The deployed air service needs a reachable controller on rail A.' };
  }
  const jobs = rescueJobs(trial.plan);
  const result = runSchedule(trial, jobs);
  const duration = Object.values(jobs).reduce((ticks, job) => ticks + job.duration, 0);
  const limit = jobs.archive.deadline;
  let feedback = result.feedback;
  if (duration > limit) {
    feedback = `The jobs need ${duration} ticks. Only ${limit} are available. Which transmission can you shorten?`;
  } else if (result.passed) {
    const finish = trial.run.simulated.workloads[0].observations.map(job => job.latency.meanMs);
    feedback = `Graceful degradation kept air flowing in the cabins and docking collar. You sent less data to finish in ${Math.max(...finish)} of ${limit} ticks.`;
  }
  return { passed: result.passed, trace: [cut.observation, ...result.trace], feedback };
}

const checks = [checkAir, checkQueue, checkLaunch, checkRescue];

/** The editor supplies the run for its current design. A different experiment needs a separate crew run. */
export function evaluateMission(index, design, result, airDesign) {
  try {
    const air = index === 3 ? crewTrial(0, airDesign) : undefined;
    const trial = crewTrial(index, design, result, air?.plan);
    const outcome = checks[index](trial, air);
    if (trial.changed) outcome.trace.unshift('The crew reran your design with the original workload, measurements and time limits.');
    return { ...outcome, plan: trial.plan };
  } catch (error) {
    const feedback = error instanceof MissionConstraint ? error.message
      : 'Check the components and connections in Studio or reopen the starter design for this mission.';
    return { passed: false, trace: ['The crew could not run its required checks on this design.'], feedback, plan: {} };
  }
}

// Guided choices and free edits run against the same acceptance criteria.
export function testAir(plan) {
  return evaluateMission(0, missionDesign(0, plan));
}

export function testQueue(plan) {
  return evaluateMission(1, missionDesign(1, plan));
}

export function testLaunch(plan) {
  return evaluateMission(2, missionDesign(2, plan));
}

export function testRescue(plan, air) {
  return evaluateMission(3, missionDesign(3, plan, air), undefined, missionDesign(0, air));
}

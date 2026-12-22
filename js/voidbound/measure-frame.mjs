// Last Light's measuring adapter: the docking frame of a design, as Architecture Studio simulates it. The frame is
// the four jobs on the one-lane processor, each report aimed at its job with its own deadline and priority, under
// the processor's scheduling and the design's service times. The tracker's connections are counted, not timed,
// with one exception the Studio's run of four reports at tick 0 would miss: when the tracker calls each listener
// in turn, it waits for each reply before its next call, so only one report waits at the processor at a time and
// its scheduling has nothing to choose from. The reports then reach the processor in the tracker's call order,
// which a first-come-first-served run of the same reports reproduces. A measurement says nothing about how it was
// obtained.
//
// The buffer arithmetic of the plan in Design is calculated, not simulated: in the Studio, buffered charts on the
// same lane without preemption would delay crew air, so the honest model is the charts' backlog deferred off the
// frame (exercises/last-light-frame.mjs).
import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import { FRAME_TICKS, LISTENERS } from './exercises/last-light-frame.mjs';
import { dockingKnows, frameOf, withFrame } from './exercises/last-light-design.mjs';

export { bufferLastsFrames, lostAt, CHART_SHORTFALL_TICKS, DOCKING_FRAMES } from './exercises/last-light-frame.mjs';

/** Kite's run in Diagnose: the design with the voice channel and the charts sampled. */
const KITE_SAMPLED = { voice: 'sampled', charts: 'sampled' };

/** The frame as the Studio runs it: the processor, its four jobs and the four reports, nothing else. */
export function frameModel(design, { oneAtATime }) {
  const processor = design.hosts.find(host => host.id === 'Processor');
  const jobs = new Set(LISTENERS.map(job => job.id));
  return {
    ...structuredClone(design),
    hosts: [{ ...processor, scheduling: oneAtATime ? 'arrival' : processor.scheduling ?? 'arrival' }],
    types: design.types.filter(type => LISTENERS.some(job => job.type === type.id)),
    instances: design.instances.filter(instance => jobs.has(instance.id)),
    connections: [], connectorTypes: [], connectorInstances: [], styleClaims: [], tacticApplications: [], assemblies: [],
    experiment: { horizonMs: 2 * FRAME_TICKS, replications: 1, seed: 17 },
  };
}

/**
 * One stimulus against one recognised Last Light design: `frame`, the docking frame as designed, or `kite-sampled`,
 * the same with the voice channel and the charts sampled. Returns each job's finish tick, the jobs that finished
 * after their deadline, whether the reports reached the processor one at a time, and whether docking learns that
 * pod air acted.
 */
export function measure(design, { stimulusId }) {
  const run = stimulusId === 'kite-sampled' ? withFrame(design, KITE_SAMPLED) : design;
  const frame = frameOf(run);
  const oneAtATime = frame.connection === 'called-in-turn';
  const result = analyzeArchitecture(frameModel(run, { oneAtATime }));
  const finish = Object.fromEntries(LISTENERS.map(({ id }) => [id, result.simulated.workloads.find(item => item.id === id).latency.maxMs]));
  return {
    stimulusId,
    finish,
    due: Object.fromEntries(LISTENERS.map(({ id, deadline }) => [id, deadline])),
    late: LISTENERS.filter(({ id, deadline }) => finish[id] > deadline).map(({ id }) => id),
    scheduling: frame.scheduling,
    sampled: { voice: frame.voice === 'sampled', charts: frame.charts === 'sampled' },
    oneAtATime,
    dockingKnows: dockingKnows(run),
  };
}

/** The card's stimulus: the docking frame. */
export function measureAll(design) {
  return { frame: measure(design, { stimulusId: 'frame' }) };
}

/** Whether one frame meets the card's timing: every job finishes by its deadline. */
export function meetsMeasure(measurement) {
  return measurement.late.length === 0;
}

/** The card is met when every job finishes by its deadline and docking learns that pod air acted. */
export function meetsCard(all) {
  return meetsMeasure(all.frame) && all.frame.dockingKnows;
}

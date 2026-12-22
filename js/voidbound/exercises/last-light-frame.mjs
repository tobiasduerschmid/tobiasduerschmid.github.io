// Last Light's fixed numbers, in one place for the content, the design and the measuring: the four jobs that
// depend on the pods' position report, the docking frame, and the buffer arithmetic of the plan in Design.
// Pure data and arithmetic, so the content module can quote it without loading Architecture Studio.
//
// The durations and deadlines are the old Last Light's (studio-model.mjs rescueJobs): crew air and pod air take
// 2 ticks and are due by tick 4, the voice channel takes 3 (1 sampled) and is due by 7, the charts take 4 (2
// sampled) and are due by 10. The priorities are new: the order the crew would serve them in.

/** One docking frame: the ticks from one position report to the next. */
export const FRAME_TICKS = 10;

/** How long docking takes, in frames: Malik's number, which the buffer question needs. */
export const DOCKING_FRAMES = 20;

/** The jobs in the order their reports reach the processor as found, crew air's first and pod air's last. */
export const LISTENERS = Object.freeze([
  { id: 'crewAir', type: 'CrewAir', name: 'Crew air', ticks: { full: 2 }, deadline: 4, priority: 9 },
  { id: 'charts', type: 'Charts', name: 'The charts', ticks: { full: 4, sampled: 2 }, deadline: 10, priority: 3 },
  { id: 'voice', type: 'Voice', name: 'The voice channel', ticks: { full: 3, sampled: 1 }, deadline: 7, priority: 5 },
  { id: 'podAir', type: 'PodAir', name: 'Pod air', ticks: { full: 2 }, deadline: 4, priority: 8 },
].map(listener => Object.freeze({ ...listener, ticks: Object.freeze(listener.ticks) })));

export const listener = id => LISTENERS.find(item => item.id === id);

/** The processor's scheduling policies, as the Studio stores them. */
export const SCHEDULING = Object.freeze(['arrival', 'deadline', 'priority']);

/** How the two jobs that can be sampled run. */
export const SAMPLING = Object.freeze(['full', 'sampled']);

/**
 * With crew air, pod air and the voice channel in full (2 + 2 + 3 ticks), the charts get 3 of the 4 ticks they
 * need in each frame, so one tick of chart work piles up per frame. Calculated, not simulated.
 */
export const CHART_SHORTFALL_TICKS = listener('charts').ticks.full
  - (FRAME_TICKS - listener('crewAir').ticks.full - listener('podAir').ticks.full - listener('voice').ticks.full);

/** How many frames a buffer holding `bufferFrames` frames of charts lasts before it is full. */
export function bufferLastsFrames(bufferFrames) {
  return bufferFrames * listener('charts').ticks.full / CHART_SHORTFALL_TICKS;
}

/** The frame at which a full buffer first loses a position, or null when docking ends before it fills. */
export function lostAt(bufferFrames, dockingFrames = DOCKING_FRAMES) {
  const lasts = bufferLastsFrames(bufferFrames);
  return lasts < dockingFrames ? lasts + 1 : null;
}

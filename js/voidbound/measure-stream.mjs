// Keep Watching the Star's measuring adapter: what guidance and the archive get while the archive recalibrates.
// Architecture Studio simulates it: the readings are 30 workloads of 200 ms each (one run holds at most 32), and
// the archive's stall is a recalibration job that holds the archive for two seconds while readings wait for it.
// Two things the Studio does not report yet are read off the run instead, each in one function named after the
// Studio feature that will replace it:
// - the longest gap between guidance's updates (`longestGapBound`), bounded from each window's ages;
// - queue depth over time (`queueFullAtMs`), read as the first reading guidance gets late.
// A measurement says nothing about how it was obtained.
import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import {
  ARCHIVE_LIMIT_MS, FRESH_LIMIT_MS, READING_MS, STALL, existingComponentsEdited, feeds, normalize, windowed,
} from './exercises/keep-watching-design.mjs';

const LONG_STALL_MS = 4000;
// Readings and the archive's stall, by stimulus: the stall lasts this long, or there is none.
const stalls = { stall: STALL.forMs, calm: null, 'long-stall': LONG_STALL_MS };

/** The design as one run of `stimulusId` takes it. The style check plays no part in a measurement. */
function model(design, stimulusId) {
  const copy = { ...windowed(normalize(design)), styleClaims: [] };
  const forMs = stalls[stimulusId];
  if (forMs === null) copy.workloads = copy.workloads.filter(workload => workload.id !== 'recalibrate');
  else copy.types.find(type => type.id === 'Archive').handlers.find(handler => handler.input === 'recalibrate').outcomes[0].durationMs = forMs;
  return copy;
}

const finite = values => values.filter(value => typeof value === 'number' && Number.isFinite(value));

/**
 * Stand-in for the Studio's longest gap between completions: consecutive readings start 50 ms apart and finish
 * after their ages, so two updates are at most 50 ms plus the difference of the worst and the best age apart.
 * Null when a reading never reached guidance, which the bound cannot cover.
 */
export function longestGapBound(windows, missingGuidance = 0) {
  const ages = finite(windows.map(window => window.ageMs));
  const best = finite(windows.map(window => window.bestAgeMs));
  if (missingGuidance || !ages.length) return null;
  return READING_MS + Math.max(...ages) - Math.min(...best);
}

/**
 * One stimulus against one recognised design: `stall` (the archive recalibrates at second 1 for two seconds),
 * `calm` (no stall) or `long-stall` (four seconds). Ages are from capture to guidance's update; the archive's delay
 * is from capture to stored. Each window is 200 ms of readings.
 */
export function measure(design, { stimulusId }) {
  const result = analyzeArchitecture(model(design, stimulusId));
  const windows = result.simulated.workloads.filter(workload => /^r\d+$/.test(workload.id))
    .map(workload => {
      const stored = workload.observations.find(item => item.id === 'stored');
      return {
        atMs: Number(workload.id.slice(1)),
        arrivals: workload.arrivals,
        steered: workload.latency.n,
        ageMs: workload.latency.n ? workload.latency.maxMs : null,
        bestAgeMs: workload.latency.n ? workload.latency.minMs : null,
        stored: stored.observed,
        archiveDelayMs: stored.observed ? stored.latency.maxMs : null,
      };
    })
    .sort((left, right) => left.atMs - right.atMs);
  const missingGuidance = windows.reduce((sum, window) => sum + window.arrivals - window.steered, 0);
  const missingArchive = windows.reduce((sum, window) => sum + window.arrivals - window.stored, 0);
  const ages = finite(windows.map(window => window.ageMs));
  const delays = finite(windows.map(window => window.archiveDelayMs));
  const stale = window => window.steered < window.arrivals || window.ageMs > FRESH_LIMIT_MS;
  const { archive } = feeds(design);
  return {
    stimulusId,
    archiveCapacity: archive.kind === 'publish-subscribe' ? archive.consumerQueue : archive.capacity ?? 0,
    stall: stalls[stimulusId] === null ? null : { atMs: STALL.atMs, forMs: stalls[stimulusId] },
    worstAgeMs: ages.length ? Math.max(...ages) : null,
    gapBoundMs: longestGapBound(windows, missingGuidance),
    missingGuidance,
    worstArchiveDelayMs: delays.length ? Math.max(...delays) : null,
    missingArchive,
    firstStaleWindowMs: windows.find(stale)?.atMs ?? null,
    windows: windows.map(({ atMs, ageMs, archiveDelayMs }) => ({ atMs, ageMs, archiveDelayMs })),
  };
}

/**
 * The cards' stimuli, measured in one go: the stall, and normal collection with no stall. The stall's measurement
 * also carries `edited`, the existing component types a third consumer would edit, which the table counts.
 */
export function measureAll(design) {
  return {
    stall: { ...measure(design, { stimulusId: 'stall' }), edited: existingComponentsEdited(design) },
    calm: measure(design, { stimulusId: 'calm' }),
  };
}

/**
 * Whether one measurement meets both cards: every guidance update at most 200 ms old and no gap between updates
 * over 200 ms; every reading in the archive within 5 seconds, none missing.
 */
export function meetsMeasure(m) {
  return m.worstAgeMs !== null && m.worstAgeMs <= FRESH_LIMIT_MS && m.gapBoundMs !== null && m.gapBoundMs <= FRESH_LIMIT_MS
    && m.missingArchive === 0 && m.worstArchiveDelayMs !== null && m.worstArchiveDelayMs <= ARCHIVE_LIMIT_MS;
}

/** The cards are met when the design meets them through the stall and with no stall. */
export function meetsCard(all) {
  return Object.values(all).every(meetsMeasure);
}

/**
 * Stand-in for queue depth over time: the moment a queue in front of the archive filled and its sender started to
 * wait, read as the capture time of the first reading after the stall began whose guidance update came late. One
 * Studio run with one workload per reading from the stall's start: 31 readings, which with the recalibration is the
 * most a run holds. Null when
 * no reading in that time reached guidance late.
 */
export function queueFullAtMs(design) {
  const copy = model(design, 'stall');
  const template = copy.workloads.find(workload => workload.id === 'r0');
  const readings = [];
  for (let index = 0; index < 31; index += 1) {
    const atMs = STALL.atMs + index * READING_MS;
    readings.push({ ...structuredClone(template), id: 'once' + atMs, schedule: 'once', intervalMs: null, untilMs: null, startMs: atMs });
  }
  copy.workloads = [...readings, ...copy.workloads.filter(workload => workload.id === 'recalibrate')];
  const calm = measure(design, { stimulusId: 'calm' }).worstAgeMs;
  const late = analyzeArchitecture(copy).simulated.workloads
    .filter(workload => workload.id.startsWith('once') && (!workload.latency.n || workload.latency.maxMs > calm))
    .map(workload => Number(workload.id.slice(4)));
  return late.length ? Math.min(...late) : null;
}

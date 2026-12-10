// Describe a workload in the words of a quality-attribute scenario: stimulus, artifact,
// response and response measure. The document keeps one stored interval; the rate is derived.
import { withArticle } from './event-type-edits.mjs';

/** Arrival patterns in the course's words, over the unchanged schedule values. */
export const arrivalPatternLabels = {
  once: 'Single event',
  periodic: 'Periodic (steady rate)',
  poisson: 'Stochastic (random arrivals)',
};

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const rateFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
const isPositive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
// Twelve significant digits keep linked fields readable and a round trip within 1e-9.
const reciprocalOfThousand = value => (isPositive(value) ? Number((1000 / value).toPrecision(12)) : null);

/** A repeating workload with no rate yet starts at one request per second, so it stays runnable. */
export const defaultIntervalMs = 1000;

/** Requests per second for an interval in milliseconds, or null when there is no positive interval. */
export function ratePerSecond(intervalMs) {
  return reciprocalOfThousand(intervalMs);
}

/** The interval in milliseconds for a rate in requests per second, or null when there is no positive rate. */
export function intervalFromRate(perSecond) {
  return reciprocalOfThousand(perSecond);
}

const milliseconds = value => `${grouped.format(value)} ms`;
const rate = intervalMs => rateFormat.format(ratePerSecond(intervalMs));
const share = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** The share of requests that must be on time, as a percentage; an omitted share means every request. */
export function onTimePercent(workload) {
  return Number(((workload.onTimeTarget ?? 1) * 100).toPrecision(12));
}

/** A repeating workload's rate, such as "4 requests/s". */
export function rateLine(intervalMs) {
  const perSecond = rate(intervalMs);
  return `${perSecond} ${perSecond === '1' ? 'request' : 'requests'}/s`;
}

/** The card's response measure: "within 1,200 ms", or "95% within 1,200 ms" when not every request must be on time. */
export function responseMeasureLine(workload) {
  const percent = onTimePercent(workload);
  const within = `within ${milliseconds(workload.deadlineMs)}`;
  return percent < 100 ? `${share.format(percent)}% ${within}` : within;
}

/** A repeating pattern with no positive interval has no rate yet; its sentences say so instead of printing 0. */
const unsetRate = 'at a rate that is not set yet';

/** The card's line: when requests arrive and, for a repeating pattern, at what rate. */
export function arrivalLine(workload) {
  const { schedule, startMs, intervalMs } = workload;
  if (schedule === 'once') return `one request at ${milliseconds(startMs)}`;
  if (!isPositive(intervalMs)) return schedule === 'poisson' ? `at random, ${unsetRate}` : unsetRate;
  const every = `every ${milliseconds(intervalMs)} (${rateLine(intervalMs)})`;
  return schedule === 'poisson' ? `at random, about ${every}` : every;
}

function plural(noun) {
  if (/(?:s|x|z|ch|sh)$/.test(noun)) return `${noun}es`;
  if (/[^aeiou]y$/.test(noun)) return `${noun.slice(0, -1)}ies`;
  return `${noun}s`;
}

/** A list in words: "a", "a and b", "a, b and c". */
function listed(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join('');
}

/** An arrival mix as its shares in words: "80% SmallUpload and 20% LargeUpload". */
export function mixText(mix) {
  return listed(mix.map(({ event, share: fraction }) => `${share.format(Number((fraction * 100).toPrecision(12)))}% ${event}`));
}

function stimulus(workload, event) {
  const { schedule, target, startMs, intervalMs, mix } = workload;
  // Arrivals of several types name their shares after when they arrive.
  const types = mix?.length > 1 ? `, ${mixText(mix)}` : '';
  if (schedule === 'once') return `One ${event} arrives at ${target} at ${milliseconds(startMs)}${types}.`;
  const every = isPositive(intervalMs) ? `every ${milliseconds(intervalMs)} (${rate(intervalMs)} per second)` : unsetRate;
  if (schedule === 'poisson') {
    const many = event === 'request' ? 'Requests' : plural(event);
    return `${many} arrive at ${target} at random, ${isPositive(intervalMs) ? `on average ${every}` : every}${types}.`;
  }
  return `One ${event} arrives at ${target} ${every}${types}.`;
}

function arrivalWindow({ schedule, startMs, untilMs }) {
  if (schedule === 'once') return '';
  const start = startMs > 0 ? `start at ${milliseconds(startMs)}` : '';
  const stop = untilMs != null ? `stop before ${milliseconds(untilMs)}` : '';
  const parts = [start, stop].filter(Boolean);
  return parts.length ? ` Arrivals ${parts.join(' and ')}.` : '';
}

/**
 * Restate a workload as one scenario sentence.
 * @param eventOf maps an input address to its event type, or returns undefined when it is unknown.
 */
export function workloadSentence(workload, eventOf) {
  // A mix of one type is the type every arrival has.
  const event = (workload.mix?.length === 1 ? workload.mix[0].event : eventOf(workload.target)) ?? 'request';
  const percent = onTimePercent(workload);
  const subject = percent < 100 ? `At least ${share.format(percent)}%` : workload.schedule === 'once' ? 'It' : 'Each';
  const completes = workload.completionEvent ? ` as ${withArticle(workload.completionEvent)}` : '';
  const measure = `${subject} must reach ${workload.completion}${completes} within ${milliseconds(workload.deadlineMs)}.`;
  const requestClass = workload.requestClass ? ` Requests carry the class ${workload.requestClass}.` : '';
  return `${stimulus(workload, event)} ${measure}${arrivalWindow(workload)}${requestClass}`;
}

/** The experiment card's line: how long the modeled system runs and how often. */
export function experimentLine({ horizonMs, replications }) {
  return `${milliseconds(horizonMs)} simulated · ${grouped.format(replications)} ${replications === 1 ? 'run' : 'runs'}`;
}

/** A workload outcome's verdict level (`workloadOutcome(...).level`) in words. */
export const levelWords = { met: 'Deadline met', missed: 'Deadline missed', 'no-miss': 'No miss observed', undecided: 'Undecided', unknown: 'No verdict' };

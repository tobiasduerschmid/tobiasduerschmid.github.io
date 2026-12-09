// What a watchdog's and a component's failure settings say on the canvas and under the Watch fields: tagged
// values in the `name = value unit` form, and the sentence that states the consequence of interval and timeout.
// Pure: settings, the model and `watchExpectations` (from analysis.mjs) in, text out.

/** Whole milliseconds as typed, a computed bound to a tenth; no grouping, as tagged values show them. */
const plain = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 1 });
const millis = value => `${plain.format(value)} ms`;
const isNumber = value => typeof value === 'number' && Number.isFinite(value);

/** A watchdog's interval and timeout as tagged values. */
export function watchdogTags(watch) {
  return [`interval = ${millis(watch.intervalMs)}`, `timeout = ${millis(watch.timeoutMs)}`];
}

const watchMethods = { 'ping-echo': 'Ping/echo', heartbeat: 'Heartbeat' };

/** A Watch element's method and tagged values, as its element and a watchdog type's Watch line show them. */
export function watchDetail(watch) {
  return `${watchMethods[watch.method]} · ${watchdogTags(watch).join(', ')}`;
}

/** A component's mean time to failure and startup time, each only when it differs from its default (never, 0 ms). */
export function lifecycleTags(instance) {
  const tags = [];
  if (isNumber(instance.mttfMs) && instance.mttfMs > 0) tags.push(`mean failure = ${millis(instance.mttfMs)}`);
  if (isNumber(instance.startupMs) && instance.startupMs > 0) tags.push(`startup = ${millis(instance.startupMs)}`);
  return tags;
}

const components = n => `${n} ${n === 1 ? 'component' : 'components'}`;

function watching(id, watch, expectations) {
  const watched = new Set(expectations.map(expectation => expectation.component)).size;
  if (!watched) return `${id} watches no component yet. Drag from its port onto a component, or add one under Watched components.`;
  const checks = watch.method === 'heartbeat'
    ? `expects a heartbeat from ${components(watched)} every ${millis(watch.intervalMs)}`
    : `pings ${components(watched)} every ${millis(watch.intervalMs)}`;
  const latestMs = Math.max(...expectations.map(expectation => expectation.maxMs));
  return `${id} ${checks}. A crash is detected at most ${millis(latestMs)} after it happens.`;
}

/**
 * The sentence under a watchdog's Watch fields, or null when `watchdogId` is not a watchdog of `model`.
 * `expectations` is `watchExpectations(model)`; entries of other watchdogs are ignored.
 */
export function watchSentence(model, expectations, watchdogId) {
  const type = model.instances.find(instance => instance.id === watchdogId)?.type;
  const watch = model.types.find(entry => entry.id === type)?.watch;
  if (!watch) return null;
  const own = expectations.filter(expectation => expectation.watchdog === watchdogId);
  const reportOnly = watch.onFailure === 'report' ? ' It reports failures and does not restart.' : '';
  return `${watching(watchdogId, watch, own)}${reportOnly}`;
}

/**
 * The line a monitoring connector's Reply element shows instead of an editable timeout: the timeout lives on the
 * watchdog. `watchdogs` are the watchdogs whose connectors use the connector type, as `{ id, timeoutMs }`.
 */
export function replyTimeoutLine(watchdogs) {
  if (watchdogs.length === 1) return `Timeout: ${millis(watchdogs[0].timeoutMs)}, set by watchdog ${watchdogs[0].id}.`;
  if (!watchdogs.length) return 'Timeout: set by the watchdog that uses this connector.';
  const each = watchdogs.map(({ id, timeoutMs }) => `${id} ${millis(timeoutMs)}`).join(', ');
  return `Timeout: set by each watchdog that uses this connector: ${each}.`;
}

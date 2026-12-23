// The Availability section of the result summary: how long each component that can fail was serving and how
// long it took to repair, what each watchdog detected, and the first run drawn as bands over time with a table of
// the same intervals as its text alternative. The rows come from availability-results.mjs and the bands from
// availability-timeline.mjs; this module only renders them.
import { availabilityRows, watchRows } from './availability-results.mjs';
import { timelineBands } from './availability-timeline.mjs';
import { element, number, table } from './editor-result-format.mjs';
import { finePercent, isNumber } from './result-numbers.mjs';

const tenth = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const tableMs = value => (isNumber(value) ? tenth.format(value) : 'Unavailable');
const share = value => (isNumber(value) ? finePercent(value) : 'Unavailable');

/** The states of a band, in legend order, with the words the legend and the interval table use. */
const stateWords = { serving: 'Serving', failed: 'Failed, not yet detected', starting: 'Starting', 'host-down': 'Host down', standby: 'Standing by' };
/** The watchdog decisions a band marks; a suspicion that leads to no restart is left to the Watchdogs table. */
const markWords = { restart: 'Restart', 'unnecessary-restart': 'Unnecessary restart', takeover: 'Takeover' };

function heading(level, text, id) {
  const node = element(level, text);
  node.id = id;
  return node;
}

function componentName(row) {
  if (!(row.replicas > 1)) return row.id;
  const spares = row.spareCount ? `, ${row.spareCount === 1 ? '1 warm spare' : `${number(row.spareCount)} warm spares`}` : '';
  return `${row.id} (${row.replicas} replicas${spares})`;
}

/** One row per pool with a warm spare: its takeovers, the mean gap they left, and suspicions no spare could answer. */
function sparesTable(rows) {
  const pools = rows.filter(row => row.spares);
  if (!pools.length) return [];
  return [table('Warm spares', ['Component', 'Replicas', 'Takeovers', 'Takeover gap (ms)', 'Missed takeovers'],
    pools.map(row => [row.id, number(row.replicas), number(row.spares.takeovers), tableMs(row.spares.gap.meanMs), number(row.spares.missed)]))];
}

/** Uptime is the mean over the copies; a replica pool adds the share with at least one copy serving. */
function uptimeText(row) {
  const each = share(row.uptime);
  return isNumber(row.anyServing) ? `${each} each, ${share(row.anyServing)} with at least one copy` : each;
}

function failuresText(row) {
  return row.openOutages ? `${number(row.failures)} (${number(row.openOutages)} still down at the end)` : number(row.failures);
}

function availabilityTable(rows) {
  if (!rows.length) return element('p', 'No component can fail in this design.', 'studio-help');
  return table('Availability',
    ['Component', 'Uptime', 'Failures', 'Mean time to repair (ms)', 'To detect (ms)', 'To start (ms)', 'Waiting for host (ms)', 'Unnecessary restarts', 'Watched by'],
    rows.map(row => [componentName(row), uptimeText(row), failuresText(row), tableMs(row.repairMs), tableMs(row.detectMs),
      tableMs(row.startupMs), tableMs(row.hostWaitMs), number(row.unnecessaryRestarts), row.watchdogs.join(', ') || 'Not watched']));
}

function detectionText({ mean, min, max }) {
  if (!isNumber(mean)) return 'Unavailable';
  return min === max ? tableMs(mean) : `${tableMs(mean)} (${tableMs(min)} to ${tableMs(max)})`;
}

function rangeText({ minMs, maxMs }) {
  return isNumber(minMs) && isNumber(maxMs) ? `${tableMs(minMs)} to ${tableMs(maxMs)}` : 'Unavailable';
}

/** One row per watchdog and watched component; a watchdog that watches nothing gets a sentence instead. */
function watchdogContent(result, watches) {
  const idle = (result.simulated.watchdogs ?? []).filter(watchdog => !watchdog.watches.length)
    .map(watchdog => element('p', `${watchdog.id} watches no component.`, 'studio-help'));
  if (!watches.length) return idle;
  return [table('Watchdogs',
    ['Watchdog and component', 'Failures detected', 'Detection time (ms)', 'Computed range (ms)', 'Checks sent', 'Checks missed', 'Wrong suspicions', 'Undetected at end'],
    watches.map(watch => [`${watch.watchdog} watches ${watch.component}`, number(watch.detected), detectionText(watch.detection),
      rangeText(watch.expected), number(watch.checksSent), number(watch.checksMissed), number(watch.wrongSuspicions), number(watch.undetectedAtEnd)])),
  ...idle];
}

/** A colored, patterned sample of each state and each mark, with its word. */
function legend() {
  const list = element('ul', null, 'studio-availability-legend');
  list.setAttribute('aria-label', 'Legend');
  const entry = (swatchClass, word) => {
    const item = element('li');
    const swatch = element('span', null, swatchClass);
    swatch.setAttribute('aria-hidden', 'true');
    item.append(swatch, word);
    list.append(item);
  };
  for (const [state, word] of Object.entries(stateWords)) entry(`studio-availability-swatch is-${state}`, word);
  for (const [kind, word] of Object.entries(markWords)) entry(`studio-availability-mark-sample is-${kind}`, word);
  return list;
}

function markLabel(mark, component) {
  return `${markWords[mark.kind]} of ${component} by ${mark.watchdog} at ${tableMs(mark.timeMs)} ms`;
}

/** One band: the element's name, its intervals as patterned segments, and its marks, each with its own name. */
function bandRow(row) {
  const item = element('li', null, `studio-availability-row is-${row.role}`);
  const track = element('div', null, 'studio-availability-track');
  const segments = element('div', null, 'studio-availability-segments');
  segments.setAttribute('aria-hidden', 'true');
  for (const segment of row.segments) {
    const part = element('span', null, `is-${segment.state}`);
    part.style.setProperty('--studio-start', `${segment.start * 100}%`);
    part.style.setProperty('--studio-width', `${segment.width * 100}%`);
    segments.append(part);
  }
  track.append(segments);
  for (const mark of row.marks.filter(entry => markWords[entry.kind])) {
    const sign = element('span', null, `studio-availability-mark is-${mark.kind}`);
    sign.setAttribute('role', 'img');
    sign.setAttribute('aria-label', markLabel(mark, row.id));
    sign.style.setProperty('--studio-position', `${mark.at * 100}%`);
    track.append(sign);
  }
  item.append(element('span', row.id, 'studio-availability-name'), track);
  return item;
}

function omittedText(omitted) {
  return omitted === 1 ? '1 later interval is not shown.' : `${number(omitted)} later intervals are not shown.`;
}

/** The first run as bands along its time axis, with the same intervals as a table. */
function timelineContent(timeline) {
  if (!timeline?.rows.length) return [];
  const bands = timelineBands(timeline);
  const id = 'architecture-studio-availability-timeline';
  const list = element('ul', null, 'studio-availability-band');
  list.setAttribute('aria-labelledby', id);
  list.append(...bands.rows.map(bandRow));
  const axis = element('p', null, 'studio-availability-axis');
  axis.setAttribute('aria-hidden', 'true');
  axis.append(element('span', '0 ms'), element('span', `${tableMs(timeline.horizonMs)} ms`));
  const intervals = table('Availability intervals, first run', ['Element', 'State', 'From (ms)', 'To (ms)'],
    bands.rows.flatMap(row => row.segments.map(segment => [row.id, stateWords[segment.state], tableMs(segment.fromMs), tableMs(segment.toMs)])));
  const outages = [...(timeline.outages ?? []).map(outage =>
    element('p', `Outage of ${outage.host} from ${tableMs(outage.fromMs)} ms to ${tableMs(outage.toMs)} ms.`)),
  ...(timeline.crashes ?? []).map(crash =>
    element('p', `Crash of ${crash.component} from ${tableMs(crash.fromMs)} ms to ${tableMs(crash.toMs)} ms.`))];
  return [
    heading('h4', 'Availability over time, first run', id),
    element('p', `Each band runs from 0 to ${tableMs(timeline.horizonMs)} ms of the first run. The table after the bands lists the same intervals.`, 'studio-help'),
    ...outages, legend(), list, axis,
    ...(bands.omitted > 0 ? [element('p', omittedText(bands.omitted), 'studio-availability-omitted')] : []),
    intervals,
  ];
}

/** Mark `nodes` as the part `id` of the Availability section (embedding-mission.mjs, resultSections); returns them. */
function part(id, nodes) {
  for (const node of nodes) node.dataset.studioResultSection = id;
  return nodes;
}

/**
 * The Availability section, or nothing when no component can fail and the design has no watchdog. `context`
 * carries the `inspection` of the run.
 */
export function renderAvailabilitySection(result, context) {
  const rows = availabilityRows(result, context.inspection);
  const watches = watchRows(result, context.inspection);
  if (!rows.length && !result.simulated.watchdogs?.length) return [];
  const node = element('section', null, 'studio-result-section studio-availability');
  const id = 'architecture-studio-availability';
  node.setAttribute('aria-labelledby', id);
  node.append(heading('h3', 'Availability', id),
    element('p', 'Uptime is the share of the run in which a component was serving. Time to repair runs from going down to serving again: the time until a watchdog decided to restart it, its startup time, and any time waiting for its host. Replicas are added onto the component they copy.', 'studio-help'),
    ...part('availability-table', [availabilityTable(rows)]), ...part('warm-spares', sparesTable(rows)),
    ...part('watchdogs', watchdogContent(result, watches)), ...part('availability-timeline', timelineContent(result.availabilityTimeline)));
  return [node];
}

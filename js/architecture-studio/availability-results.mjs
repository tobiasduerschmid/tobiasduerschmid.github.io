// Read a run's availability measurements as evidence: one row per authored component that can fail, one row
// per watchdog and the component it watches, and findings about crashes, repair time, unnecessary restarts and
// the load that monitoring adds. Pure: a result and its inspection in, plain data out. Replicas made by a
// tactic are added onto the component they copy, as the time table adds them. An unmeasured value is null.
import { authoredReference, componentGroups, linkTarget, memberTarget as architectureTarget } from './result-origins.mjs';
import { count, estimate, grouped, isNumber, ms, percent, weightedMean } from './result-numbers.mjs';
import { availabilityViewOf } from './monitoring-filter.mjs';

/** A member's place in the Availability view, which shows the watchdogs and the life-cycle tags (spec section 6). */
function memberTarget(reference) {
  const target = architectureTarget(reference);
  return { ...target, view: availabilityViewOf(target.view) };
}

/** From this share of a component's time or of a link, monitoring load is a tradeoff point. */
const MONITORING_SHARE = 0.1;
/** Detection times and the computed range are sums of whole nanoseconds read back as milliseconds. */
const TOLERANCE_MS = 1e-6;

const sum = (items, read) => items.reduce((total, item) => total + (read(item) ?? 0), 0);
const unique = items => [...new Set(items)];

function meanOf(values) {
  const measured = values.filter(isNumber);
  return measured.length ? measured.reduce((total, value) => total + value, 0) / measured.length : null;
}

function extreme(values, pick) {
  const measured = values.filter(isNumber);
  return measured.length ? pick(...measured) : null;
}

/** Watch rows: each watchdog and component pair, replicas of the component added together. */
export function watchRows(result, inspection) {
  const pairs = new Map();
  for (const watchdog of result.simulated.watchdogs ?? []) {
    const watchdogReference = authoredReference(inspection, watchdog.id);
    for (const watch of watchdog.watches) {
      const component = authoredReference(inspection, watch.component);
      const key = JSON.stringify([watchdogReference, component]);
      if (!pairs.has(key)) pairs.set(key, { watchdog: watchdogReference, component, method: watch.method, watches: [] });
      pairs.get(key).watches.push(watch);
    }
  }
  return [...pairs.values()].map(({ watchdog, component, method, watches }) => ({
    watchdog, component, method,
    detected: sum(watches, watch => watch.detected),
    detection: {
      mean: weightedMean(watches.map(watch => watch.detection)),
      min: extreme(watches.map(watch => (watch.detection.n ? watch.detection.minMs : null)), Math.min),
      max: extreme(watches.map(watch => (watch.detection.n ? watch.detection.maxMs : null)), Math.max),
    },
    expected: {
      minMs: extreme(watches.map(watch => watch.expected?.minMs), Math.min),
      maxMs: extreme(watches.map(watch => watch.expected?.maxMs), Math.max),
    },
    checksSent: sum(watches, watch => watch.checksSent),
    checksMissed: sum(watches, watch => watch.checksMissed),
    wrongSuspicions: sum(watches, watch => watch.wrongSuspicions),
    undetectedAtEnd: sum(watches, watch => watch.undetectedAtEnd),
    unnecessaryRestarts: sum(watches, watch => watch.unnecessaryRestarts),
  }));
}

/** The share of the window with at least one copy serving, from the pool whose copies make up `reference`. */
function poolOf(result, inspection, reference) {
  return (result.simulated.pools ?? []).find(entry =>
    entry.members.length && entry.members.every(member => authoredReference(inspection, member) === reference));
}

function anyServing(result, inspection, reference) {
  const pool = poolOf(result, inspection, reference);
  return pool ? estimate(pool.anyServing) : null;
}

/** A pool with a warm spare: how many of its copies stand by, and its takeovers. Nothing for any other component. */
function spareFacts(result, inspection, reference, members) {
  const spares = poolOf(result, inspection, reference)?.spares;
  if (!spares) return {};
  const standby = new Set((inspection.model?.instances ?? []).flatMap(instance => instance.standby ? [instance.id] : []));
  return { spareCount: members.filter(member => standby.has(member.id)).length, spares };
}

/**
 * Availability rows: one per authored component that can fail (it or its host). `uptime` is the mean over the
 * copies, `anyServing` the share with at least one copy serving (null without a replica pool), and the
 * durations are means per closed outage, null when no outage closed.
 */
export function availabilityRows(result, inspection) {
  const watchers = watchRows(result, inspection);
  return componentGroups(result, inspection).flatMap(({ reference, members }) => {
    const failing = members.filter(member => member.availability);
    if (!failing.length) return [];
    const parts = read => weightedMean(failing.map(member => read(member.availability)));
    return [{
      id: reference, replicas: members.length,
      uptime: meanOf(failing.map(member => estimate(member.availability.uptime))),
      anyServing: anyServing(result, inspection, reference),
      failures: sum(failing, member => member.availability.failures),
      repairMs: parts(measured => measured.repair),
      detectMs: parts(measured => measured.detect),
      startupMs: parts(measured => measured.startup),
      hostWaitMs: parts(measured => measured.hostWait),
      openOutages: sum(failing, member => member.availability.openOutages),
      unnecessaryRestarts: sum(failing, member => member.availability.unnecessaryRestarts),
      rejectedDown: sum(members, member => member.rejectedBy?.componentDown),
      watchdogs: unique(watchers.filter(watch => watch.component === reference).map(watch => watch.watchdog)),
      ...spareFacts(result, inspection, reference, members),
    }];
  });
}

/** The Watch element of a watchdog, read from the type of its executable instance. */
function watchOf(inspection, watchdog) {
  const model = inspection.model ?? {};
  const type = (model.instances ?? []).find(instance => instance.id === watchdog)?.type;
  return (model.types ?? []).find(entry => entry.id === type)?.watch ?? null;
}

const restarts = (facts, watchdog) => watchOf(facts.inspection, watchdog)?.onFailure !== 'report';

/** A component crashes on its own when its occurrence (and so each replica) has a mean time to failure. */
function canCrash(facts, members) {
  const instances = new Map((facts.inspection.model?.instances ?? []).map(instance => [instance.id, instance]));
  return members.some(member => {
    const mttfMs = instances.get(member.id)?.mttfMs;
    return isNumber(mttfMs) && mttfMs > 0;
  });
}

const intervalRemedy = watchdog => ({ label: `Set the interval of ${watchdog}`, kind: 'property', target: memberTarget(watchdog), field: 'intervalMs' });
const listed = names => names.join(', ').replace(/, ([^,]*)$/, ' and $1');

/**
 * Runs in which the component stayed down at the end. Without a restart a copy stays down for the rest of its
 * run, so its open outages count its runs; the busiest copy gives the fewest runs that certainly had one.
 */
function runsDown(facts, members) {
  const open = Math.max(0, ...members.map(member => member.availability?.openOutages ?? 0));
  return Math.min(open, facts.runs);
}

function crashFindings(row, members, facts) {
  if (!row.openOutages || !canCrash(facts, members)) return [];
  const target = memberTarget(row.id);
  if (!row.watchdogs.length) {
    const runs = runsDown(facts, members);
    const scope = facts.runs > 1 ? ` in ${grouped.format(runs)} of ${count(facts.runs, 'run')}` : '';
    return [{
      id: `unwatched-crash:component:${row.id}`, kind: 'risk', target,
      text: `${row.id} crashed and stayed down${scope}, because no watchdog watches it.`,
      why: 'Nothing restarts a crashed component that no watchdog watches, so it stays down until its host is repaired or the run ends.',
      remedy: { label: 'Watch with a watchdog…', kind: 'watch', target },
    }];
  }
  if (row.watchdogs.some(watchdog => restarts(facts, watchdog))) return [];
  const [first] = row.watchdogs;
  const reports = row.watchdogs.length > 1 ? 'report failures and do not restart' : 'reports failures and does not restart';
  return [{
    id: `unrepaired:component:${row.id}`, kind: 'risk', target,
    text: `${row.id} crashed and stayed down: ${listed(row.watchdogs)} ${reports}.`,
    why: 'A watchdog that only reports detects the crash, but nothing restarts the component.',
    remedy: { label: `Set On failure of ${first}`, kind: 'property', target: memberTarget(first), field: 'onFailure', value: 'restart' },
  }];
}

/** The watchdog whose watching shaped a component's repair the most: the restarting one that detected most. */
function repairingWatch(facts, component) {
  return facts.watches.filter(watch => watch.component === component && restarts(facts, watch.watchdog))
    .reduce((best, watch) => (!best || watch.detected > best.detected ? watch : best), null);
}

function repairTimeFinding(row, facts) {
  const watch = repairingWatch(facts, row.id);
  if (!watch || !isNumber(row.repairMs) || !(row.detectMs > 0)) return [];
  const waiting = row.hostWaitMs > 0 ? `, ${ms(row.hostWaitMs)} waiting for its host` : '';
  return [{
    id: `repair-time:component:${row.id}`, kind: 'sensitivity', target: memberTarget(row.id),
    text: `${row.id} takes ${ms(row.repairMs)} to repair: ${ms(row.detectMs)} to detect${waiting} and ${ms(row.startupMs ?? 0)} to start. Detection depends on ${watch.watchdog}'s interval and timeout.`,
    why: 'Time to repair is the time until a watchdog decides to restart plus the startup time, and the watchdog decides within its interval and timeout.',
    remedy: intervalRemedy(watch.watchdog),
  }];
}

function unnecessaryRestartFinding(watch, facts) {
  if (!(watch.unnecessaryRestarts > 0)) return [];
  const timeoutMs = watchOf(facts.inspection, watch.watchdog)?.timeoutMs;
  return [{
    id: `unnecessary-restarts:watch:${watch.watchdog}:${watch.component}`, kind: 'risk', target: memberTarget(watch.component),
    text: `${watch.watchdog} restarted ${watch.component} ${count(watch.unnecessaryRestarts, 'time')} while it was serving.${isNumber(timeoutMs) ? ` Its timeout is ${ms(timeoutMs)}.` : ''}`,
    why: 'A watchdog cannot tell a slow answer from a crash: when an echo or a heartbeat arrives later than the timeout, it suspects a serving component and restarts it.',
    remedy: { label: `Set the timeout of ${watch.watchdog}`, kind: 'property', target: memberTarget(watch.watchdog), field: 'timeoutMs' },
  }];
}

const monitoringTradeoff = 'Each check costs the same work and messages, so checking more often costs more and detects sooner.';

function componentLoadFinding({ reference, members }, facts) {
  const share = extreme(members.map(member => estimate(member.monitoring?.share)), Math.max);
  if (!isNumber(share) || share < MONITORING_SHARE) return [];
  const pinging = facts.watches.filter(watch => watch.component === reference && watch.method === 'ping-echo')
    .reduce((best, watch) => (!best || watch.checksSent > best.checksSent ? watch : best), null);
  return [{
    id: `monitoring-load:component:${reference}`, kind: 'tradeoff', target: memberTarget(reference),
    text: `Answering pings takes ${percent(share)} of ${reference}'s time. A longer interval lowers this and lengthens the time to repair.`,
    why: monitoringTradeoff,
    ...(pinging && { remedy: intervalRemedy(pinging.watchdog) }),
  }];
}

/** The busiest link of each watchdog at 10% or more; a link that several watchdogs load names the heaviest. */
function linkLoadFindings(facts) {
  const heaviest = new Map();
  for (const watchdog of facts.watchdogs) {
    const link = watchdog.busiestLink;
    if (!link || !isNumber(link.share) || link.share < MONITORING_SHARE) continue;
    if (!heaviest.has(link.id) || link.share > heaviest.get(link.id).share) {
      heaviest.set(link.id, { ...link, watchdog: authoredReference(facts.inspection, watchdog.id) });
    }
  }
  return [...heaviest.values()].map(link => ({
    id: `monitoring-load:link:${link.id}`, kind: 'tradeoff', target: linkTarget(link.id),
    text: `${link.watchdog}'s monitoring messages use ${percent(link.share)} of ${link.id}. A longer interval lowers this and lengthens the time to repair.`,
    why: monitoringTradeoff,
    remedy: intervalRemedy(link.watchdog),
  }));
}

/** Every failure detected inside the range computed from the design and repaired, without a restart of a serving component. */
function detectedFinding(watch, row, facts) {
  const { detection, expected } = watch;
  const inRange = isNumber(detection.min) && isNumber(detection.max) && isNumber(expected.minMs) && isNumber(expected.maxMs)
    && detection.min >= expected.minMs - TOLERANCE_MS && detection.max <= expected.maxMs + TOLERANCE_MS;
  const repairedAll = row && row.failures === watch.detected && !row.openOutages && !watch.undetectedAtEnd;
  if (!(watch.detected > 0) || watch.unnecessaryRestarts || !inRange || !repairedAll || !restarts(facts, watch.watchdog)) return [];
  const failures = watch.detected === 1 ? 'the one failure' : `all ${grouped.format(watch.detected)} failures`;
  return [{
    id: `detected:watch:${watch.watchdog}:${watch.component}`, kind: 'nonrisk', target: memberTarget(watch.component),
    text: `${watch.watchdog} detected ${failures} of ${watch.component} within ${ms(detection.max)}.`,
    why: 'Each detection time lies inside the range computed from the interval, the timeout and the travel time, so the watchdog worked as designed for the failures this run produced.',
  }];
}

/**
 * Availability findings in the shape `resultFindings` returns. `facts` carries `availability` (availabilityRows),
 * `watches` (watchRows), `watchdogs` (the simulated watchdogs), `groups` (instances by authored reference),
 * `inspection` and `runs`.
 */
export function availabilityFindings(facts) {
  const rows = new Map(facts.availability.map(row => [row.id, row]));
  const members = new Map(facts.groups.map(group => [group.reference, group.members]));
  return [
    ...facts.availability.flatMap(row => crashFindings(row, members.get(row.id) ?? [], facts)),
    ...facts.watches.flatMap(watch => unnecessaryRestartFinding(watch, facts)),
    ...facts.groups.flatMap(group => componentLoadFinding(group, facts)),
    ...linkLoadFindings(facts),
    ...facts.availability.flatMap(row => repairTimeFinding(row, facts)),
    ...facts.watches.flatMap(watch => detectedFinding(watch, rows.get(watch.component), facts)),
  ];
}

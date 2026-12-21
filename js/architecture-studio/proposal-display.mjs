import { scenarioMetrics } from './scenario-checks.mjs';

const names = new Map(Object.entries({
  queue: 'Queue capacity', capacity: 'Buffer capacity', slots: 'Processing lanes', durationMs: 'Service time', delayMs: 'Delay',
  latencyMs: 'Latency', bandwidthMbps: 'Bandwidth', horizonMs: 'Simulation duration',
  mttfMs: 'Mean time to failure', mttrMs: 'Mean time to repair', startupMs: 'Startup time',
  activeW: 'Extra power per occupied lane', downW: 'Power while down', idleW: 'Idle power', seed: 'Random seed',
  onTimeTarget: 'On-time target', replications: 'Simulation runs', id: 'ID',
  intervalMs: 'Interval', untilMs: 'End time', startMs: 'Start time', count: 'Required count',
  observationStartMs: 'Observation start', observationEndMs: 'Observation end',
  probability: 'Outcome probability', threshold: 'Threshold', host: 'Deployment host',
  scheduling: 'Scheduling', priority: 'Priority', outages: 'Outages at a set time', atMs: 'Starts at', forMs: 'Lasts', standby: 'Warm spare',
}));

// A dictionary key can be any user-supplied ID, even a field name such as "queue".
function isDictionary(field) {
  return ['weights', 'hosts', 'eventSizes'].includes(field);
}

export function propertyName(key, parentKey) {
  if (isDictionary(parentKey)) return key;
  const words = String(key).replace(/Ms$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return names.get(key) ?? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumSignificantDigits: 17 });

export function propertyValue(value, key, owner, parentKey) {
  if (isDictionary(parentKey)) key = parentKey === 'eventSizes' ? 'bytes' : null;
  if (value === undefined) return 'Absent';
  if (value === null) return ['mttfMs', 'mttrMs'].includes(key) ? 'Never' : 'Unset';
  if (key === 'metric' && scenarioMetrics[value]?.label) return scenarioMetrics[value].label;
  if (typeof value !== 'number') return String(value);
  if (key === 'queue') return value + (value === 1 ? ' waiting request' : ' waiting requests');
  if (key === 'capacity') return value + (value === 1 ? ' item' : ' items');
  if (key === 'slots') return value + (value === 1 ? ' lane' : ' lanes');
  if (key === 'replications') return value + (value === 1 ? ' run' : ' runs');
  if (key === 'probability' || key === 'onTimeTarget') return percent.format(value);
  if (key === 'threshold') {
    const metric = scenarioMetrics[owner?.metric];
    if (metric?.unit) return metric.label + ' ' + (metric.minimum ? '≥ ' : '≤ ') + value + (metric.unit === '%' ? '%' : ' ' + metric.unit);
  }
  if (key === 'bandwidthMbps') return value + ' Mbps';
  if (key === 'bytes') return value + (value === 1 ? ' byte' : ' bytes');
  if (['activeW', 'idleW', 'downW'].includes(key)) return value + ' W';
  return /Ms$/.test(key) ? value + ' ms' : String(value);
}

function valueText(value, key, owner, parentKey, indent = '') {
  if (value === null || typeof value !== 'object') return propertyValue(value, key, owner, parentKey);
  const entries = Object.entries(value);
  if (!entries.length) return Array.isArray(value) ? 'Empty list' : 'Empty record';
  return entries.map(([field, item]) => {
    const label = Array.isArray(value) ? '•' : propertyName(field, key);
    const nested = item !== null && typeof item === 'object';
    return indent + label + (nested ? '\n' : '  ') + valueText(item, field, value, key, indent + '  ');
  }).join('\n');
}

function recordSummary(value) {
  if (Array.isArray(value)) return value.length + (value.length === 1 ? ' item' : ' items');
  if (value?.from && value.to) return value.from + ' → ' + value.to;
  return value?.title || [value?.type, value?.host].filter(Boolean).join(' on ') || value?.id;
}

// Use stable IDs for named records, and one-based positions for anonymous lists.
// A handler's input makes a path like handlers.0.outcomes.0 meaningful to a reader.
function propertyPath(parts, record) {
  const path = [];
  for (const [i, part] of parts.entries()) {
    if (typeof part === 'object') {
      path.push(part.id);
      record = record?.find?.(item => item.id === part.id);
    } else if (typeof part === 'number') {
      const input = parts[i - 1] === 'handlers' && record?.[part]?.input;
      const group = path.pop() ?? 'Item';
      path.push(group.replace(/s$/, '') + ' ' + (part + 1) + (input ? ' (' + input + ')' : ''));
      record = record?.[part];
    } else {
      path.push(propertyName(part, parts[i - 1]));
      record = record?.[part];
    }
  }
  return path.join(' › ');
}

/** Describe the original proposal independently from the current accept/reject selection. */
export function describeChange(change, baseline, candidate) {
  const { segments, kind, label, before, after } = change;
  const field = segments.at(-1);
  const isSize = kind === 'eventSizes';
  const name = isSize ? 'Event size · ' + field : kind === 'diagramLayout' ? 'Diagram layout' : label.split(' · ')[0];
  const requirement = kind === 'review' && ['requirements', 'scenarios'].includes(segments[1]) && segments[2]?.id;
  const parts = segments.slice(requirement ? 3 : change.id ? 2 : 1);
  const subject = change.id ? baseline[kind]?.find?.(item => item.id === change.id) : baseline[kind];
  const path = kind === 'diagramLayout' ? parts.join(' › ') : propertyPath(parts, subject);
  const property = isSize ? '' : label.endsWith(' · order') ? [path, 'Order'].filter(Boolean).join(' › ') : path;
  const owner = model => field === 'threshold' ? model.review?.scenarios?.find(row => row.id === segments[2]?.id) : null;
  const current = valueText(before, field, owner(baseline), segments.at(-2));
  const proposed = valueText(after, field, owner(candidate), segments.at(-2));
  const sameUnit = typeof before === 'number' && typeof after === 'number' &&
    current.startsWith(before + ' ') && proposed.startsWith(after + ' ') &&
    current.slice(String(before).length) === proposed.slice(String(after).length);
  const combined = [sameUnit ? String(before) : current, proposed].filter((_, i) => (i ? after : before) !== undefined).join(' → ');
  const preview = recordSummary(after ?? before) || (combined.length <= 80 ? combined : '');
  return { name, property, current, proposed, preview };
}

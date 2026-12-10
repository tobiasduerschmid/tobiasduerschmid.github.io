// A workload's arrival mix as the Workloads form edits it: the event types arriving requests can have, and their shares,
// which always add to 1. A changed, added or removed share is spread over the other types in proportion, as the shares
// of a rule's outcomes are. Pure: a mix in, a new mix out.
import { normalizeOutcomeMass } from './diagram-edit-utils.mjs';

/** Twelve significant digits keep a spread share readable in the document and its sum within the validation's 1e-9. */
const tidy = share => Number(share.toFixed(12));
/** A value to two decimals, as the form shows it. */
const shown = value => Math.round(value * 100) / 100;

/** The types an arrival at an input carrying `target` can have: that type and its subtypes, in the order's order. */
export function arrivalTypes(order, target) {
  return [target, ...order.subtypes(target)];
}

/**
 * The types an output filter (a completion type, a milestone type) can name for an output carrying `carried`: those a
 * message on it can be, except the output's own type and its generalizations, which every message on it already is.
 */
export function filterTypes(order, carried) {
  return order.types.filter(type => !order.isA(carried, type) && order.canOccurTogether(type, carried));
}

/** The mix with the share of entry `selected` (or none) set to `share`, the others scaled in proportion to fill 1. */
function spread(mix, selected, share) {
  const entries = mix.map(entry => ({ ...entry, probability: entry.share }));
  normalizeOutcomeMass(entries, selected === null ? null : entries[selected], share);
  return entries.map(({ probability, ...entry }) => ({ ...entry, share: tidy(probability) }));
}

/** Entry `index` takes `share` (0..1); the other entries keep their proportions among themselves. */
export function withShare(mix, index, share) {
  return spread(mix, index, share);
}

/** A new entry for `event` with an equal share, 1/n; the others give it up in proportion. */
export function withType(mix, event) {
  return spread([...mix, { event, share: 0 }], mix.length, 1 / (mix.length + 1));
}

/** Entry `index` leaves the mix; its share goes to the others in proportion. */
export function withoutType(mix, index) {
  return spread(mix.filter((_, position) => position !== index), null);
}

/**
 * The shares as percentages to two decimals that add to 100: the last shows what the others leave, so the form never
 * shows 100.01 for shares that add to one.
 */
export function mixPercents(mix) {
  const percents = mix.map(entry => shown(entry.share * 100));
  const others = percents.slice(0, -1).reduce((sum, value) => sum + value, 0);
  percents[percents.length - 1] = Math.max(0, shown(100 - others));
  return percents;
}

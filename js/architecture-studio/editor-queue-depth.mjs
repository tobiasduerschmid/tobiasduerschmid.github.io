// Results' "Queue depth over time": each waiting place of the first run (a component's queue, a connector's buffer),
// how deep it got and when, when it first lost an item for want of room, and a strip of its depth over the observation
// window. Every number the strip shows is also text: the table's cells, and the steps listed under the strip.
import { element, msText as ms, number, table } from './editor-result-format.mjs';

/** A strip of bars, one per step, each as tall as the depth against the capacity; a picture of the numbers beside it. */
function strip(place, depth) {
  const scale = Math.max(place.capacity, place.maxDepth, 1);
  const bars = element('div', null, 'studio-depth-strip');
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', `${place.id}: deepest ${number(place.maxDepth)} of ${number(place.capacity)}, in ${ms(depth.bucketMs)} steps from ${ms(depth.fromMs)}.`);
  for (const value of place.series) {
    const bar = element('span');
    bar.style.setProperty('--studio-depth', `${(100 * value) / scale}%`);
    bars.append(bar);
  }
  const steps = element('details', null, 'studio-depth-steps');
  steps.append(element('summary', `Depth in each ${ms(depth.bucketMs)} step`),
    element('p', place.series.map((value, index) => `${ms(depth.fromMs + index * depth.bucketMs)}: ${value}`).join(' · ')));
  const cell = element('div');
  cell.append(bars, steps);
  return cell;
}

/** The section, or nothing when the run has no waiting place. */
export function queueDepthSection(result) {
  const depth = result.queueDepth;
  const places = (depth?.places ?? []).filter(place => place.capacity > 0)
    .sort((first, second) => second.maxDepth / second.capacity - first.maxDepth / first.capacity || first.id.localeCompare(second.id));
  if (!places.length) return [];
  const node = element('section', null, 'studio-result-section');
  const heading = element('h3', 'Queue depth over time');
  heading.id = 'architecture-studio-queue-depth';
  node.setAttribute('aria-labelledby', heading.id);
  node.append(heading, element('p', 'How many items waited in each queue and connector buffer during the first run, the deepest it got, and when it first lost an item because every waiting place was taken. Fullest places come first.', 'studio-help'));
  node.append(table('Waiting places', ['Waiting place', 'Places', 'Deepest', 'First reached', 'First loss', 'Depth over time'],
    places.map(place => [
      place.id, number(place.capacity), number(place.maxDepth),
      place.maxDepth ? ms(place.maxAtMs) : 'Never waited',
      place.firstLossMs === null ? 'No loss' : ms(place.firstLossMs),
      strip(place, depth),
    ])));
  return [node];
}

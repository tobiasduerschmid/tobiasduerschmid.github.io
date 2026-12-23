/**
 * The one wrapper over Architecture Studio's mission mode (design section 22; docs/architecture-studio.md, "Embed the
 * Studio in a page"): which parts of the Studio are shown, revealing more while it is open, pointing at a part, and
 * the Studio's events. It is the only module that knows mission mode's shape:
 *
 *   frame.studioExercise.mission = { show, steps, revealed }           // what is shown, and a step per console part
 *   handle = { reveal(step), highlight(target, text?), clearHighlight(), shown() → visible set | null, … }
 *   frame.studioExercise.event(event)                                  // { kind: 'view' | 'select' | 'tactic' | 'style-claim', … }
 *
 * Each console part (console-parts.mjs) is one mission step, named by the part's id. A handle whose `shown()` is null
 * belongs to a Studio opened without a mission (the whole Studio): the console is then unavailable and harmless, and a
 * highlight settles 'unavailable' at once. Pointing rings the part without the Studio's note, so focus never moves into
 * the frame; the words stay in the game's own panels (kite-reveal.mjs, guide-view.mjs).
 *
 * studioMission(visible, { upcoming }, parts) → mission | undefined
 * createStudioConsole(handle, parts) → { available, reveal(partIds), highlight(partId, text), point(target), clear(),
 *   on(kind, handler) → off, emit(event) }
 */
import { consoleParts } from './console-parts.mjs';

const nothing = () => {};

// What the Studio shows before any step: no view, and none of the parts shown as a whole.
const HIDDEN = Object.freeze({
  views: [], results: [], menu: false, run: false, palette: false, properties: false, notation: false, canvas: false,
  guide: false, assistant: false,
});

/**
 * The mission the frame opens with for `visible` (part ids, or 'all' for the whole Studio), or undefined when the
 * Studio is to show everything: the whole Studio, or an exercise that shows or will reveal (`upcoming`) a part the
 * Studio cannot show on its own yet, which is the safe side of rule 1.
 */
export function studioMission(visible, { upcoming = [] } = {}, parts = consoleParts) {
  if (visible === 'all') return undefined;
  const byId = new Map(parts.map(part => [part.id, part]));
  if ([...visible, ...upcoming].some(id => !byId.get(id)?.studio)) return undefined;
  const steps = Object.fromEntries(parts.filter(part => part.studio).map(part => [part.id, { show: structuredClone(part.studio.show) }]));
  return { show: structuredClone(HIDDEN), steps, revealed: [...visible] };
}

export function createStudioConsole(handle, parts = consoleParts) {
  const available = Boolean(handle?.reveal && handle?.highlight && handle?.shown?.());
  const listeners = new Set();
  if (!available) {
    return {
      available: false, reveal: nothing, highlight: async () => 'unavailable', point: async () => 'unavailable', clear: nothing,
      on: () => nothing, emit: nothing,
    };
  }
  const studioOf = partId => parts.find(part => part.id === partId)?.studio ?? null;
  return {
    available: true,
    /** Adds `partIds` to what the open Studio shows; a part it cannot show is left for the whole-Studio fallback. */
    reveal(partIds) {
      for (const id of partIds) if (studioOf(id)) handle.reveal(id);
    },
    /** Rings the part `partId`; `text` is the game's to show, beside its own panel. */
    async highlight(partId) {
      const target = studioOf(partId)?.highlight;
      if (!target) return 'unavailable';
      handle.highlight(target);
      return 'shown';
    },
    /** Rings any part of the Studio by a tour target, a diagram element included (`{ component: 'primary' }`). */
    async point(target) {
      handle.highlight(target);
      return 'shown';
    },
    clear: () => handle.clearHighlight(),
    /** `handler(event)` for each Studio event of `kind`; returns the function that stops it. */
    on(kind, handler) {
      const listener = { kind, handler };
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Passes on an event the Studio reported through its host object. */
    emit(event) {
      for (const listener of [...listeners]) if (listener.kind === event.kind) listener.handler(event);
    },
  };
}

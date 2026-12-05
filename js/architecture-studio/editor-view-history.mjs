/**
 * The Studio's view history: the places a student has looked at, for Back. A place is `{ view, scope, label }`: the
 * view's key (a view button's `data-studio-view`), the nested scope inside it (an opaque string, or null at the top
 * level), and the name Back gives it. Two places are the same place when their view and scope match; the label only
 * names it. This is navigation history only: it never holds or changes the design (Undo and Redo do that).
 */
export const samePlace = (left, right) => Boolean(left && right) && left.view === right.view && left.scope === right.scope;

export function createViewHistory({ limit = 50 } = {}) {
  // Oldest first; the last entry is the current place.
  const places = [];

  return {
    /** Record `place` as the current place, unless it already is. */
    visit(place) {
      if (samePlace(places.at(-1), place)) return;
      places.push(place);
      if (places.length > limit) places.shift();
    },
    /** Leave the current place: the previous place becomes current and is returned, or null when there is none. */
    back() {
      if (places.length < 2) return null;
      places.pop();
      return places.at(-1);
    },
    /** The place Back would return to, or null. */
    peek() {
      return places.length < 2 ? null : places.at(-2);
    },
    /**
     * Forget the places `exists` rejects (a scope an Undo or a version switch removed), and merge neighbors that are
     * then the same place, so Back never leads to a place that cannot open or to the place already shown.
     */
    prune(exists) {
      const kept = places.filter(exists)
        .filter((entry, index, remaining) => !samePlace(entry, remaining[index - 1]));
      places.splice(0, places.length, ...kept);
    },
    clear() {
      places.length = 0;
    },
  };
}

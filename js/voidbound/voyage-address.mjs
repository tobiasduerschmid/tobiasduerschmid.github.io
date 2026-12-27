/**
 * The address of the place on screen (design section 38), so that a reload or a pasted link lands there again, without
 * the film and the bridge before it:
 *   ?screen=bridge                                    the bridge
 *   ?mission=dead-air&phase=design&view=deployment    an exercise; phase and diagram view for one played on a board
 *   ?clip=dead-air                                    the scene that follows an exercise
 *   ?clip=all                                         the opening and every story clip, one after the other
 * The ids are the exercise's own (exercise-registry.mjs, a board's phases), so a new label changes no address.
 *
 * A place is `{ screen: 'bridge' }`, `{ clip }` or `{ mission, phase, view }`, with the Studio's id of the view; a phase or a view
 * the address does not give is null. Whether a mission, a phase or a view can be opened now is for the game to say.
 */

/** The diagram views by the names on their keys, with the Studio's ids. */
const VIEWS = new Map([['architecture', 'topology'], ['availability', 'availability'], ['deployment', 'deployment-diagram'], ['pipeline', 'pipeline'], ['runs-on', 'runs-on']]);
const NAMES = new Map([...VIEWS].map(([name, id]) => [id, name]));
const OWN = ['screen', 'clip', 'mission', 'phase', 'view'];

/** The place an address asks for, or null. Pure. */
export function placeOf(search) {
  const asked = new URLSearchParams(search);
  const mission = asked.get('mission');
  if (mission) return { mission, phase: asked.get('phase') || null, view: VIEWS.get(asked.get('view')) ?? null };
  const clip = asked.get('clip');
  if (clip) return { clip };
  return asked.get('screen') === 'bridge' ? { screen: 'bridge' } : null;
}

/** The query of `search` with `place` in it instead of the place it held; everything else in it stays. Pure. */
export function addressOf(search, place) {
  const query = new URLSearchParams(search);
  for (const name of OWN) query.delete(name);
  const said = { ...place, view: NAMES.get(place.view) };
  for (const name of OWN) if (said[name]) query.set(name, said[name]);
  return '?' + query;
}

/**
 * Puts the place in the address bar. It replaces the entry, so Back leaves the game as it did. With `step` it adds one,
 * and Back returns to the place before.
 */
export function showPlace(place, { step = false } = {}) {
  const search = addressOf(location.search, place);
  if (search === location.search) return;
  const address = location.pathname + search + location.hash;
  if (step) history.pushState(null, '', address);
  else history.replaceState(history.state, '', address);
}

/**
 * Whose picture stands in the comms panel: only a person the student made in the SE Gym. The Bruin, the Prof, the
 * Gym's default person and no saved hero leave the panel as it is. The saved hero is only read here.
 *
 * - `mayBeOwnPerson()`: judged without the Gym's renderer, so that nobody else downloads it.
 * - `ownPerson(gym)`: the saved hero, from the Gym's own code (HeroAvatar), if it is such a person, or null.
 */
const SAVED_HERO = 'se-gym-hero-avatar';
const LOOK = ['appearance', 'body', 'outfit', 'fineTune'];

export function mayBeOwnPerson(storage) {
  try {
    // A hero saved before there were kinds is a person.
    const saved = JSON.parse((storage ?? localStorage).getItem(SAVED_HERO));
    return saved !== null && (saved.kind ?? 'human') === 'human';
  } catch {
    return false;
  }
}

/** Whether a choice, or any choice in a group of them, is not the default's. Forms save colours in small letters. */
function differs(chosen, standard) {
  if (Array.isArray(standard)) return String(chosen) !== String(standard);
  if (standard && typeof standard === 'object') return Object.keys(standard).some(key => differs(chosen[key], standard[key]));
  return String(chosen).toLowerCase() !== String(standard).toLowerCase();
}

export function ownPerson(gym) {
  const hero = gym.loadAvatar();
  return hero?.kind === 'human' && LOOK.some(part => differs(hero[part], gym.DEFAULTS[part])) ? hero : null;
}

/**
 * A persona is how one person carries a feeling: the same direction ("amused", "hurt") looks
 * different on a quick, open talker than on someone measured. A character sheet names a `style`
 * and may adjust single traits. The portrait reads only the resolved traits below, so a new
 * temperament needs no change to it.
 *
 * Each trait is a multiplier around 1 unless noted.
 *   pace            how fast a feeling arrives and passes
 *   expressiveness  how far the face travels for a feeling
 *   brow, cheek     how much of that travel the brows and the cheeks take
 *   bias            how lopsided a smile or a raised brow is; its sign picks the leading side
 *   tilt            how much the head and shoulders join in
 *   energy          how much the body moves while idle and between words
 *   gestures        how readily the hands join the talk (0 keeps them down)
 *   reach           how large those gestures are
 *   gaze            how readily the eyes wander and leave the listener to think (0 steady, 1 often)
 *   blink           how often the eyes blink
 *   hand            the hand that leads, `left` or `right` in the picture
 */
const styles = Object.freeze({
  natural:  { pace: 1,    expressiveness: 1,    brow: 1,    cheek: 1,    bias: 1,   tilt: 1,    energy: 1,    gestures: 1,   reach: 1,   gaze: .5,  blink: 1 },
  animated: { pace: 1.13, expressiveness: 1.12, brow: 1.12, cheek: 1,    bias: 1.1, tilt: 1.06, energy: 1.15, gestures: 1.3, reach: 1.1, gaze: .7,  blink: 1.12 },
  gentle:   { pace: .95,  expressiveness: 1,    brow: .94,  cheek: 1.12, bias: -.9, tilt: 1.12, energy: .9,   gestures: .85, reach: .9,  gaze: .55, blink: .95 },
  composed: { pace: .96,  expressiveness: 1,    brow: .86,  cheek: .94,  bias: .76, tilt: .82,  energy: .78,  gestures: .65, reach: .82, gaze: .3,  blink: .85 },
});
const limits = {
  pace: [.6, 1.6], expressiveness: [.5, 1.6], brow: [.4, 1.6], cheek: [.4, 1.6], bias: [-1.6, 1.6], tilt: [.3, 1.6],
  energy: [.3, 1.6], gestures: [0, 1.8], reach: [.5, 1.4], gaze: [0, 1], blink: [.4, 1.8],
};

export const personaStyles = Object.freeze(Object.keys(styles));

function persona(style, overrides) {
  return Object.freeze({ style, hand: null, ...styles[style], ...overrides });
}
const named = Object.freeze(Object.fromEntries(personaStyles.map(name => [name, persona(name, {})])));

/** The traits of a named style, for callers that have no character sheet. */
export function styleTraits(name) {
  return named[Object.hasOwn(named, name) ? name : 'natural'];
}

/** A persona as the portrait takes it: resolved traits, or the name of a style. */
export function traitsOf(persona) {
  return persona && typeof persona === 'object' ? persona : styleTraits(persona);
}

/** Resolve a sheet's `persona` (a style name, or a map with `style` and trait overrides). */
export function personaOf(owner, sheet) {
  const given = typeof sheet === 'string' ? { style: sheet } : sheet ?? {};
  if (typeof given !== 'object' || Array.isArray(given)) throw new Error(owner + ': persona must name a style or list traits');
  const { style = 'natural', hand, ...traits } = given;
  if (!Object.hasOwn(styles, style)) throw new Error(owner + ': unknown expression style ' + style);
  if (hand !== undefined && hand !== 'left' && hand !== 'right') throw new Error(owner + ': persona.hand must be left or right');
  for (const [trait, value] of Object.entries(traits)) {
    const range = limits[trait];
    if (!range) throw new Error(owner + ': unknown persona trait ' + trait);
    if (!Number.isFinite(value) || value < range[0] || value > range[1]) {
      throw new Error(owner + ': persona.' + trait + ' must be between ' + range[0] + ' and ' + range[1]);
    }
  }
  return persona(style, { ...traits, ...(hand && { hand }) });
}

// What a mouth does while nothing is said. The lips leave the last sound at
// once, the jaw follows, and the corners and the cheeks take longest. Then the
// lips rest, a little apart or lightly pressed, and a breath before the next
// sound parts them. A pose depends only on the time asked for.

import { hash } from './draw.mjs';

const ease = x => { const u = Math.max(0,Math.min(1,x)); return u*u*(3-2*u); };

// All times are in seconds.
// Until this long before its end the last sound has its full shape.
const lastShape = .08;
// A shorter silence belongs to the speech around it.
const shortest = .36;
// The breath begins this long before the voice, and runs into the first sound.
const intake = .3, handover = .08;

// The parts of the mouth that the voice lets go too quickly.
const bone = ['mandible','forward','lateral'];
const corners = ['wide','round','pucker','dimple','cheekPull'];

// Lips take this long to press together, rest and let go before a breath.
const roomToPress = 1;

// What chance decides for one silence. Two rests in three are open, in a short
// silence all of them, and one breath in four goes through the nose.
function planned({ from, to, sealed, seed }, draws) {
  const chance = k => hash(seed+17.3*k);
  const open = to-from < roomToPress || chance(draws.open) < .67;
  const breathes = !sealed && Number.isFinite(to) && chance(draws.nose) >= .25;
  return { from, to, sealed, letGo:.46+.12*chance(2),
    parted:open ? .018+.01*chance(3) : 0,
    pressed:open ? 0 : .04+.04*chance(3),
    breath:breathes ? .05+.07*ease((to-from-.3)/.6) : 0 };
}

/**
 * The mouth of one take between its phrases. `phrases` are the stretches in which the person
 * speaks, {from,to,sealed,seed} in seconds and in order. `sealed` says that the first sound closes
 * the lips. `seed` decides everything that is left to chance before the phrase. The take lasts from
 * `start` to `end`. Where it has an edge, the lips are closed there. `shapeAt(seconds)` is the mouth
 * that the voice alone would show. `draws` are the numbers of the two draws, open lips or pressed
 * ones and mouth or nose. Any number gives a fair draw, so a performance can pick one that suits it.
 *
 * Returns (seconds, face) => face. It changes the given face, which already speaks.
 */
export function createRestingMouth({ phrases, start = -Infinity, end = Infinity, shapeAt, draws = { open:1, nose:4 } }) {
  const after = { from:end, sealed:true, seed:(phrases.at(-1)?.seed ?? 0)+.5 };
  const plans = [...phrases,after]
    .map(({ from:to, sealed, seed },i) => ({ from:phrases[i-1]?.to ?? start, to, sealed, seed }))
    .filter(({ from, to }) => to-from >= shortest)
    .map(silence => planned(silence,draws));
  // Every picture of a silence needs the shape of the sound before it.
  const lastShapes = new Map();
  function lastShapeOf(plan) {
    if (!lastShapes.has(plan)) lastShapes.set(plan,shapeAt(plan.from-lastShape));
    return lastShapes.get(plan);
  }
  return (t, face) => {
    const plan = plans.find(({ from, to }) => t > from-lastShape && t < to+handover);
    if (!plan) return face;
    const { from, to, sealed, letGo, parted, pressed, breath } = plan;
    if (Number.isFinite(from)) {
      const last = lastShapeOf(plan);
      const left = seconds => (1-ease((t-from+lastShape)/seconds))*(1-ease((t-to+.25)/.2));
      const hold = (keys,share) => {
        for (const key of keys) {
          const held = (last[key] ?? 0)*share, value = face[key] ?? 0;
          face[key] = Math.abs(held) > Math.abs(value) ? held : value;
        }
      };
      hold(corners,left(letGo));
      hold(bone,left(.3));
    }
    // Lips come to press together slowly, and let go before the breath.
    const press = pressed*ease((t-from-.1)/.4)*(1-ease((t-to+intake+.15)/.15));
    // Parted lips never close after the last sound, and stay open into the next.
    const rest = parted*ease((t-from)/.1)*(1-ease(sealed ? (t-to+intake)/.15 : (t-to)/handover));
    const drawn = breath*ease((t-to+intake)/.2)*(1-ease((t-to)/handover));
    const open = Math.max(rest,drawn)*(1-(face.compression ?? 0));
    // A smooth sum: what the voice opens takes over without a kink.
    face.jaw = Math.hypot(face.jaw,open);
    face.mandible = Math.hypot(face.mandible,open/2);
    face.compression = Math.max(face.compression ?? 0,press);
    return face;
  };
}

// Somebody silent presses the lips lightly together about every three seconds,
// for half a second.
const every = 3, pressing = .5;

/** The lips of somebody who listens: seconds => how much they press, to be added to the pose. */
export function createSilentLips(seed) {
  return seconds => {
    const turn = Math.floor(seconds/every), chance = k => hash(seed+1.9*turn+k);
    const u = (seconds-every*turn-.2-(every-pressing-.4)*chance(0))/pressing;
    return u > 0 && u < 1 ? (.05+.03*chance(7))*Math.sin(Math.PI*u)**2 : 0;
  };
}

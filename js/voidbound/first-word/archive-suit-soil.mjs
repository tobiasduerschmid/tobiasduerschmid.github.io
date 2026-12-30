import { soft } from '../cold-plates-cameras.mjs';
import { inFilm } from './glass-edit.mjs';

// The dust of this moon on the two suits, as live/CONTINUITY.md tells it: from kneeling and wiping before the scene begins, washed off by the gas of the lock but for what sits in the weave, and fresh again at the case. For her (0) and him (1), each
// with four numbers from 0 to 1: the left leg, the right leg, the boots, the right hand.

const kneltOn = [[.55, .95, .85, .90], [.80, .45, .80, .15]], freshAtTheCase = [[.10, .80, .60, 0], [.10, .70, .60, 0]];
/** In the lock the gas takes the loose part away, and at the case both kneel again. Then she leans on her right palm. */
const washed = [358, 368], atTheCase = inFilm(469.45), leans = inFilm(473.5);

/** What is WORKED into the weave of somebody at a SECOND of the clip, and what lies LOOSE on it. */
export function soilOf(who, second) {
  const stays = 1-soft(second, ...washed);
  if (second < atTheCase) return { worked:kneltOn[who], loose:kneltOn[who].map(v => v*stays) };
  const palm = who ? 0 : .8*soft(second, leans, leans+.4);
  return { worked:kneltOn[who], loose:freshAtTheCase[who].map((v, i) => i === 3 ? palm : v) };
}

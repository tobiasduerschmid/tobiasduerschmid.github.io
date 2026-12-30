// The left palm catches her hand. As he rolls he takes it with his
// right, lets go, then finds it again in the blue. Carry the second
// wrist in the first one's frame to keep the pads together as they turn.
import { soft } from '../cold-plates-cameras.mjs';
import { bend, elbowAround, pin } from './archive-grip.mjs';
import { when } from './glass-scenes.mjs';
import { catchHand } from './glass-fingers.mjs';
import { bones } from './glass-suit-kinds.mjs';
import { mixed, plus, through, unit } from './glass-vectors.mjs';

// Right hand to right hand, as in the left-to-right fit in glass-fingers.
const holdHands = {
  off:[-.0574, -.11711, .13518], back:[.25655, -.95993, .11278], ahead:[.64764, .08411, -.75729],
  hers:[[16.8, 11.9, 2.9, 6.1], [20.7, 17.7, 11.2, 1.2], [26.3, 28.5, 14.5, -.7], [30.4, 19.6, 13, -.8], [17.3, 26.5, 20.6, -2.3]],
  his:[[17.7, 17, 8.6, 6.5], [16.5, 18.7, 10.1, .6], [22.4, 15.9, 9, -.6], [21.4, 12.1, 9, -2.1], [27.9, 36, 22.6, -.3]],
};

export function takeHerHand(after, sides, fingers, sophia) {
  const t = after-when.together;
  if (t < -.63 || after > when.parts+.8) return;
  const move = (a, b, c, d) => soft(t, a, b)*(1-soft(t, c, d));
  const reach = (side, grip, contact, curl, loose) => {
    if (!sophia) return bend(fingers[1], grip.hers, curl);
    const start = bones.rightHand*12;
    const [right, up, front, from] = [0, 3, 6, 9].map(k => sophia.bones.slice(start+k, start+k+3));
    const follow = v => through([right, up, front], v);
    // Clear the free glove to the side before the other wrist comes up.
    const draw = side ? 0 : move(.25, .81, 1.08, 1.75);
    const wrist = mixed(sides[side].hand.origin, plus(plus(from, follow(grip.off)), up, -loose), contact);
    // During the second catch his glove passes under hers. Move in
    // her hand frame so the gap survives the roll of her whole body.
    const under = side ? move(5.2, 5.47, 5.63, 5.93) : 0;
    const at = plus(plus(wrist, right, -.249*draw), up, -.12*under);
    if (contact || draw || under) pin(sides[side], fingers[side], {
      at, ahead:unit(follow(grip.ahead)), back:unit(follow(grip.back)), around:grip.his,
    }, 1, curl, contact, draw);
  };
  reach(0, catchHand, move(-.63, -.25, .69, 1.32), move(-.22, .05, .36, .78),
    .042*(1-move(-.34, .05, .28, .66)));
  // When they drift back together, wait until her glove is in reach.
  // A premature grab drives the arm straight and rolls his thumb over.
  const first = move(.67, 1.04, 1.53, 1.92), second = move(5.58, 5.88, 9.15, 9.58);
  const curl = move(.81, 1.04, 1.43, 1.76)+move(5.54, 5.99, 8.49, 9.25);
  reach(1, holdHands, first+second, curl, .001+.0015*(1-curl)+.064*(1-move(.88, 1.08, 1.46, 1.85)-move(5.54, 5.90, 8.55, 9.42)));
  // He lets his elbow drop behind his wrist as she takes his weight.
  // Their interlocked gloves keep the same position and orientation.
  if (sophia) elbowAround(sides[1], -.14*move(5.22, 5.71, 9.29, 9.74));
}

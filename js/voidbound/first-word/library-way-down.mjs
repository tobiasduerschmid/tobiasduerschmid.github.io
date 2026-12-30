import { curve, inPicture, mixed, run, soft, standing } from './library-cameras.mjs';
import { lazily } from './library-swimming.mjs';
import { shot } from './first-word-times.mjs';
import { landingFrom } from './glass-landing.mjs';
import { lampsAt } from './glass-visit.mjs';
import { onGate } from './library-valley-places.mjs';
import { from_, lampByHeight, lampSpot, seenBy, speedOf, spreads, theirs, underBow } from './library-wide-parts.mjs';

// Take 6: down, and up again. In between lies the archive of glass, and both sides follow the same two lamps.

const focal = 940;

/**
 * The way of the camera, from the raised hand down along his arm, past head and wing and along the arm that points, and then out between the towers. A place BESIDE the tower is told as one sees it from its front: how many
 * seconds after FROM, so far to the right of its middle, so high over its foot, and so far before the stone, in metres. TO is when the camera of the archive takes over, in the same place, at the same speed.
 */
function wayOfTheCamera(from, to) {
  const beside = (after, ...place) => [from+after, ...onGate(...place)], then = marks => marks.map(([after, ...rest]) => [from+after, ...rest]);
  const place = curve([
    beside(0, -126, 1258, 176), beside(.8, -84, 1168, 206), beside(1.4, 5, 1075, 236), beside(1.9, 160, 985, 262), beside(2.3, 400, 900, 300),
    ...then([[2.8, -5.66, .80, 10.72], [3.3, -5.58, .64, 9.55], [3.8, -5.50, .50, 8.40]]), [to, ...theirs.place(to)],
  ], { leaves:[.012, -.070, -.02], arrives:speedOf(theirs.place, to) });
  const turned = curve([
    ...then([[0, 165.2, 26], [.8, 181, 15.5], [1.4, 195, 5], [1.9, 212, -5], [2.3, 228, -11], [2.8, 244, -14.5], [3.3, 256, -16], [3.8, 265, -16.5]]), [to, ...theirs.turned(to)],
  ], { leaves:[11, -5], arrives:speedOf(theirs.turned, to) });
  return time => { const [x, y, z] = place(time), [heading, rises] = turned(time); return standing({ x, y, z, heading, rises, focal }); };
}

/**
 * The ways of the lamps of both pods. They are told as the CAMERA sees them: where in the picture, and how many metres ahead. One pod comes past close to us. The other sinks so near to the stone that its shadow lies on the
 * arm, slides down along it and goes on over the wing, so its way begins with places beside the tower.
 */
function waysOfThePods(camera, from, to) {
  const seen = (time, at) => [...inPicture(camera(time), at), seenBy(camera(time), at)[2]], beside = (after, ...place) => [after, ...seen(from+after, onGate(...place))];
  const ways = [{
    leaves:[330, 400, 40],
    marks:[[0, 212, 384, 54], [.5, 430, 596, 80], [1.0, 770, 690, 92], [1.5, 1000, 640, 100], [2.0, 1230, 560, 122], [2.5, 1190, 540, 300], [3.0, 1020, 535, 700], [3.5, 915, 530, 900], [4.0, 846, 566, 760]],
  }, {
    leaves:[-60, -20, 10],
    marks:[
      beside(0, -62, 1346, 40), beside(.5, -48, 1275, 42), beside(1.0, 6, 1168, 54), beside(1.4, 100, 1060, 70), beside(1.75, 232, 962, 88), beside(2.05, 420, 872, 122),
      [2.5, 1120, 500, 370], [3.0, 975, 500, 790], [3.5, 880, 498, 960], [4.0, 802, 536, 790],
    ],
  }].map(({ marks, leaves }, n) => {
    const lamp = time => seen(time, theirs.lamp(n)(time));
    return curve([...marks.map(([after, ...at]) => [from+after, ...at]), [to, ...lamp(to)]], { leaves, arrives:speedOf(lamp, to+.006) });
  });
  return time => ways.map(way => { const [x, y, ahead] = way(time); return from_(camera(time), [(x-800)/focal*ahead, (450-y)/focal*ahead, ahead]); });
}

/**
 * On the loudest chord a hand stands before us, more than a hundred metres high, and beside it hang two pods like beetles. It is one of the builders, carved into the last tower before the empty place. He leads us down to
 * where the pods land, and nobody says so. The flash ends while we glide out between the towers, and in the dark we go after two lamps.
 */
export const down = lazily(() => {
  const { from } = shot('17-down'), to = shot('17b-under-the-floor').from-1.94, camera = wayOfTheCamera(from, to), lampsOf = waysOfThePods(camera, from, to), face = onGate(0, 0, 0)[0];
  const theirLamps = landingFrom(lampsAt(to), to).smallLamps.map(([, , , strong]) => strong), theirSpots = lampsAt(to).lamps.map(({ bright }) => bright);
  /** How strong a lamp is AT a place. Near the tower it needs little light, or it would burn a white hole into the picture, and in the dark it becomes as strong as the archive has it. */
  function strong(at, n, time, night) {
    return mixed(Math.min(.0012, .65*(at[0]-face)**2), mixed(lampByHeight(at), theirLamps[n], soft(time, to-.5, to)), night);
  }
  function moment(time) {
    if (time >= to) return landingFrom(lampsAt(time), time);
    const now = camera(time), lamps = lampsOf(time), night = soft(time, from+2.35, from+3.0);
    // The light leaves as it has come, along the same way: the dark comes from behind us and runs ahead over the empty place, and the far tops keep the gold longest.
    const left = 34*run(time, from+1.85, from+2.35)-30;
    return {
      camera:now, plates:[0, .44*soft(time, to, from+3.3), 1], dawn:[...spreads.way.map(v => -v), -left, 4], slant:9, returned:.3*(1-night), rake:[.115, .50, -.86], deep:2.3, golden:.8,
      // Before, a slit of gold was left between two doors. For a moment the edge of the tower is that line.
      rimmed:.30*(1-soft(time, from+.2, from+1.1)), night:mixed(.40, .80, night), star:.3, faint:1, stars:1, shines:mixed(.30, .32, night), falls:.45,
      pods:lamps.map((at, n) => ({ at:at.map((v, i) => v-underBow[i]), bow:[.04*Math.sin(.9*time+2*n), -.16-.10*n-.20*(1-night), -1], roll:.10*Math.sin(.8*time+3*n), lit:1 })),
      smallLamps:lamps.map((at, n) => [...at, strong(at, n, time, night)]),
      lamps:lamps.map((at, n) => lampSpot(now, at, mixed(.45, theirSpots[n], soft(time, from+1.7, from+2.5)))),
    };
  }
  return { moment };
});

// The two webbings share a sliding bridge. The wrist, the bridge
// in the picture and the straps in the suit all use its one travel.
// In rack coordinates the third axis points towards the wearer.
import { soft } from '../cold-plates-cameras.mjs';
import { turnGlove } from './archive-suit-frames.mjs';
import { glide } from './glass-curves.mjs';
import { rail } from './glass-measures.mjs';
import { turned } from './glass-suit-pose.mjs';
import { cross, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

const seated = { slide:1, lift:0 };
const touch = .071, down = .365;

export function closeAfter(t) {
  if (t >= down) return seated;
  const slide = glide(t, touch, .325, .092, .102);
  const lift = .014*(1-soft(t, .246, down))+.003*4*slide*(1-slide);
  return { slide, lift };
}

export function bridgeOn({ at, axes:[back, up, right] }, { slide, lift } = seated) {
  const axes = [right, up, scaled(back, -1)];
  const inwards = rail.from+(rail.to-rail.from)*slide;
  return { axes, at:plus(plus(at, up, rail.high+lift), back, -inwards) };
}

// The index and ring finger catch the ridged lip, the middle pad
// presses its top. Keep the pads on the same piece of rubber as the
// wrist bears down, including while the pack itself is drifting.
const angles = [-12.57, 2.81, 2.74].map(a => a*Math.PI/180);
const pivot = [.092, .023, -.0035];
const wrist = [.1296, .09863, -.13972];

export function fasten(hand, rack, retainer, t, clear) {
  const bridge = bridgeOn(rack, retainer);
  const here = v => through(bridge.axes, v);
  const turn = glide(t, -.236, touch, .050, .067);
  const reach = glide(t, -.199, touch, .117, .112);
  const touchPad = (1-hand.closes)*soft(t, -.047, touch);
  const away = soft(t, down+.021, down+.385);
  const arc = 4*reach*(1-reach);
  const approach = plus(hand.at, here([clear, 0, 0]));
  // She carries through from the middle finger, bringing her two
  // neighbouring fingertips to bear as the thumb side settles.
  const bear = soft(t, -.032, .305)*(1-soft(t, down, down+.21));
  const flex = turned(0, -.127*bear);
  const tilt = way => through(flex, way);
  const to = plus(bridge.at, here(plus(pivot, tilt(plus(wrist, pivot, -1)))));
  const [, knuckles, fingers] = turned(...angles).map(tilt);
  const carry = plus(mixed(approach, to, reach), here([.009, .018, -.013]), arc);
  const target = { ahead:here(fingers), back:here(knuckles) };
  const across = unit(cross(hand.back, hand.ahead));
  const start = [across, cross(hand.ahead, across), hand.ahead];
  const ahead = unit(mixed(hand.ahead, target.ahead, turn));
  const [, back] = turnGlove(start, target, ahead, turn);
  return {
    ...hand, at:plus(carry, here([.095, .065, -.194]), away),
    ahead, back,
    around:touchPad ? 'edge' : hand.around, closes:touchPad ? touchPad*(1-away) : hand.closes,
    pressing:turn, relax:.48*away,
  };
}

// The arms and legs of a suit are tubes around a bent line. A place on such a tube is a share of its length and an angle around it, with 0 on the outside of the bend. This is where the
// tubes run; `placing` in glass-suit-shaders.mjs does the same on the graphics card. Metres.
const minus = (a, b) => a.map((v, i) => v-b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), mixed = (a, b, t) => a.map((v, i) => v+(b[i]-v)*t), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => scaled(a, 1/(Math.hypot(...a) || 1)), within = x => Math.min(1, Math.max(0, x)), eased = x => { const t = within(x); return t*t*(3-2*t); };

/** Over so much of the limb on both sides of an elbow or a knee the tube is bent, for somebody 1.75 m tall. */
export const roundness = { arm:.105, leg:.115 };
/** Half as wide as a sleeve is at its beginning, at its middle and at its end, before the cloth has fallen into folds. The outermost layer of a suit is wide, because all the others have to move under it. */
export const sleeveRadii = { arm:[.069, .058, .048], leg:[.095, .078, .067] };
/** The same at any SHARE of its length. */
export function sleeveRadius(share, leg) {
  const [top, middle, end] = leg ? sleeveRadii.leg : sleeveRadii.arm;
  return top+(middle-top)*eased(2*share)+(end-middle)*eased(2*share-1);
}
/** The line in the middle of a limb and the ways along it, outwards and around it, at a SHARE and an ANGLE. The limb goes from A over B to C and bends towards POLE, as `sleeves` of a pose has it, and belongs to somebody of a SIZE. */
export function sleeveFrame([a, b, c, pole], size, share, angle, leg) {
  const upper = Math.hypot(...minus(b, a)), lower = Math.hypot(...minus(c, b)), at = share*(upper+lower), k = (leg ? roundness.leg : roundness.arm)*size, t = within((at-upper+k)/(2*k));
  const first = unit(minus(b, a)), second = unit(minus(c, b)), curve = mixed(mixed(plus(b, first, -k), b, t), mixed(b, plus(b, second, k), t), t);
  const middle = at < upper-k ? plus(a, first, at) : at > upper+k ? plus(b, second, at-upper) : curve, along = unit(mixed(first, second, t)), side = unit(cross(along, pole)), out = cross(side, along);
  return { middle, along, outwards:plus(scaled(out, Math.cos(angle)), side, Math.sin(angle)), around:plus(scaled(side, Math.cos(angle)), out, -Math.sin(angle)) };
}
/** The four points of one of the limbs of a pose. */
export const limbOf = (pose, limb) => [0, 3, 6, 9].map(k => pose.sleeves.slice(12*limb+k, 12*limb+k+3));
/** A place on a sleeve that the cloth has MOVED so far along the limb, outwards and around it. */
export function onSleeve(points, size, broad, leg, [share, angle], moved) {
  const { middle, along, outwards, around } = sleeveFrame(points, size, share, angle, leg), [a, o, r] = scaled(moved, size);
  return plus(plus(plus(middle, outwards, sleeveRadius(share, leg)*size*broad+o), along, a), around, r);
}

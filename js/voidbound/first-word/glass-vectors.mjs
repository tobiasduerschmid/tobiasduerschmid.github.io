// Calculating with places and ways, which are lists of three numbers. The poses of the two do this thousands of times for every picture, so nothing here makes more than the one new list that it answers with.

export const plus = (a, b, k = 1) => [a[0]+k*b[0], a[1]+k*b[1], a[2]+k*b[2]];
export const scaled = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
export const mixed = (a, b, share) => [a[0]+(b[0]-a[0])*share, a[1]+(b[1]-a[1])*share, a[2]+(b[2]-a[2])*share];
export const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const long = a => Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);
/** The same way, one metre long. Nothing at all stays nothing. */
export const unit = a => scaled(a, 1/(long(a) || 1));
/** A way that is told in a FRAME of three ways: so much along each of them. */
export const through = (frame, [x, y, z]) => [frame[0][0]*x+frame[1][0]*y+frame[2][0]*z, frame[0][1]*x+frame[1][1]*y+frame[2][1]*z, frame[0][2]*x+frame[1][2]*y+frame[2][2]*z];
/** And back: how much of a way goes along each of the three. */
export const inFrame = (frame, way) => [dot(frame[0], way), dot(frame[1], way), dot(frame[2], way)];
/** The number near which a function is lowest, among 13 of them that are STEP apart around a MIDDLE. Between three of them it lies where a parabola through them has its lowest point. */
export function lowest(costs, middle, step) {
  const all = Array.from({ length:13 }, (_, i) => costs(middle+(i-6)*step)), n = Math.min(11, Math.max(1, all.indexOf(Math.min(...all)))), [a, b, c] = all.slice(n-1, n+2), bends = a-2*b+c;
  return middle+(n-6+(bends > 1e-9 ? Math.max(-1, Math.min(1, .5*(a-c)/bends)) : 0))*step;
}

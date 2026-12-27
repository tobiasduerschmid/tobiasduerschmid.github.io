import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** A smooth way through POINTS, rows of a second and any numbers. It passes every point at its second and stands still at both ends. */
export function between(points, seconds) {
  const next = Math.max(1, points.findIndex(([at]) => at >= seconds)), last = seconds >= points.at(-1)[0] ? points.length - 1 : next;
  const a = points[last - 1], b = points[last], before = points[last - 2], after = points[last + 1];
  const long = b[0] - a[0], t = T.MathUtils.clamp((seconds - a[0])/long, 0, 1);
  return a.slice(1).map((from, i) => {
    const to = b[i + 1], leaves = before ? (to - before[i + 1])/(b[0] - before[0])*long : 0, arrives = after ? (after[i + 1] - from)/(after[0] - a[0])*long : 0;
    return from + t*(leaves + t*(3*(to - from) - 2*leaves - arrives + t*(2*(from - to) + leaves + arrives)));
  });
}

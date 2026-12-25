// A curve through time, as a NURBS: a non-uniform rational B-spline. It does not run through its
// control points but is drawn towards them, so it has no bumps between them: with the degree 5
// its direction, its bend and even how fast the bend changes go on without a jump.
const degree = 5;

/**
 * The curve with these KNOTS, as [weight, ...values] for every control point. The heavier a point,
 * the closer the curve comes to it. There are DEGREE-1 more points than knots; the first and the
 * last knot count as often as the curve needs to begin and end at the outer points. Beyond its
 * ends it goes straight on.
 */
export function nurbs(knots, points) {
  const ends = Array(degree).fill(0), row = [...ends.map(() => knots[0]), ...knots, ...ends.map(() => knots.at(-1))];
  if (points.length !== knots.length+degree-1) throw new Error(`${knots.length} knots need ${knots.length+degree-1} points`);
  // In one dimension more, where the weight is a value like the others, it is a plain B-spline.
  const raised = points.map(([weight, ...values]) => [...values.map(v => v*weight), weight]);
  const along = t => {
    let span = degree;
    while (span < row.length-degree-2 && t >= row[span+1]) span++;
    const near = Array.from({ length:degree+1 }, (_, i) => raised[span-degree+i]);
    for (let round=1; round<=degree; round++) for (let i=degree; i>=round; i--) {
      const from = row[span-degree+i], share = (t-from)/(row[span+1+i-round]-from);
      near[i] = near[i].map((v, k) => near[i-1][k]+(v-near[i-1][k])*share);
    }
    return near[degree].slice(0, -1).map(v => v/near[degree].at(-1));
  };
  const [first, last] = [knots[0], knots.at(-1)], step = 1e-3;
  return t => {
    if (t >= first && t <= last) return along(t);
    const [end, inside] = t < first ? [first, first+step] : [last, last-step], here = along(end), beside = along(inside);
    return here.map((v, k) => v+(beside[k]-v)*(t-end)/(inside-end));
  };
}

// A ball of triangles, from which rocks and pebbles are chipped.

/** Its corners, all at a distance of 1 from its middle, and its triangles, each cut into four as often as FINE says. The corners of a coarse ball are the first ones of a fine one, too. */
export function ball(fine) {
  const g = (1+Math.sqrt(5))/2, unit = v => v.map(x => x/Math.hypot(...v));
  const corners = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const known = new Map();
  /** The corner in the middle between two others. Two triangles that share a side share it, too. */
  function between(a, b) {
    const key = `${Math.min(a, b)},${Math.max(a, b)}`;
    if (!known.has(key)) known.set(key, corners.push(unit(corners[a].map((v, i) => v+corners[b][i])))-1);
    return known.get(key);
  }
  for (let n = 0; n < fine; n++) faces = faces.flatMap(([a, b, c]) => { const [d, e, f] = [between(a, b), between(b, c), between(c, a)]; return [[a, d, f], [d, b, e], [f, e, c], [d, e, f]]; });
  return { corners, faces };
}

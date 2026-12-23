/**
 * Lift painted pixels into space, turn them, and look at them again. A point's x and y are painting
 * pixels and z points at the viewer in the same unit, so a part at rest lands exactly where it was painted.
 */
export function createViewpoint([centreX, centreY], distance) {
  return {
    /** The point in space behind pixel (x, y) once its depth is known. */
    lift(x, y, z) {
      const near = 1 - z / distance;
      return [centreX + (x - centreX) * near, centreY + (y - centreY) * near, z];
    },
    /** Where a point in space is seen. */
    look([x, y, z]) {
      const near = 1 - z / distance;
      return [centreX + (x - centreX) / near, centreY + (y - centreY) / near];
    },
    /** The depth at which pixel (x, y) meets the plane through `point` with this normal. */
    depthOnPlane(point, normal) {
      const reach = dot(normal, point);
      return (x, y) => {
        const flat = normal[0] * x + normal[1] * y - reach;
        const slope = normal[2] - (normal[0] * (x - centreX) + normal[1] * (y - centreY)) / distance;
        return -flat / slope;
      };
    },
  };
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A point moved by any number of [distance, direction] steps. */
export const add = (point, ...steps) => point.map((value, i) => value + steps.reduce((sum, [distance, way]) => sum + distance * way[i], 0));
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function unit(a) {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
}

/** Column-major rotation matrix about a unit axis, ready for a shader. */
export function rotation([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    t * x * x + c, t * x * y + s * z, t * x * z - s * y,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c,
  ];
}

/** Apply b, then a. */
export function combine(a, b) {
  return b.map((_, i) => {
    const row = i % 3, column = i - row;
    return a[row] * b[column] + a[row + 3] * b[column + 1] + a[row + 6] * b[column + 2];
  });
}

export const apply = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[i + 3] * y + m[i + 6] * z);

export function smoothstep(from, to, x) {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Rows of points and the triangles between them. `place(u, v)` runs over the unit square. */
export function grid(columns, rows, place) {
  const points = [];
  const triangles = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      points.push(place(column / columns, row / rows));
      if (row === rows || column === columns) continue;
      const a = row * (columns + 1) + column;
      const below = a + columns + 1;
      triangles.push(a, a + 1, below, a + 1, below + 1, below);
    }
  }
  return {points, triangles};
}

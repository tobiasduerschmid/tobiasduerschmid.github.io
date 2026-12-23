// Geometry for keeping canvas content clear of the floating panels that sit
// over it. Rects are { left, top, width, height } in CSS pixels of the client
// coordinate space (as getBoundingClientRect reports them).

function right(rect) { return rect.left + rect.width; }
function bottom(rect) { return rect.top + rect.height; }

function clipToFrame(rect, frame) {
  const left = Math.max(rect.left, frame.left);
  const top = Math.max(rect.top, frame.top);
  const width = Math.min(right(rect), right(frame)) - left;
  const height = Math.min(bottom(rect), bottom(frame)) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

function overlaps(a, b) {
  return a.left < right(b) && b.left < right(a) && a.top < bottom(b) && b.top < bottom(a);
}

function edgesWithin(min, max, values) {
  return [...new Set([min, max, ...values])]
    .filter((value) => value >= min && value <= max)
    .sort((a, b) => a - b);
}

/**
 * The largest-area rectangle inside `frame` that overlaps no obstacle. Fit can
 * rank by a drawing's scale first, then by area. A free rectangle's edges
 * lie on the frame's or an obstacle's edges; ties keep the first one found
 * (scanning left, then top, edges in increasing order). A frame covered
 * entirely by obstacles yields an empty rect at the frame's top-left corner.
 */
export function largestFreeRect(frame, obstacles, fitScale) {
  const blocks = obstacles.map((rect) => clipToFrame(rect, frame)).filter(Boolean);
  const xs = edgesWithin(frame.left, right(frame), blocks.flatMap((b) => [b.left, right(b)]));
  const ys = edgesWithin(frame.top, bottom(frame), blocks.flatMap((b) => [b.top, bottom(b)]));
  let best = { left: frame.left, top: frame.top, width: 0, height: 0 };
  let bestScale = 0;
  for (let x0 = 0; x0 < xs.length; x0 += 1) {
    for (let x1 = x0 + 1; x1 < xs.length; x1 += 1) {
      for (let y0 = 0; y0 < ys.length; y0 += 1) {
        for (let y1 = y0 + 1; y1 < ys.length; y1 += 1) {
          const candidate = { left: xs[x0], top: ys[y0], width: xs[x1] - xs[x0], height: ys[y1] - ys[y0] };
          const scale = fitScale ? fitScale(candidate.width, candidate.height) : 0;
          if (scale < bestScale || (scale === bestScale && candidate.width * candidate.height <= best.width * best.height)) continue;
          if (blocks.some((block) => overlaps(candidate, block))) continue;
          best = candidate;
          bestScale = scale;
        }
      }
    }
  }
  return best;
}

// The pan along one axis that brings [start, start + size) inside
// [areaStart, areaStart + areaSize); a span too large for the area aligns its start.
function axisDelta(start, size, areaStart, areaSize) {
  if (size > areaSize || start < areaStart) return areaStart - start;
  const overshoot = start + size - (areaStart + areaSize);
  return overshoot > 0 ? -overshoot : 0;
}

/**
 * The smallest camera pan, in CSS pixels (positive moves the target right
 * and down), that puts `target` inside the largest panel-free part of `frame`,
 * kept `margin` pixels away from its edges.
 */
export function revealDelta(target, frame, obstacles, margin = 12) {
  const free = largestFreeRect(frame, obstacles);
  const area = {
    left: free.left + margin,
    top: free.top + margin,
    width: Math.max(0, free.width - 2 * margin),
    height: Math.max(0, free.height - 2 * margin),
  };
  return {
    dx: axisDelta(target.left, target.width, area.left, area.width),
    dy: axisDelta(target.top, target.height, area.top, area.height),
  };
}

/** Whether a floating panel leaves `control` a part to press that is less than `size` px across (WCAG 2.5.8). */
export function cramped(control, obstacles, size = 24) {
  const covering = obstacles.filter(rect => overlaps(control, rect));
  if (!covering.length) return false;
  const free = largestFreeRect(control, covering);
  // Wholly covered, it is out of reach rather than small; partly covered, its free part must still be a 24 px target.
  return free.width > 0 && free.height > 0 && (free.width < size || free.height < size)
    && (free.width < control.width || free.height < control.height);
}

const moved = (rect, { dx, dy }) => ({ ...rect, left: rect.left + dx, top: rect.top + dy });

/**
 * The pan that brings `target` into view as `base` does (a revealDelta inside `area`), adjusted so that no control of
 * `controls` is left cramped under an obstacle: a floating panel that leaves less than 24 px of it to press. Each
 * cramped control offers the pans that clear it of the panel on either side along either axis, or that put it wholly
 * under the panel, out of reach rather than small; among those that keep
 * the target inside `area` (or, for a target longer than the area, keep it filling the area but for 2 × `size` px),
 * the one that leaves the fewest controls cramped wins, then the one closest to `base`. Only what the pan itself does
 * counts: a control cramped by the same panels where the student left the drawing (`since`, the pans the Studio has
 * already made, taken back) is left as it is. A pan more than `reach` px beyond `base` is not taken.
 * Without any better pan it is `base`.
 */
export function clearPan({ base, target, area, controls, obstacles, size = 24, reach = Infinity, since = { dx: 0, dy: 0 } }) {
  const covering = control => obstacles.filter(rect => overlaps(control, rect));
  const theirs = new Map(controls.map(control => {
    const before = moved(control, { dx: -since.dx, dy: -since.dy });
    return [control, cramped(before, obstacles, size) ? new Set(covering(before)) : null];
  }));
  const crampedAfter = delta => controls.filter(control => {
    const shown = moved(control, delta);
    if (!cramped(shown, obstacles, size)) return false;
    const before = theirs.get(control);
    return !before || covering(shown).some(rect => !before.has(rect));
  });
  const fits = delta => {
    const shown = moved(target, delta);
    // A target longer than the area need not start where the reveal put it, as long as it still fills the area but for
    // two targets' worth at its ends.
    const fitsAxis = (start, length, areaStart, areaLength) => (length > areaLength
      ? Math.min(start + length, areaStart + areaLength) - Math.max(start, areaStart) >= areaLength - 2 * size
      : start >= areaStart && start + length <= areaStart + areaLength);
    return fitsAxis(shown.left, target.width, area.left, area.width) && fitsAxis(shown.top, target.height, area.top, area.height);
  };
  const clearing = delta => crampedAfter(delta).flatMap(control => obstacles
    .filter(rect => overlaps(moved(control, delta), rect)).flatMap(rect => {
      const shifted = moved(control, delta);
      return [
        { dx: delta.dx + rect.left - (shifted.left + shifted.width), dy: delta.dy },
        { dx: delta.dx + rect.left + rect.width - shifted.left, dy: delta.dy },
        { dx: delta.dx, dy: delta.dy + rect.top - (shifted.top + shifted.height) },
        { dx: delta.dx, dy: delta.dy + rect.top + rect.height - shifted.top },
        // Or wholly under the panel, out of reach rather than small, when that is the shorter way.
        { dx: delta.dx + rect.left + rect.width - (shifted.left + shifted.width), dy: delta.dy },
        { dx: delta.dx + rect.left - shifted.left, dy: delta.dy },
        { dx: delta.dx, dy: delta.dy + rect.top + rect.height - (shifted.top + shifted.height) },
        { dx: delta.dx, dy: delta.dy + rect.top - shifted.top },
      ];
    })).filter(delta => fits(delta) && Math.abs(delta.dx - base.dx) + Math.abs(delta.dy - base.dy) <= reach);
  let best = { delta: base, cramped: crampedAfter(base).length, distance: 0 };
  // A pan that clears one control can cramp another, so the search goes on from the best pan for a few rounds.
  for (let round = 0; round < 3 && best.cramped > 0; round += 1) {
    const from = best;
    for (const delta of clearing(from.delta)) {
      const count = crampedAfter(delta).length;
      const distance = Math.abs(delta.dx - base.dx) + Math.abs(delta.dy - base.dy);
      if (count < best.cramped || (count === best.cramped && distance < best.distance)) best = { delta, cramped: count, distance };
    }
    if (best === from) break;
  }
  return best.delta;
}

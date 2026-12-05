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

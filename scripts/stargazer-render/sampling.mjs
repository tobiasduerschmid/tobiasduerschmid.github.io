// A correlated multi-jittered grid. Every row, column and square stratum gets
// one sample. Its centroid stays at the pixel centre on every frame, including
// both sides of a dissolve. The nearest sample supplies depth for the lens.
export function sampleGrid(count) {
  const side = Math.sqrt(count);
  if (!Number.isInteger(side) || side < 1 || side > 8) throw RangeError('Use a square sample count from 1 to 64.');
  const points = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      points.push([(x+(y+.5)/side)/side-.5, (y+1-(x+.5)/side)/side-.5]);
    }
  }
  const radius = ([x,y]) => x*x+y*y;
  return points.sort((a,b) => radius(b)-radius(a));
}

/**
 * Reconstruct at the pixel centre with the quadratic B-spline. A projection
 * shift by x moves an image point to the right by x pixels. The three taps
 * at -1, 0 and +1 have weights (.5-x)^2/2, the remainder and (.5+x)^2/2.
 * Two hardware-linear reads give exactly these weights at every phase.
 */
export function reconstruction(x) {
  const right = .5+x;
  return { lower:(right-1)*.5, upper:right*.5, blend:right };
}

/**
 * The same reconstruction for a composite drawn on one big canvas.
 * The quadratic spline covers three output pixels. Pair neighbouring
 * texels in each row so a linear read supplies both of their weights.
 * Offsets are in source texels measured from each output pixel centre.
 */
export function reductionTaps(side) {
  const taps=[];
  const weight=x=>{
    const r=Math.abs(x)/side;
    if (r>=1.5) return 0;
    return (r<=.5 ? .75-r*r : .5*(1.5-r)**2)/side;
  };
  for(let i=0;i<3*side;i+=2) {
    const x=i+.5-1.5*side;
    const a=weight(x), b=weight(x+1);
    taps.push({offset:x+b/(a+b),weight:a+b});
  }
  return taps;
}

/** Shift only the film plane, leaving animation and lighting to the caller. */
export function sampleCamera(camera,width,height,points,draw) {
  const lens = camera.projectionMatrix;
  const inverse = camera.projectionMatrixInverse;
  const at = camera.isOrthographicCamera ? 12 : 8;
  const sign = camera.isOrthographicCamera ? 2 : -2;
  const a = lens.elements[at], b = lens.elements[at+1];
  const original = inverse.clone();
  try {
    for (const [x,y] of points) {
      lens.elements[at] = a+sign*x/width;
      lens.elements[at+1] = b+sign*y/height;
      inverse.copy(lens).invert();
      draw(x,y);
    }
  } finally {
    lens.elements[at] = a;
    lens.elements[at+1] = b;
    inverse.copy(original);
  }
}

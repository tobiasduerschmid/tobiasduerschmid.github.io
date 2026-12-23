// Stars as points in the units of a picture. Each view decides how large a
// point is on its own screen, so a wide sky, an eyepiece and a photograph
// can share one field.
export const starStride = 5;

function stream(seed) {
  return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
}

// Every step fainter there are many more stars. With SLOPE 1.5, as in space
// filled evenly, a star half as bright is almost three times as common.
// Returns x, y, light, warmth and a phase for each star, faintest last.
export function starField({ seed, count, area:[left,top,right,bottom], faintest, brightest, slope=1.5 }) {
  const random=stream(seed);
  const share=(faintest/brightest)**slope;
  const stars=[];
  for (let i=0;i<count;i++) {
    const x=left+(right-left)*random(), y=top+(bottom-top)*random();
    const light=faintest*(1-random()*(1-share))**(-1/slope);
    // Most stars look white. A few show the blue or the amber.
    const warmth=.5+.5*(2*random()-1)**3;
    stars.push([x,y,light,warmth,random()]);
  }
  return new Float32Array(stars.sort((a,b)=>b[2]-a[2]).flat());
}

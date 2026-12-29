// In the marked vessel the sun comes from the left, behind the swimmer.
// Record its passage over the two mountains once in the coordinates of
// the bed. Nothing here depends on the eye or the order of the frames.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { tau } from './set.mjs';

const { smoothstep } = T.MathUtils;

// The roots grow before the outer two metres give way to the glass. Find
// the exact triangle in a sector of the polar mesh, then interpolate its
// three heights. Sampling the original noise would float in the web mesh.
function heightOf({ parameters, attributes }) {
  const { outerRadius, thetaSegments:around, phiSegments:rows } = parameters;
  const y = attributes.position, step = tau/around, scale = rows/(outerRadius*Math.sin(step));
  return (x,z) => {
    const angle = (-Math.atan2(z,x)+tau)%tau/step;
    const i = Math.min(Math.floor(angle),around-1), fraction = angle-i;
    const d = Math.hypot(x,z)*scale, a = d*Math.sin(step*(1-fraction)), b = d*Math.sin(step*fraction);
    const r = Math.min(rows,a+b), k = Math.min(Math.floor(r),rows-1), f = r-k;
    const first = i+k*(around+1), next = first+around+1;
    if (k && b < k*(1-f)) {
      const t = b/k;
      return (1-f-t)*y.getY(first)+f*y.getY(next)+t*y.getY(first+1);
    }
    const t = Math.min(f,a/(k+1));
    return t*y.getY(next)+(f-t)*y.getY(next+1)+(1-f)*y.getY(first+1);
  };
}

async function mountains(y, pixels, size, spacing, rest) {
  // Sample a horizon looking towards the sun. Its disc is wide enough
  // to make a penumbra that widens with distance from the summit.
  const steps = [];
  for (let d=1.6; d<size*.84; d+=2.6) {
    const i = Math.round(.667*d), j = Math.round(.745*d);
    steps.push({ i, j, back:i+j*size, run:1/(spacing*Math.hypot(i,j)) });
  }
  const across = Math.round(.036/spacing);
  for (let j=0; j<size; j++) {
    if (!(j%24)) await rest();
    for (let i=0; i<size; i++) {
      const k = i+j*size, h = y[k];
      let slope = 0, hollow = 0;
      for (const step of steps) {
        if (step.i>i || step.j>j) break;
        slope = Math.max(slope,(y[k-step.back]-h)*step.run);
      }
      if (i>=across && i+across<size && j>=across && j+across<size) {
        hollow = y[k-across]+y[k+across]+y[k-across*size]+y[k+across*size]-4*h;
      }
      pixels[k*4] = 255*(1-.58*smoothstep(.004,.087,hollow));
      pixels[k*4+1] = 255*(1-smoothstep(.38,1.06,slope));
    }
  }
}

/** Red is open sky, green direct sun, blue and alpha are the two colours
 * of light which colonies of different species scatter into the sand. */
export async function sunlight(geometry, rest) {
  const height = heightOf(geometry), size = opticsSize(176,448), width = 2*geometry.parameters.outerRadius;
  const spacing = width/size, y = new Float32Array(size*size), pixels = new Uint8Array(4*y.length);
  for (let j=0; j<size; j++) {
    if (!(j%32)) await rest();
    for (let i=0; i<size; i++) y[i+j*size] = height((i+.5)*spacing-width/2,(j+.5)*spacing-width/2);
  }
  await mountains(y,pixels,size,spacing,rest);
  const map = new T.DataTexture(pixels,size,size);
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;

  // Footholds darken soft sand. Colonies throw a longer, paler shadow
  // and return light to their surroundings, strongest against a wall.
  function print(x,z,r,shade,sun,cool,warm) {
    const u=(x+width/2)/spacing-.5, v=(z+width/2)/spacing-.5, reach=Math.max(1.5,r/spacing);
    for (let j=Math.max(0,Math.ceil(v-reach)); j<=Math.min(v+reach,size-1); j++) {
      for (let i=Math.max(0,Math.ceil(u-reach)); i<=Math.min(u+reach,size-1); i++) {
        const w=Math.max(0,1-((i-u)**2+(j-v)**2)/(reach*reach))**2, k=4*(i+j*size);
        if (!w) continue;
        pixels[k]=Math.round(pixels[k]*(1-shade*w));
        pixels[k+1]=Math.round(pixels[k+1]*(1-sun*w));
        pixels[k+2]=Math.min(255,pixels[k+2]+Math.round(255*cool*w));
        pixels[k+3]=Math.min(255,pixels[k+3]+Math.round(255*warm*w));
      }
    }
  }
  function shelter(x,z,r,rise,cool=0,warm=0) {
    print(x,z,1.35*r,.69,.31,0,0);
    print(x+.40*rise,z+.45*rise,1.25*r+.48*rise,.18,.62,0,0);
    if (cool || warm) print(x,z,2.1*r+.32*rise,0,0,cool,warm);
  }
  return { map, width, height, shelter };
}

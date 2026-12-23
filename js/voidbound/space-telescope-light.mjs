import { cross, dot, plus, unit } from './model-kit.mjs';
import { towards } from './telescope-pose.mjs';
import { photographSun } from './light-places.mjs';

// Where the light on the space telescope comes from, and how a series of
// exposures covers it. The Sun is that of the Earth in the same picture.
// The camera of this model measures y down and depth towards us.
const [right,up,away]=photographSun;
export const sun=towards([right,-up,-away]);
// Earth stands behind the telescope and cannot reach the backs of the
// mirrors. A soft blue light from the right, on our side of Earth, gives
// them form. It is the photographer's and has no source in the picture.
export const fill=towards([.86,-.50,-.12]);
// The Sun's radius as seen from Earth, in radians. It softens the shadows.
const sunRadius=.0047;
const across=unit(cross(sun,[0,1,0])), upwards=cross(sun,across);

// A parallel view along the light onto the whole telescope, wings included.
const reach=8.75, middle=[0,0,2];
function lightView(direction) {
  const z=unit(direction), x=unit(cross(Math.abs(z[1])>.9 ? [1,0,0] : [0,1,0],z)), y=cross(z,x);
  const rows=[[x,1/reach],[y,1/reach],[z,-1/11]];
  return new Float32Array([0,1,2,3].flatMap(i=>[...rows.map(([axis,k])=>k*(i<3 ? axis[i] : -dot(axis,middle))),i<3 ? 0 : 1]));
}

// Turning by the golden angle spreads points evenly, without clumps.
const golden=2.399963;
function onSphere(i,n) {
  const z=1-2*(i+.5)/n, r=Math.sqrt(1-z*z);
  return [r*Math.cos(golden*i),r*Math.sin(golden*i),z];
}
function inDisc(i,n) {
  const r=Math.sqrt((i+.5)/n);
  return [r*Math.cos(golden*i),r*Math.sin(golden*i)];
}
function radicalInverse(i,base) {
  let digit=1, sum=0;
  for (;i>0;i=Math.floor(i/base)) {
    digit/=base;
    sum+=digit*(i%base);
  }
  return sum;
}
// Bell-shaped, about a third of a pixel wide. Edges stay clean and crisp.
function withinPixel(i) {
  const r=.372*Math.sqrt(-2*Math.log(1-.93*radicalInverse(i+1,2))), a=2*Math.PI*radicalInverse(i+1,3);
  return [r*Math.cos(a),r*Math.sin(a)];
}

/** The light and the offset in pixels of exposure `i` out of `n`. */
export function exposure(i,n) {
  // 7 and 13 share no factor with the 8, 16 or 48 exposures of a picture.
  // Every light is used once, and any first few are already spread out.
  const [a,b]=inDisc(i*7%n,n);
  const sunAt=unit(plus(plus(sun,across,sunRadius*a),upwards,sunRadius*b));
  const skyAt=onSphere(i*13%n,n);
  return {sun:sunAt,sky:skyAt,sunView:lightView(sunAt),skyView:lightView(skyAt),offset:withinPixel(i)};
}

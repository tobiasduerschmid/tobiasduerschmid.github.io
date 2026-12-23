import { mouth, seam } from './young-sophia.mjs';

// What shows between young Sophia's lips: teeth that are fixed to the skull,
// and the dark behind them. The painting shows them through the opening of
// her lips. Behind the lips they go on, so the lips can move over them.
export const oralPart = 4;
// How many pixels of the layer the lips cover above and below their opening,
// how many more it takes above a corner that a smile pulls up, and how far it
// reaches on beyond the corners.
const behind = 14, uphill = 10, beside = 12;

const [first,last] = [mouth[0],mouth.at(-1)];
const middle = (first[0]+last[0])/2, half = (last[0]-first[0])/2;
export function mouthGeometry(compact, put, depthAt) {
  const step = compact ? 3 : 1, rows = compact ? 3 : 6, triangles = [];
  const inner = mouth.filter((_,i) => i%step === 0 || i === mouth.length-1);
  const layer = [[first[0]-beside,...first.slice(1)],...inner,[last[0]+beside,...last.slice(1)]];
  let previous;
  for (const [x,lip,sill] of layer) {
    const depth = depthAt(Math.max(first[0],Math.min(last[0],x)));
    const top = lip-behind-uphill*Math.min(1,((x-middle)/half)**2), bottom = sill+behind;
    const column = Array.from({ length:rows+1 },(_,j) =>
      put(x,top+(bottom-top)*j/rows,depth,oralPart,0,0,lip,sill,0));
    if (previous) for (let j = 1; j <= rows; j++)
      triangles.push(previous[j-1],column[j-1],column[j],previous[j-1],column[j],previous[j]);
    previous = column;
  }
  return triangles;
}

// What the lips do over a point of the teeth: how far the upper and the lower
// one have gone, and how wide the mouth stands open against the painting. The
// lower lip also hangs on the jaw, less so towards the corners. `rest` holds
// their painted heights.
const [centre,...centreLips] = mouth.reduce((a,b) => Math.abs(b[0]-middle) < Math.abs(a[0]-middle) ? b : a);
export const mouthVertex = `
out vec4 lipsNow;
vec3 lipsMove(vec2 rest,float x) {
  float gap=rest.y-rest.x, u=(x-${middle.toFixed(1)})/${half.toFixed(1)};
  float drop=267.*act.jaw*(1.-.65*min(1.,u*u*u*u));
  return vec3(muscles(vec2(x,rest.x),${seam}*gap),muscles(vec2(x,rest.y),${(seam-1).toFixed(2)}*gap).y+drop);
}
vec4 lipsOver(vec2 rest,float x) {
  const vec2 centre=vec2(${centreLips.map(v => v.toFixed(1)).join(',')});
  vec3 here=lipsMove(rest,x), amid=lipsMove(centre,${centre.toFixed(1)});
  return vec4(here,1.+(amid.z-amid.y)/(centre.y-centre.x));
}`;

export const mouthFragment = `
in vec4 lipsNow;
// A lip has a round edge, so it ends softly, most of all in the corners.
float lipEdge(float border) {
  float corner=smoothstep(.8,1.,abs(st.x-${middle.toFixed(1)})/${half.toFixed(1)});
  return smoothstep(0.,mix(1.8,4.,corner),border);
}
// The teeth stay where they are, in the light that they would have without a
// lip. What the painted lip does to them moves with the lip. With the lips as
// painted, the mouth is the painted one. A narrow opening lets less light in.
// The heights of the painted lips are in rest.
vec3 inMouth(vec3 teeth,vec2 rest,vec2 dx,vec2 dy) {
  vec2 size=vec2(textureSize(plate,0)), scale=vec2(1.,-1.)/size, under=st-lipsNow.xy;
  vec3 painted=textureGrad(plate,materialUV(under,0.,size),dx*scale,dy*scale).rgb;
  vec3 bare=textureGrad(plate,materialUV(under,${oralPart}.,size),dx*scale,dy*scale).rgb;
  vec3 light=mix(vec3(.66,.56,.53),vec3(1.),smoothstep(0.,.75,lipsNow.w));
  // Nearly black against nearly black says nothing about a shadow.
  vec3 inside=teeth*light*(painted+.02)/(bare+.02);
  // A lower lip that drops takes its painted edge along. One that rises covers it.
  if (lipsNow.z<=0.) return inside;
  float onLip=smoothstep(rest.y-3.,rest.y-1.,st.y-lipsNow.z);
  return mix(inside,textureGrad(plate,materialUV(st-vec2(0.,lipsNow.z),0.,size),dx*scale,dy*scale).rgb,onLip);
}`;

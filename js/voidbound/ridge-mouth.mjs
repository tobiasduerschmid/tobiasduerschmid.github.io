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

// Where both lips are at this moment, over a point of the teeth. The lower
// one also hangs on the jaw, less so towards the corners.
export const mouthVertex = `
out vec2 lipsNow;
vec2 lipsOver(vec2 rest,float x) {
  float gap=rest.y-rest.x, u=(x-${middle.toFixed(1)})/${half.toFixed(1)};
  float drop=267.*(act.jaw)*(1.-.65*min(1.,u*u*u*u));
  return rest+vec2(muscles(vec2(x,rest.x),${seam}*gap).y,muscles(vec2(x,rest.y),${(seam-1).toFixed(2)}*gap).y+drop);
}`;

// `rest` are the heights of both lips in the painting at this x.
export const mouthFragment = `
in vec2 lipsNow;
// A lip has a round edge, so it ends softly, most of all in the corners.
float lipEdge(float border) {
  float corner=smoothstep(.8,1.,abs(st.x-${middle.toFixed(1)})/${half.toFixed(1)});
  return smoothstep(0.,mix(1.8,4.,corner),border);
}
vec3 inMouth(vec3 painted,float y,vec2 rest) {
  float gap=max(0.,lipsNow.y-lipsNow.x), painting=rest.y-rest.x;
  // Through a narrow gap little light gets in, and what does is red. The
  // upper lip throws its own red shadow on the teeth right below it.
  vec3 light=mix(vec3(.36,.24,.21),vec3(1.),smoothstep(0.,1.,(gap+2.)/(.72*painting+2.)));
  vec3 underLip=mix(vec3(.6,.4,.33),vec3(1.),smoothstep(-.5,5.2,y-lipsNow.x));
  float beyond=max(0.,y-rest.y)/${behind}.;
  return painted*light*underLip*(1.-.5*beyond);
}`;

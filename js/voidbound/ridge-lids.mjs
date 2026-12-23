import { lidShell, growLash } from '../face-engine/lids.mjs';
import { eyes, lids, heightAt, shutTurn, lidRadius, shownAngle, givesWay } from './young-sophia-eyes.mjs';
import { grainScale } from './ridge-lid-skin.mjs';

// Young Sophia's eyes in the close-up. Each lid is a stiff surface that the
// shader turns about the corners of the eye. It takes its rim along, and the
// fringe: the painted lash line with the painted lashes. Lashes drawn one by
// one take over from the fringe when the lid has turned too far for a picture
// of them.
export const eyeParts = { globe:1, lid:11, rim:12, fringe:13, lash:14 };

// Angles behind the lash line, denser where the lid bends and shows first.
const lidRows = [0,.022,.045,.07,.1,.14,.19,.25,.32,.39,.47,.55,.63,.72,.82,.93,1.05,1.18,1.32];
const rimRows = [-1,-.66,-.33,0];
const lineRows = [0,.35,.7,1].map(share => share*shownAngle), brushRows = [.2,.4,.6,.8,1];

// The fringe and the drawn lashes of each eye, far eye first, for places from
// the inner (0) to the outer corner (1) of the eye.
//   brush    how far the fringe reaches from the fold: right, down, forward. It
//            holds everything that was painted in front of the skin of the lid
//   ends     how it closes around the inner and around the outer corner
//   lashes   how many are drawn, and how thick they are. Against the bright
//            skin under her far eye they are finer, or they would stand out
//   hangs    from the root of a lash to its tip when the eye is shut, likewise.
//            In the middle it points ahead, at the outer corner to the side
const fringes = [{
  brush:[[0,5,-3,2],[.15,7,-5,4],[.3,7,-8,6],[.45,2,-11,9],[.55,-4,-14,12],[.65,-10,-13,9],[.75,-13,-10,4],
    [.85,-14,-4,-1],[.95,-13,3,-4],[1,-12,5,-5]],
  ends:[[[-10,3,1],[-3,6,1],[5,3,1],[6,0,1]],[[-13,10,-5],[-13,19,-5],[-4,19,-4],[4,15,-3],[8,9,-2],[10,1,-1],[9,-9,0]]],
  lashes:[66,.66],
  hangs:[[0,.6,1.4,2],[.2,.4,3.4,4],[.45,-1.8,7,6],[.65,-4.8,8.8,5],[.8,-7,8,3],[.92,-7,5.6,1],[1,-5.6,3.6,0]],
},{
  brush:[[0,-5,-4,3],[.1,-5,-9,6],[.25,-4,-13,10],[.42,0,-15,14],[.6,8,-17,15],[.75,11,-15,12],[.9,10,-11,7],[1,8,-5,3]],
  ends:[[[9,4,2],[2,6,2],[-2,7,2],[-5,5,2],[-6,0,2]],[[9,0,3],[9,5,3],[6,8,3],[0,8,3]]],
  lashes:[78,1],
  hangs:[[0,-.8,1.2,2],[.15,-1.2,3.4,4],[.35,.8,7.2,6],[.55,4.8,10.4,6],[.75,9,10.4,5],[.9,10.6,7.6,4],[1,8.6,4.6,3]],
}];
const joints = 6;

const hash = n => { const x = Math.sin(n*12.9898+4.1)*43758.5453; return x-Math.floor(x); };
function between(table, at) {
  const i = Math.max(1,table.findIndex(([t]) => t >= at)), [a,b] = [table[i-1],table[i]];
  return a.slice(1).map((v,k) => v+(b[k+1]-v)*(at-a[0])/(b[0]-a[0]));
}

// The lashes of a shut eye lie on the lower lid in small groups of two to five,
// with gaps between them. Those of one group lean together and cross, and each
// bends its own way, down first and then outwards. None grow in the inner corner.
export function lashesOf(index, share = 1) {
  const { lashes:[most,thickness],hangs } = fringes[index], count = Math.round(most*share);
  const outwards = Math.sign(eyes[index].outer[0]-eyes[index].inner[0]);
  const list = [];
  for (let group = 0; list.length < count; group++) {
    const chance = k => hash(index*131+group*17.9+k), size = 2+Math.floor(4*chance(0));
    const heart = .09+.87*(list.length+size/2+1.2*(chance(1)-.5))/count, lean = .5*(chance(2)-.5), reach = .72+.4*chance(3);
    for (let i = 0; i < size && list.length < count; i++) {
      const vary = k => hash(index*131+list.length*7.3+k), side = (i+.5)/size-.5;
      const across = Math.max(.08,Math.min(.97,heart+.78*side*size/count+.016*(vary(0)-.5)));
      const [dx,dy,dz] = between(hangs,across), length = reach*(.5+.6*vary(1));
      const swing = lean+.55*outwards*side*(1-2.6*vary(2))+.3*(vary(3)-.5), curl = .1+.18*vary(4);
      const tip = [length*(dx+swing*dy),length*(dy-swing*dx),length*dz];
      list.push({ across, tip, bend:[-outwards*curl*Math.abs(tip[1]),curl*Math.abs(tip[0])+.4,0], width:thickness*(.24+.22*vary(5)) });
    }
  }
  return list;
}

// The fringe as columns of points, `shown` 0 on the lash line, 1 on the fold
// and 2 where the brush ends, `across` the place from the inner to the outer
// corner. The columns turn about both corners.
function fringeOf(lid, { brush,ends }) {
  const line = lidShell(lid,lineRows).slice(1,-1);
  const reach = (column,by,across) => [...column.map(row => ({ ...row, across })),...brushRows.map(t =>
    ({ point:column.at(-1).point.map((v,k) => v+t*by[k]), shown:1+t, across }))];
  const around = (column,fan,across) =>
    fan.map(by => reach(column.map(({ shown }) => ({ point:column[0].point, shown })),by,across));
  return [...around(line[0],ends[0],0),
    ...line.map((column,k) => reach(column,between(brush,k/(line.length-1)),k/(line.length-1))),
    ...around(line.at(-1),ends[1],1)];
}

// Adds eyeballs, lids and lashes to the mesh of the actor. `put` takes the
// place in the painting with its depth, the part, two numbers and a
// direction. A lid turns with its true depth. It is shown at the depth of the
// skin that borders on it, which `borderDepth` gives for an x, and its fringe
// at that of the skin it was painted on, which `skinDepth` gives for a place.
export function eyeGeometry(compact, put, borderDepth, skinDepth) {
  const inside = [], fringe = [];
  // Rows go from the last to the first. The edge of a lid is always nearer
  // than what lies folded behind it, so it has to be drawn later.
  const grid = (into,columns) => {
    for (let j = columns[0].length-1; j > 0; j--) for (let k = 1; k < columns.length; k++) {
      const [a,b,c,d] = [columns[k-1][j-1],columns[k][j-1],columns[k][j],columns[k-1][j]];
      into.push(a,b,c,a,c,d);
    }
  };
  for (const { fold,lower,wet,inner,outer } of eyes) {
    // The eyeball reaches a little way under both lids and both corners.
    const across = compact ? 14 : 28, down = 4, spare = .06;
    grid(inside,Array.from({ length:across+1 },(_,k) => {
      const x = inner[0]+(outer[0]-inner[0])*(k/across*(1+2*spare)-spare);
      const top = heightAt(fold,x)-1, bottom = heightAt(lower,x)+2;
      return Array.from({ length:down+1 },(_,j) =>
        put(x,top+(bottom-top)*j/down,borderDepth(x),eyeParts.globe,0,0,heightAt(wet,x),heightAt(lower,x),0));
    }));
  }
  lids(compact ? 20 : 40).forEach((lid,index) => {
    const layer = (into,columns,part,depth) =>
      grid(into,columns.map(column => column.map(({ point,shown,across }) => put(...point,part,shown,depth(...point),across))));
    layer(inside,lidShell(lid,compact ? lidRows.filter((_,i) => i%2 === 0) : lidRows),eyeParts.lid,borderDepth);
    layer(inside,lidShell(lid,rimRows).slice(1,-1),eyeParts.rim,borderDepth);
    layer(fringe,fringeOf(lid,fringes[index]),eyeParts.fringe,skinDepth);
    for (const lash of lashesOf(index,compact ? .5 : 1)) {
      const path = growLash(lid,lash,joints,shutTurn), depth = borderDepth(path[0][0]);
      grid(fringe,path.map((point,j) => {
        const next = path[Math.min(joints,j+1)], last = path[Math.max(0,j-1)];
        const along = next.map((v,k) => v-last[k]), size = Math.hypot(...along);
        // Side and distance from the root share a number. The direction is
        // as long as the lash is wide.
        return [-1,1].map(side => put(...point,eyeParts.lash,side*(1+j/joints),depth,...along.map(v => v/size*lash.width)));
      }));
    }
  });
  return { inside, fringe };
}

const vec3s = list => `vec3[2](${list.map(v => `vec3(${v.map(n => n.toFixed(4)).join(',')})`).join(',')})`;
const frames = lids(8).map(({ frame }) => frame);
const middle = (eyes[0].inner[0]+eyes[1].inner[0])/2;

export const lidVertex = `
uniform vec2 lidTurn;    // radians that each upper lid has turned, far eye first
const float shutTurn = ${shutTurn.toFixed(5)};
const vec3 lidCorner[2] = ${vec3s(frames.map(({ inner }) => inner))};
const vec3 lidAxis[2] = ${vec3s(frames.map(({ axis }) => axis))};
const float lidSpan[2] = float[2](${eyes.map(({ inner,outer }) => (outer[0]-inner[0]).toFixed(2)).join(',')});
const vec4 givesWay[2] = vec4[2](${givesWay.map(share => `vec4(${share.join(',')})`).join(',')});
out vec2 covered;        // where a point of the lid lies when the eye is shut
flat out float closing;  // 0 with an open eye, 1 with a shut one
flat out float meeting;  // 0 until the lids nearly touch, 1 when they do
int eyeAt(float x) { return x<${middle.toFixed(1)} ? 0 : 1; }
vec3 turnLid(vec3 p,int eye,float angle) {
  float at=clamp((p.x-lidCorner[eye].x)/lidSpan[eye],0.,1.);
  angle*=dot(givesWay[eye],vec4(1.,at,at*at,1./(1.+40.*at*(1.-at))));
  return lidCorner[eye]+turnAbout(lidAxis[eye],angle)*(p-lidCorner[eye]);
}
uniform vec3 lowerLid;   // rise at the far and the near eye, slide
// The lids meet the higher the more the lower one has risen.
float lidsMeet(int eye) {
  return smoothstep(.97,1.,lidTurn[eye]/(shutTurn+lowerLid[eye]/${lidRadius}.));
}
// The lower lid has a soft edge. A shut lid ends below it, or the eye would
// show in between.
vec3 underLap() {
  return vec3(0.,control.x==${eyeParts.lid}. && control.y==0. ? 1.6*meeting : 0.,0.);
}
// What the skin under an eye does. The lower lid rises a little in a blink
// and slides towards the nose. The skin above the eye and the brow stay.
vec2 lowerLidMove(float pull) {
  int eye=eyeAt(st.x);
  float along=(st.x-lidCorner[eye].x)/lidSpan[eye];
  float arch=max(0.,1.-(2.*along-1.)*(2.*along-1.));
  float slide=smoothstep(0.,.5,along)*(1.-smoothstep(.55,1.,along));
  return pull*pull*(3.-2.*pull)*vec2(-sign(lidSpan[eye])*lowerLid.z*slide,-lowerLid[eye]*arch);
}`;

// Needs the pixel pitch of the strands. `ahead` is a point further along.
export const lashVertex = `
out vec3 lash;           // side, distance from the root, coverage
void lashRibbon(vec4 ahead) {
  const vec2 lens=vec2(836.,-470.5);
  float along=abs(control.y)-1., side=sign(control.y);
  float width=length(localPoint)*mix(1.2,.16,along)*closeLens()/gl_Position.w;
  vec2 heading=(ahead.xy/ahead.w-gl_Position.xy/gl_Position.w)*lens;
  vec2 across=normalize(vec2(-heading.y,heading.x)+1e-5);
  // The painting is a little soft. Its companions must not look sharper.
  float drawn=max(width+1.,1.8*pitch);
  gl_Position.xy+=.5*drawn*side*across/lens*gl_Position.w;
  lash=vec3(side,along,handOver(closing)*min(.92,2.3*width/drawn));
}`;

// How far the drawn lashes have taken over from the painted ones.
export const lashHandOver = `
float handOver(float closing) { return smoothstep(.3,.6,closing); }`;

export const lidFragment = `
in vec2 covered;
in vec3 lash;
flat in float closing;
flat in float meeting;
// The light on a lid belongs to its place on the face, and so do its colours.
// They are those of the skin around it. Only the grain moves with the lid.
vec3 lidGrain(vec3 rgb,vec2 dx,vec2 dy) {
  vec2 size=vec2(textureSize(plate,0)), scale=vec2(1.,-1.)/size;
  vec3 moved=textureGrad(plate,grainUV(covered,size),dx*scale,dy*scale).rgb;
  return rgb+(moved-textureGrad(plate,grainUV(st,size),dx*scale,dy*scale).rgb)/${grainScale.toFixed(1)};
}
// The lid throws its shadow on the eye. The painting holds that of the open
// lid. The edges are the heights of its rim and of the lower lid there.
float lidShade(float y,vec2 edges) {
  float drop=(sin(.82)-sin(.82-.785*closing))/(sin(.82)-sin(.035));
  float rim=mix(edges.x,edges.y,drop);
  return mix(1.,.42+.58*smoothstep(-1.,8.,y-rim),smoothstep(0.,.2,closing));
}
// The painted lashes give way from their tips to the roots. A shut lid shows
// less of the lash line itself, and none in the inner corner, where no lashes
// grow. Two hairs that end in the lash line of her near eye stay behind.
float fringeCover(float shown,float across) {
  float gone=handOver(closing);
  float line=1.-smoothstep(mix(2.2,.2,gone),mix(2.7,1.,gone),shown);
  float hairs=spot((st-vec2(983.5,234.5))/vec2(6.,4.6))*step(1.,shown);
  return line*mix(1.,smoothstep(0.,.2,across),gone)*(1.-min(1.,1.6*hairs)*smoothstep(.06,.12,closing));
}
vec4 lashColour() {
  float cover=lash.z*(1.-smoothstep(0.,1.,abs(lash.x)))*(1.-smoothstep(.5,1.,lash.y));
  vec3 tint=mix(vec3(.14,.09,.075),vec3(.24,.17,.155),lash.y);
  return vec4(tint,cover);
}`;

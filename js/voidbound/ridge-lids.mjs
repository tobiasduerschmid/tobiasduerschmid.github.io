import { lidShell, growLash } from '../face-engine/lids.mjs';
import { eyes, lids, heightAt, shutTurn, shownAngle, lidRadius } from './young-sophia-eyes.mjs';
import { coveredAreas } from './ridge-lid-skin.mjs';

// Young Sophia's eyes in the close-up: eyeball, upper lids and lashes. Each
// lid is a stiff surface that the shader turns about the corners of the eye.
export const eyeParts = { globe:1, lid:11, lash:12, fill:13 };

// Angles behind the lash line, denser where the lid bends and shows first.
const rows = [-1,-.66,-.33,0,.022,.045,.07,.1,.14,.19,.25,.32,.39,.47,.55,.63,.72,.82,.93,1.05,1.18,1.32];

// Her lashes. `painted` are the ones that stand free in the painting: root,
// tip and thickness. The others fill the row between them. `lean` says where
// the tip of a lash lies from its root, for places from the inner (0) to the
// outer corner (1), and `out` how far it stands out towards the viewer. In
// the middle a lash points ahead, at the outer corner to the side.
const fringes = [{
  painted:[[[840.2,229.4],[839.1,222],.8],[[835.4,230.4],[834.3,225.4],.7],[[833.6,231],[827.9,220.4],1.25],
    [[831,232.4],[825.4,227.2],1.1],[[828.4,234],[822.6,228.6],.5],[[826.6,235.4],[819.8,230],1],
    [[825,236.8],[817.4,231.8],.6],[[823.4,238.6],[815.4,234.6],1.1],[[821.8,240.4],[813.8,238.2],.65],
    [[820.2,242.6],[813,241.4],.45],[[819.2,244.4],[812.2,243.8],.95],[[818,246.6],[811.4,247],.5],
    [[817,248.6],[810.6,250.4],.8],[[816,251],[809,254.9],.95],[[815,254],[808.6,258.6],.7],
    [[814,257],[807.8,261.8],.8],[[812.8,260],[806.6,266],1]],
  lean:[[0,1,-1.5],[.2,.8,-2.6],[.42,-.2,-3.8],[.55,-2.4,-6],[.7,-5.4,-5.4],[.82,-7,-2],[.92,-7,2.4],[1,-6.4,5]],
  out:[[0,4],[.25,8],[.5,14],[.65,11],[.8,3],[.92,-3],[1,-5]],
  fill:44,
},{
  painted:[[[993.6,240],[993.4,228.6],1.05],[[997.4,240],[997.9,228.8],.95],[[1005.2,240.4],[1011.8,230.8],.9],
    [[1020.8,247],[1028.4,235.8],.42]],
  lean:[[0,-2,-1.5],[.15,-2.6,-4],[.3,-2,-7],[.42,-.4,-8.4],[.55,3,-8.6],[.7,6.4,-8],[.85,8.4,-5.4],[1,8.8,-1]],
  out:[[0,5],[.2,12],[.42,18],[.6,18],[.75,14],[.9,7],[1,3]],
  fill:50,
}];
const joints = 6;

const hash = n => { const x = Math.sin(n*12.9898+4.1)*43758.5453; return x-Math.floor(x); };
function between(table, at) {
  const i = Math.max(1,table.findIndex(([t]) => t >= at)), [a,b] = [table[i-1],table[i]];
  return a.slice(1).map((v,k) => v+(b[k+1]-v)*(at-a[0])/(b[0]-a[0]));
}

// The place on a traced line that lies closest to a point.
function placeOn(line, [x,y]) {
  let walked = 0, best = Infinity, place = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax,ay] = line[i-1], dx = line[i][0]-ax, dy = line[i][1]-ay, size = Math.hypot(dx,dy);
    const t = Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(size*size))), away = Math.hypot(x-ax-t*dx,y-ay-t*dy);
    if (away < best) { best = away; place = walked+t*size; }
    walked += size;
  }
  return place/walked;
}

// Lashes stand in small tufts whose tips lean towards each other.
const tuft = 3;
export function lashesOf(index, share = 1) {
  const { painted,lean,out,fill } = fringes[index];
  const own = painted.map(([root,tip,width]) => {
    const at = placeOn(eyes[index].roots,root);
    return { at, tip:[...tip.map((v,k) => v-root[k]),...between(out,at)], width, part:eyeParts.lash };
  });
  const count = Math.round(fill*share);
  const others = Array.from({ length:count },(_,i) => {
    const vary = k => hash(index*131+i*7.3+k), at = .03+.95*(i+.8*vary(0))/count;
    const heart = .03+.95*(tuft*Math.floor(i/tuft)+.5*tuft)/count;
    const [dx,dy] = between(lean,at), size = .5+.55*vary(1), swing = .34*(vary(2)-.5);
    const gather = (heart-at)*(eyes[index].outer[0]-eyes[index].inner[0])*(.35+.5*vary(4));
    return { at, tip:[size*(dx-swing*dy)+gather,size*(dy+swing*dx),size*between(out,at)[0]],
      width:.5+.3*vary(3), part:eyeParts.fill };
  });
  return own.concat(others);
}

// Adds eyeballs, lids and lashes to the mesh of the actor. `put` takes the
// place in the painting with its depth, the part, two numbers and a
// direction. A lid turns with its true depth. It is shown at the depth of the
// skin that borders on it, which `borderDepth` gives for an x.
export function eyeGeometry(compact, put, borderDepth) {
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
      const top = heightAt(fold,x)-1, bottom = heightAt(lower,x)+3;
      return Array.from({ length:down+1 },(_,j) =>
        put(x,top+(bottom-top)*j/down,borderDepth(x),eyeParts.globe,0,0,heightAt(wet,x),heightAt(lower,x),0));
    }));
  }
  lids(compact ? 20 : 40).forEach((lid,index) => {
    grid(inside,lidShell(lid,compact ? rows.filter((_,i) => i%2 === 1 || i < 2) : rows)
      .map(column => column.map(({ point,normal,shown }) => put(...point,eyeParts.lid,shown,borderDepth(point[0]),...normal))));
    for (const lash of lashesOf(index,compact ? .5 : 1)) {
      const path = growLash(lid,lash,joints), depth = borderDepth(path[0][0]);
      grid(fringe,path.map((point,j) => {
        const next = path[Math.min(joints,j+1)], last = path[Math.max(0,j-1)];
        const along = next.map((v,k) => v-last[k]), size = Math.hypot(...along);
        // Side and distance from the root share a number. The direction is
        // as long as the lash is wide.
        return [-1,1].map(side => put(...point,lash.part,side*(1+j/joints),depth,...along.map(v => v/size*lash.width)));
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
out vec2 covered;        // where the painting would show a point of the shut lid
flat out float closing;  // 0 with an open eye, 1 when the lids meet
int eyeAt(float x) { return x<${middle.toFixed(1)} ? 0 : 1; }
vec3 turnLid(vec3 p,int eye,float angle) {
  return lidCorner[eye]+turnAbout(lidAxis[eye],angle)*(p-lidCorner[eye]);
}
// What the skin around an eye does while the lids close. The fold comes
// down a little and flattens. The lower lid rises a little and slides
// towards the nose. The brow and the cheek stay.
uniform vec3 lowerLid;   // rise at the far and the near eye, slide
vec2 lidDrag(float pull) {
  int eye=eyeAt(st.x);
  float along=(st.x-lidCorner[eye].x)/lidSpan[eye];
  float arch=max(0.,1.-(2.*along-1.)*(2.*along-1.));
  float reach=pull*pull*(3.-2.*abs(pull));
  if (pull>0.) return vec2(0.,3.2*reach*closing*sqrt(arch));
  float slide=smoothstep(0.,.5,along)*(1.-.62*smoothstep(.55,1.05,along));
  return reach*vec2(-sign(lidSpan[eye])*lowerLid.z*slide,-lowerLid[eye]*arch);
}`;

// Needs the pixel pitch of the strands. `ahead` is a point further along.
export const lashVertex = `
out vec3 lash;           // side, distance from the root, coverage
void lashRibbon(vec4 ahead) {
  const vec2 lens=vec2(836.,-470.5);
  float along=abs(control.y)-1., side=sign(control.y);
  float width=length(localPoint)*mix(1.15,.3,along)*closeLens()/gl_Position.w;
  vec2 heading=(ahead.xy/ahead.w-gl_Position.xy/gl_Position.w)*lens;
  vec2 across=normalize(vec2(-heading.y,heading.x)+1e-5);
  // The painting is a little soft. Its companions must not look sharper.
  float drawn=max(width+1.1,1.8*pitch);
  gl_Position.xy+=.5*drawn*side*across/lens*gl_Position.w;
  // The open eye shows few of her lashes one by one. The rest lie in the
  // brown line of the painting until the lid brings them forward.
  float seen=part==${eyeParts.fill}. ? mix(.25,1.,smoothstep(.1,.7,closing)) : 1.;
  lash=vec3(side,along,seen*min(1.,1.7*width/drawn));
}`;

export const lidFragment = `
// Inner and outer corner of each eye.
const vec4 lidEnds[2] = vec4[2](${eyes.map(({ inner,outer }) =>
    `vec4(${[...inner.slice(0,2),...outer.slice(0,2)].map(n => n.toFixed(2)).join(',')})`).join(',')});
// The covered eyes in the atlas: their first and their last pixel.
const vec4 coveredTile[2] = vec4[2](${coveredAreas.map(([x,y,width,height]) =>
    `vec4(${[x,y,x+width,y+height].map(n => n.toFixed(1)).join(',')})`).join(',')});
in vec2 covered;
in vec3 lash;
flat in float closing;
// Tiles lie beside each other in the atlas. A point of the painting next to
// this one may come from another tile, so the footprint has to come from here.
vec3 atlas(vec2 at,float tile) {
  vec2 size=vec2(textureSize(plate,0));
  vec2 scale=vec2(1.,-1.)/size;
  return textureGrad(plate,materialUV(at,tile,size),dFdx(at)*scale,dFdy(at)*scale).rgb;
}
// The rim and the lash line come from the painting. Behind them the lid
// brings out skin that was folded away in the shadow of the fold.
vec3 lidColour(float shown) {
  vec3 painted=atlas(st,0.), skin=atlas(covered,${eyeParts.lid}.);
  float below=(1.-shown)*${(shownAngle*lidRadius).toFixed(3)}+closing*${(-shutTurn*lidRadius).toFixed(3)};
  float overhang=exp(-max(0.,below)/5.)*(1.-smoothstep(.25,1.,closing));
  skin*=1.-.3*overhang;
  float line=1.-smoothstep(mix(1.,.2,smoothstep(0.,.4,closing)),mix(1.7,1.2,closing),shown);
  // At the outer corner of the shut far eye the rim would look like a wing.
  float wing=st.x<${middle.toFixed(1)} ? (1.-smoothstep(812.,824.,st.x))*smoothstep(.5,1.,closing) : 0.;
  return mix(skin,painted,(shown<0. ? 1. : line*mix(1.,.6,closing))*(1.-.75*wing));
}
// The lid throws its shadow on the eye. The painting holds that of the open
// lid. The edges are the heights of its rim and of the lower lid there.
float lidShade(float y,vec2 edges) {
  float drop=(sin(.82)-sin(.82-.785*closing))/(sin(.82)-sin(.035));
  float rim=mix(edges.x,edges.y,drop);
  return mix(1.,.42+.58*smoothstep(-1.,8.,y-rim),smoothstep(0.,.2,closing));
}
// Skin between brow and fold, some pixels above the fold. Her lashes are no
// longer painted on it, and its border melts into the lid that comes out
// from under it.
vec4 underBrow(vec4 painted,float above) {
  int eye=st.x<${middle.toFixed(1)} ? 0 : 1;
  vec4 tile=coveredTile[eye];
  vec2 border=min(st-tile.xy,tile.zw-st);
  float inside=smoothstep(0.,5.,min(border.x,border.y));
  float brown=(1.-smoothstep(1.2,3.4,above))*(1.-smoothstep(0.,.22,closing));
  vec3 bare=atlas(st,${eyeParts.lid}.);
  float along=(st.x-lidEnds[eye].x)/(lidEnds[eye].z-lidEnds[eye].x);
  // Beside the corners the painting takes over again at their height.
  float corner=mix(lidEnds[eye].y,lidEnds[eye].w,step(.5,along));
  inside*=mix(smoothstep(0.,9.,corner-st.y),1.,smoothstep(0.,.1,min(along,1.-along)));
  float melt=mix(.5,10.,closing)*mix(.3,1.,smoothstep(0.,.2,min(along,1.-along)));
  return vec4(mix(painted.rgb,bare,inside*(1.-brown)),smoothstep(0.,melt,above));
}
// Outside the corner of her far eye the last lashes were painted as one
// brown wedge. As the lid takes them along, the skin on both sides closes in.
vec3 besideCorner(vec3 painted) {
  if (closing<.1 || st.x>826. || st.y<262. || st.y>292.) return painted;
  vec2 d=st-vec2(809.4,272.);
  vec2 local=vec2(dot(d,vec2(.93,.37)),dot(d,vec2(-.37,.93)));
  float wedge=spot(local/vec2(5.5,11.))*smoothstep(262.,267.,st.y);
  vec3 skin=mix(atlas(st+vec2(6.5,2.6),0.),atlas(st-vec2(2.8,1.1),0.),.4);
  return mix(painted,skin,min(1.,1.3*wedge)*smoothstep(.2,.9,closing));
}
vec4 lashColour() {
  float cover=lash.z*(1.-smoothstep(0.,1.,abs(lash.x)))*(1.-smoothstep(.72,1.,lash.y));
  vec3 tint=mix(vec3(.17,.105,.09),vec3(.2,.165,.18),lash.y);
  return vec4(tint,cover);
}`;

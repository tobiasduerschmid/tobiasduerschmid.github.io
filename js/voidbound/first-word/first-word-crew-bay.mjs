// The shuttle bay, seen out of the hatch of a pod. A path tracer has calculated it in layers (live/tools/hangar), each for a light of its own; this puts them together for one moment: how strong each light is, at which
// distance the lens is sharp, where the camera stands, and how far the door has slid. Of each layer only the part is kept, sent and drawn in which there is something.
import { parts } from './first-word-crew-bay-parts.mjs';

const address = name => new URL(`../../../assets/voidbound/film/first-word-hatch-${name}.webp`, import.meta.url).href;
const pictures = Object.fromEntries(Object.keys(parts).map(name => [name, address(name)]));

// The camera of the calculated pictures: a lens of 24 mm, in metres, x to the right, y away from us, z up. And the face of the door: a corner of its picture, the way it slides, the way out of it, and how large the picture is.
const focal = 1280/1920;
export const door = { corner:[1.04-2.4, 3.57-1.2, .45-1.95], along:[.94868, -.31623], out:[.31623, .94868], face:-.03, low:-.04, high:2.24, wide:2.24*16/9, middle:2.36/2, open:2.108, shut:-.075 };
/** The wide lens is open: how large the disc of a point gets, as a share of the width of the picture. Close to the distance at which it is sharp nobody sees one. */
const opens = .0265, unseen = .0021;
export const blurOf = (far, sharp) => Math.max(0, opens*Math.abs(1/far-1/sharp)-unseen);
/** How far the sign on the door is from the camera while the edge of the door stands at SLID. */
export const signAway = (slid, [, ahead]) => door.corner[1]+door.along[1]*(slid+.27)+door.out[1]*door.face-ahead;

const vertex = `#version 300 es
out vec2 uv;
uniform vec4 region; // where on the screen the layer can be: left, low, right, high
void main() { uv=mix(region.xy,region.zw,vec2(gl_VertexID%2,gl_VertexID/2)); gl_Position=vec4(uv*2.-1.,0.,1.); }`;
const shader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D one, two;
uniform vec4 oneLies, twoLies; // which part of the layer each picture is: left, low, right, high
uniform vec4 share;   // how strong the light of each picture is, how much of the layer there is, and 1 where the two are the same thing at two moments instead of in two lights
uniform vec3 eye;     // how far the camera has moved, in metres
uniform float away;   // how far away the layer is; the door is a plane of its own
uniform vec3 turned;  // the point about which the layer is turned, on its picture, and how far, in radians
uniform vec2 slid;    // 1 for the door, and where its edge stands
uniform float sharp;  // the distance at which the lens is sharp. The door runs away from us at an angle, so each part of it is as sharp as its own distance allows
uniform vec2 reach;   // the light on the door gets weaker from here to there, in metres from its edge. Its border leans, so what is higher gets dark first
uniform float adds;   // 1 for light that only comes on top of what is there
uniform vec3 tint;    // what colour its light gets
uniform float blur;   // how far out of focus it is, as a share of the width of the picture
uniform float wide;   // of the picture in pixels
// The light of one picture at a place of the layer. COVERS is how much of the layer one pixel of the screen covers there.
vec4 lightOf(sampler2D picture,vec4 lies,vec2 at,vec2 covers) {
  vec2 size=vec2(textureSize(picture,0))/(lies.zw-lies.xy);
  vec4 a=textureLod(picture,(at-lies.xy)/(lies.zw-lies.xy),log2(max(covers.x*size.x,covers.y*size.y)));
  vec3 p=a.rgb*a.rgb;
  return vec4(p/(1.-min(p,.996))*a.a,a.a);
}
// A picture keeps its light in 256 steps. Where the light gets stronger than it was calculated one would see the faintest of them as blocks, so there they stay dark.
vec3 times(vec3 light,float strength) { return light*light/(light+4e-4*clamp(strength-1.,0.,1.)+1e-9)*strength; }
// Both lights together. A picture whose light is off is not even read.
vec4 lit(vec2 at,vec2 covers) {
  bool both=share.w > .5;
  vec4 a=vec4(0.), b=vec4(0.);
  if (both ? share.x > 0. : share.x > 0. || share.y <= 0.) a=lightOf(one,oneLies,at,covers);
  if (both ? share.x < 1. : share.y > 0.) b=lightOf(two,twoLies,at,covers);
  return vec4(times(a.rgb,share.x)+times(b.rgb,share.y),both ? mix(b.a,a.a,share.x) : max(a.a,b.a));
}
void main() {
  vec2 p=vec2(uv.x-.5,(uv.y-.5)*.5625)/${focal.toFixed(6)}, at;
  float haze=blur, reaches=1.;
  if (slid.x > .5) {
    // The ray of this pixel meets the plane of the door.
    vec3 ray=vec3(p.x,1.,p.y), corner=vec3(${door.corner.map(v => v.toFixed(4)).join(',')})-eye;
    vec2 out_=vec2(${door.out.join(',')});
    float t=(dot(corner.xy,out_)+${door.face.toFixed(3)})/dot(ray.xy,out_);
    vec3 hit=ray*t-corner;
    float fromEdge=dot(hit.xy,vec2(${door.along.join(',')}))-slid.y;
    haze=max(0.,${opens}*abs(1./t-1./sharp)-${unseen});
    reaches=1.-smoothstep(reach.x,reach.y,fromEdge+.38*max(0.,hit.z-1.40));
    at=vec2((fromEdge-${door.middle.toFixed(3)})/${door.wide.toFixed(4)}+.5,(hit.z-(${door.low.toFixed(3)}))/${door.high.toFixed(3)});
  } else {
    at=vec2(.5)+((p*(away-eye.y)+eye.xz)/away)*${focal.toFixed(6)}/vec2(1.,.5625);
    vec2 arm=(at-turned.xy)*vec2(1.,.5625);
    float c=cos(turned.z), s=sin(turned.z);
    at=turned.xy+vec2(c*arm.x+s*arm.y,c*arm.y-s*arm.x)/vec2(1.,.5625);
  }
  vec2 dx=dFdx(at), dy=dFdy(at), side=dx*wide*haze*.55, up=dy*wide*haze*.55;
  vec2 covers=max(abs(dx),abs(dy))*max(1.,haze*wide);
  vec4 seen=lit(at,covers);
  if (haze > .0008) seen=(seen+lit(at+side+.4*up,covers)+lit(at-.4*side+up,covers)+lit(at-side-.4*up,covers)+lit(at+.4*side-up,covers)
    +lit(at+1.5*side-1.1*up,covers)+lit(at+1.1*side+1.5*up,covers)+lit(at-1.5*side+1.1*up,covers)+lit(at-1.1*side-1.5*up,covers))/9.;
  float solid=max(seen.a,1e-4);
  // The film: bright light runs into white slowly.
  vec3 x=seen.rgb/solid*tint*1.4*reaches; x=x*(1.+x/9.)/(1.+x);
  x=mix(12.92*x,1.055*pow(max(x,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,x));
  color=vec4(x*seen.a,seen.a*(1.-adds))*share.z;
}`;

// Where a place AT of a layer stands on the screen, both as shares of the picture from its lower left corner. This is the shader's way backwards.
const tall = .5625;
function onScreen([x, y], { away, eye:[right, ahead, up], turned:[px, py, angle], slid }) {
  if (slid === undefined) {
    const u = x-px, v = (y-py)*tall, c = Math.cos(angle), s = Math.sin(angle), at = [px+c*u-s*v, py+(s*u+c*v)/tall];
    return [.5+((at[0]-.5)*away-right*focal)/(away-ahead), .5+((at[1]-.5)*away-up*focal/tall)/(away-ahead)];
  }
  const far = (x-.5)*door.wide+slid+door.middle, [X, Y] = [0, 1].map(i => door.corner[i]+door.along[i]*far+door.out[i]*door.face-[right, ahead][i]), Z = door.corner[2]+y*door.high+door.low-up;
  return [.5+focal*X/Y, .5+focal*Z/Y/tall];
}
/** The rectangle of the screen outside of which nothing of a layer can be, not even its blurred edge. */
function regionOf(names, how) {
  const all = names.flatMap(name => { const [x0, y0, x1, y1] = parts[name]; return [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(at => onScreen(at, how)); }), rim = .003+how.blur;
  return [0, 1].map(i => Math.max(0, Math.min(...all.map(at => at[i]))-rim*(i ? 1/tall : 1))).concat([0, 1].map(i => Math.min(1, Math.max(...all.map(at => at[i]))+rim*(i ? 1/tall : 1))));
}
/** The edge and the window of the door, on its picture, and how far to the right one sees through the hatch. */
const pane = { edge:.193, left:.614, right:.703, middle:.67 }, hatchEnds = .85;
/** Where one sees the bay while the door stands at SLID and is out of focus by BLUR, as shares of the width of the screen: through the hatch up to HATCH, the edge of the door, and through the window of the door from WINDOW[0] to WINDOW[1], once that is before the hatch. */
export function bayBehind(slid, eye, blur) {
  const how = { away:1, eye, turned:[0, 0, 0], slid }, at = x => onScreen([x, pane.middle], how)[0], rim = .012+2.5*blur;
  return { hatch:Math.min(1, at(pane.edge)+rim), window:at(pane.left) < hatchEnds ? [at(pane.left)-rim, Math.min(1, at(pane.right)+rim)] : undefined };
}

const uniforms = ['one', 'two', 'oneLies', 'twoLies', 'region', 'share', 'eye', 'away', 'turned', 'slid', 'sharp', 'reach', 'adds', 'tint', 'blur', 'wide'];
export function createBay(gl, compile) {
  const pass = compile(gl, shader, vertex);
  let linked = !pass.settled, empty, at;
  pass.settled?.then(() => { linked = true; });
  return {
    pictures:Object.values(pictures),
    advance() {
      if (!linked) return false;
      empty ??= gl.createVertexArray();
      at ??= Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(pass.program, name)]));
      return true;
    },
    /** LAYERS from the farthest to the nearest: { of:[picture, another one], strong:[of each], seen, away, blur, slid, turned, moved, reach, adds, tint, instead, begins, ends }. A picture is one of `parts`. From BEGINS to ENDS the layer can be seen, as shares of the width of the screen. MOVED is how far it has travelled from where it was calculated, [right, ahead, up] in metres, and REACH and ADDS are for light on the door, see the shader. TURNED is [x, y, by how many radians to the left], the point as a share of the picture from its lower left corner. EYE is how far the camera has moved, in metres, and SHARP at which distance its lens is sharp. */
    draw(seconds, textures, { layers, eye:from = [0, 0, 0], sharp = 1 }) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(pass.program);
      gl.bindVertexArray(empty);
      gl.uniform1i(at.one, 0);
      gl.uniform1i(at.two, 1);
      gl.uniform1f(at.wide, gl.getParameter(gl.VIEWPORT)[2]);
      gl.uniform1f(at.sharp, sharp);
      for (const { of:[one, two = one], strong:[a = 1, b = two === one ? 0 : 1] = [], seen = 1, away = 1, blur = 0, slid, turned = [0, 0, 0], moved = [0, 0, 0], reach = [90, 91], adds = false, tint = [1, 1, 1], instead = false, begins = 0, ends = 1 } of layers) {
        if (seen <= 0) continue;
        // Something that travels to the left looks as if the camera had moved to the right.
        const eye = from.map((v, i) => v-moved[i]);
        const region = regionOf([one, two], { away, eye, turned, slid, blur });
        region[0] = Math.max(region[0], begins);
        region[2] = Math.min(region[2], ends);
        if (region[2] <= region[0] || region[3] <= region[1]) continue;
        gl.uniform4f(at.region, ...region);
        gl.uniform4f(at.oneLies, ...parts[one]);
        gl.uniform4f(at.twoLies, ...parts[two]);
        [one, two].forEach((name, unit) => { gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D, textures.get(pictures[name])); });
        gl.uniform4f(at.share, a, b, seen, instead ? 1 : 0);
        gl.uniform3f(at.eye, ...eye);
        gl.uniform2f(at.reach, ...reach);
        gl.uniform1f(at.adds, adds ? 1 : 0);
        gl.uniform3f(at.tint, ...tint);
        gl.uniform1f(at.away, away);
        gl.uniform3f(at.turned, ...turned);
        gl.uniform2f(at.slid, slid === undefined ? 0 : 1, slid ?? 0);
        gl.uniform1f(at.blur, blur);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
    },
    release() {
      gl.deleteProgram(pass.program);
      if (empty) gl.deleteVertexArray(empty);
      empty = at = undefined;
    },
  };
}

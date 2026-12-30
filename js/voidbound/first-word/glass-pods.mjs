// The two pods as they come down beside the place and stand there, with the dust that their jets drive away, drawn over the ground, whoever has painted that: from far away it is the painter of the library, and near by the glass archive. So a pod looks the
// same on both sides of that change. It is the machine that stands in the hangar, see library-valley-pods.mjs. There is no air: the dust flies in flat sheets, each grain for itself, and falls back at once. Where it is gone the ground is of dark glass, and
// the pods and their lamps stand in it once more, upside down.
import { createLayer, createPens } from './glass-sheets.mjs';
import { developing } from './library-valley-light.mjs';
import { podModel } from './library-valley-pods.mjs';

const near = .25, far = 3000;
/** The dust flies in so many sheets, one steeper and slower than the other, and each is a flat funnel of so many rings and segments. */
const sheets = 3, rings = 9, segments = 60;
/** So far away from a pod the last dust falls back, in metres. */
const reach = 34;

const camera = `
uniform mat3 look; // our ways right, up and ahead
uniform vec3 eye;
uniform vec4 lens;
vec4 clipped(vec3 place) { vec3 v=(place-eye)*look; return vec4(v.xy*lens.xy,(v.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),v.z); }`;
/** What the jet of a pod does to the ground. JET is where the pod comes down, and when its jet begins and stops to move dust, and NOW the time, all in seconds after the shot begins. */
const jets = `
uniform vec4 jet;
uniform float now;
uint mixed(uvec2 v) { uint h=v.x*1597334677u+v.y*3812015801u; h^=h >> 16; h*=2246822519u; h^=h >> 13; h*=3266489917u; return h^(h >> 16); }
float chance(ivec2 n) { return float(mixed(uvec2(n+4096))&65535u)/65535.; }
// Around the pod the noise has to meet itself again, after so MANY cells.
float around(vec2 q,int many) { vec2 n=floor(q), f=q-n; f*=f*(3.-2.*f); int a=int(n.x)%many, b=(a+1)%many, y=int(n.y); return mix(mix(chance(ivec2(a,y)),chance(ivec2(b,y)),f.x),mix(chance(ivec2(a,y+1)),chance(ivec2(b,y+1)),f.x),f.y); }
float turnOf(vec2 d) { return fract(atan(d.y,d.x)/6.2831853+1.); }
// How bare the ground is at a place that lies D from the middle of the pod. The border is torn in long rays.
float bareAt(vec2 d) {
  float turn=turnOf(d), r=length(d), grows=7.6*smoothstep(jet.z+.15,jet.w-.1,now), ray=.55*around(vec2(turn*26.,3.),26)+.45*around(vec2(turn*88.,7.),88);
  return smoothstep(-.25,2.1,grows*(.74+.42*ray)-r)*(1.-.35*smoothstep(.62,.9,around(vec2(turn*88.,r*1.3),88)));
}`;
const light = `
uniform vec4 lamps[2]; // where they are, and how much of their light there is
const vec3 white=vec3(.86,.94,1.)*5.5;
vec3 nightOn(vec3 n) { return vec3(.0576,.153,.274)*(.60+.40*n.y); }`;

const podVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position; // in metres: to the right, ahead, and up from the ground on which it stands
layout(location=1) in vec4 normal_;
layout(location=2) in vec2 uv_;
uniform mat3 axes;
uniform vec3 at;
uniform float upright;               // -1 for what stands in the glass
${camera}
out vec3 place, aboard, normal, own;
out vec2 uv;
void main() {
  aboard=position; own=normal_.xyz; uv=uv_; place=at+axes*position.xzy; normal=axes*normal_.xzy; place.y*=upright; normal.y*=upright;
  gl_Position=clipped(place);
}`;
const podFragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 place, aboard, normal, own;
in vec2 uv;
out vec4 color;
uniform vec3 eye;
uniform float upright;
uniform float shining; // how much of the light of its lamp there is
uniform sampler2D colour, roughness, metal, shine;
${developing}
${jets}
${light}
// A lamp of its hull at Q, in metres: what it gives to a place whose surface looks to N, both told as the model is.
float ownLamp(vec3 q,vec3 n) { vec3 d=q-aboard; float far_=dot(d,d)+.12; return max(0.,dot(n,d)/sqrt(far_)+.06)/far_; }
void main() {
  vec3 n=normalize(normal), told=normalize(own), to=normalize(eye-place), albedo=texture(colour,uv).rgb, shines=texture(shine,uv).rgb, r=reflect(-to,n);
  float rough=texture(roughness,uv).r, bare=texture(metal,uv).r;
  // Deep in the bells of the engines it is dark.
  float axis=length(vec2(abs(aboard.x)-.85,aboard.z-1.176)), open_=1.-.88*smoothstep(.56,.38,axis)*step(aboard.y,-2.4);
  vec3 up=vec3(1.,upright,1.), mirrors=mix(vec3(.04),albedo,bare), c=albedo*nightOn(n*up)+mirrors*nightOn(r*up)*.5*(1.-.6*rough);
  c+=albedo*(white*.26*(ownLamp(vec3(-1.,-2.7,3.9),told)+ownLamp(vec3(1.,-2.7,3.9),told)+ownLamp(vec3(0.,1.6,3.9),told))+vec3(1.,.50,.17)*.9*(ownLamp(vec3(-.85,-3.75,2.15),told)+ownLamp(vec3(.85,-3.75,2.15),told)));
  // What its lamp lights on the ground lights it from below.
  c+=shining*white*(albedo*.055*(.55-.45*n.y*upright)+mirrors*.05*smoothstep(.1,-.6,r.y*upright)*(1.-.6*rough));
  c=mix(c*open_,albedo*vec3(1.,.72,.45)*1.6,shines.r)+shines.g*vec3(1.,.42,.10)*.9+shines.b*vec3(.9,.96,1.)*1.4;
  color=vec4(developed(c),1.);
  if (upright < 0.) {
    // Upside down it stands only where the ground is bare, and the steeper one looks down, the less one sees of it.
    float down=eye.y/(eye.y-place.y), high=eye.y/distance(eye,mix(eye,place,down)); vec2 ground=mix(eye,place,down).xz;
    color=vec4(color.rgb*(.05+.95*pow(1.-high,4.))+vec3(.004,.008,.018),1.)*bareAt(ground-jet.xy);
  }
}`;

const groundVertex = `#version 300 es
precision highp float;
uniform vec4 jet;
${camera}
out vec2 away;
void main() { away=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*13.; gl_Position=clipped(vec3(jet.x+away.x,0.,jet.y+away.y)); }`;
const groundFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 away;
out vec4 color;
${jets}
void main() { color=vec4(.004,.008,.018,1.)*bareAt(away); }`;

const dustVertex = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 jet;
uniform float now;
${camera}
out vec3 place;
out vec2 away;
flat out int sheet;
void main() {
  sheet=gl_InstanceID; int cell=gl_VertexID/6, corner=gl_VertexID%6, ring=cell/${segments}+(corner == 1 || corner == 2 || corner == 4 ? 1 : 0), segment=cell%${segments}+(corner == 2 || corner == 4 || corner == 5 ? 1 : 0);
  float share=float(ring)/${rings.toFixed(1)}, r=1.2+${(reach-1.2).toFixed(1)}*share*share, a=float(segment)/${segments.toFixed(1)}*6.2831853; away=r*vec2(cos(a),sin(a));
  // Little weight: a grain rises in a flat arc and comes down far out. When the jet stops all of it sinks.
  float rises=.020+.022*float(sheet), high=(.10+r*rises*(1.-r/${(1.25*reach).toFixed(1)}))*(1.-.85*smoothstep(jet.w,jet.w+.7,now));
  place=vec3(jet.x+away.x,high,jet.y+away.y); gl_Position=clipped(place);
}`;
const dustFragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 place;
in vec2 away;
flat in int sheet;
out vec4 color;
${jets}
${light}
${developing}
void main() {
  // How long ago this dust has left the pod. It is there if the jet was blowing then.
  float r=length(away), turn=turnOf(away), runs=27.-6.*float(sheet), left_=now-r/runs, blown=smoothstep(jet.z,jet.z+.30,left_)*smoothstep(jet.w+.04,jet.w-.12,left_);
  if (blown <= 0.) { color=vec4(0.); return; }
  float s=float(sheet), goes=r-runs*now, puffs=around(vec2(turn*(11.+4.*s),goes/5.),11+4*sheet), rays=around(vec2(turn*(64.+15.*s),goes/15.),64+15*sheet), threads=around(vec2(turn*(210.+40.*s),goes/7.),210+40*sheet);
  float thick=blown*(.05+3.4*rays*rays*threads*(.25+1.3*puffs*puffs))*smoothstep(1.2,3.,r)*exp(-r/13.)*smoothstep(${reach.toFixed(1)},${(.62*reach).toFixed(1)},r), covers=1.-exp(-1.5*thick);
  vec3 lit=vec3(.0576,.153,.274)*.5;
  for (int i=0;i<2;i++) { vec3 d=lamps[i].xyz-place; lit+=lamps[i].w*white*.34/(1.+dot(d,d)/60.); }
  color=vec4(developed(lit*.42)*covers,covers);
}`;

/** The part of the picture, in pixels [from x, from y, to x, to y] from the lower left, that a pod can cover, with its mirror image, the bare ground and all the dust that still flies. Undefined if it is not in the picture. */
function boxOf({ at:[x, y, z], jet:[jetX, jetZ, , stops] }, { matrices:{ look }, eye, lens:[wide, high], now }, width, height) {
  const flies = now < stops+1.6, corners = [-1, 1].flatMap(i => [-1, 1].flatMap(k => flies ? [[jetX+i*reach, 0, jetZ+k*reach], [jetX+i*reach, 2.5, jetZ+k*reach]] : [[jetX+i*10, 0, jetZ+k*10]]).concat([-1, 1].flatMap(k => [[x+i*4.4, y+4.6, z+k*4.4], [x+i*4.4, -y-4.6, z+k*4.4]])));
  const seen = corners.map(corner => { const d = corner.map((v, n) => v-eye[n]); return [0, 3, 6].map(n => d[0]*look[n]+d[1]*look[n+1]+d[2]*look[n+2]); });
  if (seen.every(([, , ahead]) => ahead < .3)) return undefined;
  // Something of it is beside or behind us: then it can be anywhere.
  if (seen.some(([, , ahead]) => ahead < .3)) return [0, 0, width, height];
  const places = seen.map(([right, up, ahead]) => [(right/ahead*wide+1)*width/2, (up/ahead*high+1)*height/2]), [lowX, lowY] = [0, 1].map(i => Math.max(0, Math.floor(Math.min(...places.map(p => p[i])))-2)), [topX, topY] = [width, height].map((most, i) => Math.min(most, Math.ceil(Math.max(...places.map(p => p[i])))+2));
  return topX > lowX && topY > lowY ? [lowX, lowY, topX, topY] : undefined;
}

export function createLandedPods(gl, compile) {
  const passes = { pod:compile(gl, podFragment, podVertex), ground:compile(gl, groundFragment, groundVertex), dust:compile(gl, dustFragment, dustVertex) }, layer = createLayer(gl, compile), use = createPens(gl);
  let empty;
  function drawPods(pods, seen, upright) {
    const { array, many, maps } = podModel(gl);
    gl.bindVertexArray(array);
    for (const { at, axes:{ right, ahead, up }, lamp, jet } of pods) {
      use(passes.pod, { ...seen, matrices:{ ...seen.matrices, axes:[...right, ...up, ...ahead] }, at, jet, upright, shining:lamp.on, golden:.8, textures:maps });
      gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_INT, 0);
    }
  }
  /** Everything of the landing on one layer: the bare glass with the pods upside down in it, then the pods, and the dust around them. */
  function paint(pods, seen) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(empty);
    for (const { jet } of pods) {
      use(passes.ground, { ...seen, jet });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    drawPods(pods, seen, -1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    drawPods(pods, seen, 1);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(empty);
    for (const { jet } of pods.filter(({ jet }) => seen.now > jet[2] && seen.now < jet[3]+1.6)) {
      use(passes.dust, { ...seen, jet, golden:0, quads:{ lamps:pods.flatMap(({ lamp }) => [...lamp.at, lamp.on]) } });
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6*rings*segments, sheets);
    }
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.bindVertexArray(null);
  }
  return {
    pictures:[],
    advance() {
      empty ??= gl.createVertexArray();
      return !!podModel(gl);
    },
    /** Draws the PODS as podsAt of glass-landing.mjs has them, for a CAMERA as cameraAt of glass-path.mjs has it, so many seconds AFTER the shot begins. */
    draw(seconds, textures, { camera:{ from, look, focal }, pods, after }) {
      const { drawingBufferWidth:width, drawingBufferHeight:height } = gl, seen = { matrices:{ look }, eye:from, lens:[focal/800, focal/450, near, far], now:after }, there = pods.map(pod => ({ ...pod, box:boxOf(pod, seen, width, height) })).filter(({ box }) => box);
      if (!there.length) return;
      const [x0, y0] = [0, 1].map(i => Math.min(...there.map(({ box }) => box[i]))), [x1, y1] = [2, 3].map(i => Math.max(...there.map(({ box }) => box[i]))), box = [x0, y0, x1-x0, y1-y0];
      const picture = layer.paint(width, height, () => paint(there, seen), box);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      layer.lay(picture, box);
    },
    release() {
      layer.release();
      if (empty) gl.deleteVertexArray(empty);
      for (const { program } of Object.values(passes)) gl.deleteProgram(program);
      empty = undefined;
    },
  };
}

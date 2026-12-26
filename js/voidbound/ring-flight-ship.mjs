import { taken } from './ring-shadow-light.mjs';
import { aim, outsideVertex, raised } from './orbit-view.mjs';
import { shipUnit, shipView } from './ring-flight-path.mjs';
import { keelPoint } from './wanderer-frame.mjs';
import { createWanderer } from './wanderer.mjs';
import { simpleSteel, steel } from './wanderer-steel.mjs';

// The Stargazer on her flight across the rings, in the steel of clip 1. She is drawn by herself, finer than the picture, and then laid into it with
// the distance of each of her points, so that rocks can fly past before her and behind her.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const layVertex = `${head}
uniform vec4 part; // her part of the picture: the lower left corner and the size, from -1 to 1
uniform vec2 filled; // how much of the sheet she uses
out vec2 at;
const vec2 corners[6] = vec2[6](vec2(0.),vec2(1.,0.),vec2(1.),vec2(0.),vec2(1.),vec2(0.,1.));
void main() { vec2 corner = corners[gl_VertexID]; at = corner*filled; gl_Position = vec4(part.xy+corner*part.zw,0.,1.); }`;
const layFragment = `${head}
in vec2 at;
uniform sampler2D ship;
uniform highp sampler2D deep;
uniform float nearest; // for the stones, in units of her drawing
out vec4 color;
void main() {
  vec2 d = .5*fwidth(at)-.28/vec2(textureSize(ship,0)), e = vec2(d.x,-d.y);
  color = .25*(textureLod(ship,at+d,0.)+textureLod(ship,at-d,0.)+textureLod(ship,at+e,0.)+textureLod(ship,at-e,0.));
  if (color.a == 0.) discard;
  // Her drawing begins six units before the camera, and the stones have a measure of their own.
  gl_FragDepth = clamp(1.-(1.-textureLod(deep,at,0.).r)*nearest/6.,0.,1.);
}`;

// What lies below her is no green sea but the ring, a wide floor of dust and ice in the light of the star.
const changed = (text, pairs) => pairs.reduce((all, [from, to]) => { if (!all.includes(from)) throw new Error('The steel has changed: '+from.slice(0, 40)); return all.replace(from, () => to); }, text);
const overTheRing = { ...steel, main:changed(steel.main, [
  ['mix(vec3(.018,.085,.078),vec3(.050,.190,.165),smoothstep(-.9,-.1,ray.y)*(.5+.5*ray.z))', 'mix(vec3(.060,.043,.028),vec3(.30,.205,.115),smoothstep(-.9,-.05,ray.y)*(.6+.4*dot(ray,starStands)))'],
  ['vec3(.08,.22,.60)*seaShine', 'vec3(.34,.22,.11)*seaShine'],
  ['vec3(.020,.90,.560)', 'vec3(.52,.34,.17)'],
  // Her shade is nearly black, with a little cold blue from the sky and the ring.
  ['vec3 around = vec3(.024,.032,.060)', 'vec3 around = vec3(.018,.034,.088)'],
  // One hard sun, white gold on steel and deeper on brass.
  ['(golden ? vec3(14.,7.6,2.2) : vec3(17.,6.7,1.35))', '(golden ? vec3(15.,8.6,3.0) : vec3(16.5,9.6,4.4))'],
  ['material == 2. || material == 16. ? .22 : .25)', 'material == 2. || material == 16. ? .22 : .20)'],
  // Her plates come from many yards: pale ones, dark ones, some rough and some polished.
  // Rolled steel is calm. In light that grazes it, deep grooves would look like wood.
  ['(.16+1.5*t0)*(.80+.45*blotch)', '(.44+.95*t0)*(.80+.45*blotch)'],
  ['flat_-1.15*(slope', 'flat_-.32*(slope'], ['flat_-.8*(slope', 'flat_-.14*(slope'],
  ['    rough = mix(.30,.58,', `    { vec2 yard = floor(at/vec2(74.,41.)+.31*floor(p.z/310.)); float lot = chance(yard), kind = chance(yard+37.);
      base *= mix(.42,1.75,lot*lot)*(kind > .80 ? vec3(1.25,1.02,.80) : kind < .22 ? vec3(.80,.95,1.22) : vec3(1.)); }
    rough = mix(.24+.22*chance(floor(at/vec2(74.,41.)+.31*floor(p.z/310.))+11.),.58,`],
  // From so near a bare box looks like a toy. Panels with joints, bolts, louvres and small hatches lie on everything that is large and flat.
  ['  // The rock struck here.', `  if ((plated || recess) && foot < 1.6) {
    vec2 size = vec2(21.,10.5), cellAt = at/size; float shown = smoothstep(1.6,.5,foot);
    if (chance(floor(cellAt/2.)+7.) > .52) { size *= 2.; cellAt = at/size+37.; }
    vec2 id = floor(cellAt), f = fract(cellAt)*size, d = min(f,size-f); float kind_ = chance(id+3.), near_ = min(d.x,d.y);
    float seam = clamp((.17-near_)/foot+.5,0.,1.)*min(1.,.34/foot+.15), lip = clamp((.46-near_)/foot+.5,0.,1.)-clamp((.17-near_)/foot+.5,0.,1.);
    vec2 bolt = vec2(abs(fract(at.x/2.1)-.5)*2.1,d.y-1.05); float bolts = d.x > 1. ? clamp((.26-length(bolt))/foot+.5,0.,1.)*min(1.,.5/foot) : 0.;
    float tone_ = mix(.72,1.30,chance(id+19.));
    if (kind_ > .84 && d.x > 1.8 && d.y > 1.9) tone_ *= mix(.75,mix(.25,1.25,smoothstep(.25,.62,abs(fract(f.y/1.15)-.5)*2.)),smoothstep(.9,.35,foot));
    else if (kind_ < .13) { vec2 hatch_ = abs(f-.5*size)-vec2(.22,.27)*size; float rim_ = max(hatch_.x,hatch_.y); tone_ *= rim_ < 0. ? .58 : 1.+.6*clamp((.35-rim_)/foot+.5,0.,1.); }
    base *= mix(1.,tone_*(1.-.72*seam)*(1.+.45*lip)*(1.+.55*bolts),shown); rough = mix(rough,.30,.5*shown*lip);
  }
  // The rock struck here.`],
  // Her running light is a lamp behind thick glass, not a glowing stone.
  ['vec3(.06,1.3,.42)', 'vec3(.02,.30,.10)'],
  ['vec3(.045,.110,.230)*seaShine', 'vec3(.085,.058,.032)*seaShine'],
]) };

const simpleShadow = { shadow:simpleSteel.shadow, finest:false };

export const shipPictures = ['yard', 'alloy', 'machinery', 'hull'];
// A box around her. She is taken in slices along her keel, because at first she is beside us and reaches behind us.
const slices = Array.from({ length:37 }, (_, i) => -90+50*i), corners = [[-165, -170], [165, -170], [-165, 250], [165, 250]];
/** The part of the picture that she fills, as left, low, right and high from -1 to 1. */
export function boxInPicture({ from, look, focal }) {
  const rings = slices.map(along => corners.map(([x, y]) => { const off = [x-from[0], y-from[1], along-from[2]]; return [0, 3, 6].map(k => off[0]*look[k]+off[1]*look[k+1]+off[2]*look[k+2]); }));
  const near = 24, box = [1, 1, -1, -1], add = ([x, y, z]) => { const p = [x*focal/800/z, y*focal/450/z]; for (const i of [0, 1]) { box[i] = Math.max(-1, Math.min(box[i], p[i])); box[2+i] = Math.min(1, Math.max(box[2+i], p[i])); } };
  // Each edge of the box, cut where it goes past us.
  const edge = (a, b) => { if (a[2] < near && b[2] < near) return; const cut = (p, q) => p[2] >= near ? p : p.map((v, i) => v+(q[i]-v)*(near-p[2])/(q[2]-p[2])); add(cut(a, b)); add(cut(b, a)); };
  rings.forEach((ring, i) => { for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) edge(ring[a], ring[b]); if (i) ring.forEach((corner, k) => edge(rings[i-1][k], corner)); });
  return box;
}

// Parts of her drawing that touch nothing, which nobody sees from farther away: splinters, rods and plates that float beside her, and a leaf of brass that sticks out
// of the rim of the gallery. As boxes around them: to starboard, up, along her keel.
const looseEnds = [
  [[-16, 16], [113.8, 117], [886, 898]], ...[505, 631, 660, 911].map(z => [[-4, 4], [90, 95], [z-3, z+6]]), [[-114, -108], [-36, -32], [70, 94]], [[19, 25], [-57, -52], [80, 104]], [[-53, -36], [-79, -44], [464, 488]],
  ...[1, -1].flatMap(side => [[36, 54, -46, -12, 839, 867], [32, 43, -38, -13, 858, 881]].map(([a, b, low, high, from, to]) => [side > 0 ? [a-.6, b+.6] : [-b-.6, -a+.6], [low, high], [from, to]])),
  [[-62, -50], [-1, 12], [1039, 1060]], [[-61, -49], [2, 15], [1067, 1089]], [[-60, -48], [4, 17], [1096, 1118]], [[-58, -46], [7, 20], [1125, 1148]], [[-47, -24], [83, 127], [1166, 1194]],
];
// Under the gallery of the bridge pipes, boxes and a second row of panes were put through the same two rows of windows. From afar that is richness, from here
// it is splinters. So the small parts there go, and the windows, the ribs and the neck stand clear. Told by how many triangles a part has and what it is made of.
const neck = [[-41, 41], [78, 115], [900, 1122]], clutter = new Set(['30 1', '20 16', '10 3,16,22', '10 1,16', '2 5']);
const within = (box, [x, y, z]) => x > box[0][0] && x < box[0][1] && y > box[1][0] && y < box[1][1] && z > box[2][0] && z < box[2][1];
/** MODEL, what buildShip makes, without them. */
export function tidied(model) {
  const { points, resting } = model, size = 18, inNeck = [];
  // A triangle whose corners all lie in one place is not drawn.
  const drop = i => { for (const k of [6, 12]) for (let axis = 0; axis < 3; axis++) points[i+k+axis] = points[i+axis]; };
  for (let i = 0; i < 6*resting; i += size) {
    const places = [0, 6, 12].map(k => { const [along, down, aside] = keelPoint([points[i+k], points[i+k+1], points[i+k+2]]); return [aside, -down, along]; });
    if (looseEnds.some(box => places.every(place => within(box, place)))) drop(i);
    else if (places.every(place => within(neck, place))) inNeck.push([i, places.map(place => place.map(v => Math.round(20*v)).join())]);
  }
  // Triangles that share a corner belong to one part.
  const partOf = new Map(), parts = new Set();
  for (const [i, corners] of inNeck) {
    const mine = { triangles:[i], corners:new Set(corners) };
    for (const other of new Set(corners.map(corner => partOf.get(corner)).filter(Boolean))) { mine.triangles.push(...other.triangles); for (const corner of other.corners) mine.corners.add(corner); parts.delete(other); }
    for (const corner of mine.corners) partOf.set(corner, mine);
    parts.add(mine);
  }
  for (const { triangles } of parts) {
    const stuff = [...new Set(triangles.map(i => Math.floor(points[i+3]%64)))].sort((one, other) => one-other);
    if (clutter.has(`${triangles.length} ${stuff}`)) triangles.forEach(drop);
  }
  return model;
}

/** HULL is the ship of uploadShip, LATER compiles in the background. */
export function createFlightShip(gl, later, { hull, small = false }) {
  let view, part, room, shadow, there = false; const waitsFor = [], known = (_, ...code) => { const pass = later(gl, ...code); waitsFor.push(pass); return pass; };
  const at = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name), frame = gl.createFramebuffer();
  const forget = () => { if (room) for (const image of [room.image, room.deep]) gl.deleteTexture(image); room = undefined; };
  const sheet = (format, width, height, filter) => { const image = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, image); gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height); for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value); return image; };
  // Room for the whole picture: a new sheet in the middle of the shot could be seen.
  function makeRoom(width, height) {
    if (room?.width === width && room.height === height) return;
    forget(); room = { width, height, image:sheet(gl.RGBA8, width, height, gl.LINEAR), deep:sheet(gl.DEPTH_COMPONENT24, width, height, gl.NEAREST) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, room.image, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, room.deep, 0);
  }
  const lay = known(gl, layFragment, layVertex);
  const sampling = {
    expose(program, vao, count, whole, { crop, depthFirst }) {
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, dense = small ? 1 : 2, [l, b, r, t] = boxInPicture(view);
      there = r > l && t > b; if (!there) return;
      const x = Math.max(0, Math.floor(.5*(l+1)*W)-3), y = Math.max(0, Math.floor(.5*(b+1)*H)-3), w = Math.min(W, Math.ceil(.5*(r+1)*W)+3)-x, h = Math.min(H, Math.ceil(.5*(t+1)*H)+3)-y;
      // A small picture of her gets more samples in the same room.
      const finer = Math.min(4, dense*W/w, dense*H/h), wide = Math.floor(w*finer), high = Math.floor(h*finer);
      makeRoom(Math.ceil(W*dense), Math.ceil(H*dense)); part = { box:[2*x/W-1, 2*y/H-1, 2*w/W, 2*h/H], filled:[wide/room.width, high/room.height] };
      const rest = [W/w, H/h, (W-2*x)/w-1, (H-2*y)/h-1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, wide, high); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao);
      // First only the depth. Then each sample works out its light once, for what is in front.
      gl.colorMask(false, false, false, false); depthFirst(rest); gl.drawArrays(gl.TRIANGLES, 0, count); gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LEQUAL); gl.useProgram(program); crop(rest); gl.drawArrays(gl.TRIANGLES, 0, count); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
    },
    place() {
      if (!there) return true;
      gl.useProgram(lay.program); for (const [i, name, image] of [[0, 'ship', room.image], [1, 'deep', room.deep]]) { gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(at(lay, name), i); }
      gl.uniform4fv(at(lay, 'part'), part.box); gl.uniform2fv(at(lay, 'filled'), part.filled); gl.uniform1f(at(lay, 'nearest'), nearestStone/shipUnit);
      gl.bindVertexArray(null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.ALWAYS); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
      return true;
    },
  };
  const wanderer = createWanderer(gl, known, sampling, { ship:hull, vertexSource:outsideVertex, aim:pass => aim(gl, pass, view), within:() => [-1, -1, 1, 1], finish:small ? { ...overTheRing, ...simpleShadow } : overTheRing });
  const clock = t => 40+t;
  return {
    waitsFor,
    /** Draws her by herself. Call it before the picture is begun. STARLIT is how much of the star's light the planet leaves her. */
    expose(t, textures, { dims, starlit }) {
      view = { ...shipView(t), raised, thrust:.92, sunlit:.50*(1-taken*dims)*starlit, lampsLook:1 };
      wanderer.expose(clock(t), textures, 4, false);
      // Her shadow is a large picture that the wanderer keeps to herself. It is still bound, so it can be given back in the end.
      if (!shadow) { gl.activeTexture(gl.TEXTURE4); shadow = gl.getParameter(gl.TEXTURE_BINDING_2D); }
    },
    /** Lays her into the picture, with her depth, and the light of her engines over it. */
    draw(t, textures) { wanderer(clock(t), textures, 4, false); },
    release() { forget(); gl.deleteFramebuffer(frame); if (shadow) gl.deleteTexture(shadow); gl.bindVertexArray(hull.vao); gl.deleteBuffer(gl.getVertexAttrib(0, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)); gl.bindVertexArray(null); gl.deleteVertexArray(hull.vao); for (const { program } of waitsFor) gl.deleteProgram(program); },
  };
}
/** Stones nearer than this are not drawn, in radii of the planet. */
export const nearestStone = .0012;

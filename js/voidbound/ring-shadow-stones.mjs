import { countedLight as ringLight } from './ring-shadow-light.mjs';
import { ringPlaces } from './ring-sheet.mjs';
import { atlas, cell, freshFrom, kinds, stoneFragment, stonePicture, stonePlate } from './ring-stone-material.mjs';

export { stonePicture, stonePlate };

// The stones of clip 1's ring, scattered for the flight behind the planet, and the ice and dust that stream by. Which stones one ever
// sees, and how finely each has to be made, is worked out beforehand. After that the graphics card moves them by itself.
// Lengths are those of fallen-light.mjs.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const camera = `
uniform float nearest; // what is nearer than this is not drawn
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float time;
uniform vec2 resolution;
// Each goes round the planet by itself, the inner ones faster than the outer ones.
vec3 carried(vec3 place, float orbit) {
  float a = -.017*pow(1.5/orbit,1.5)*(time-4.), c = cos(a), s = sin(a);
  return vec3(c*place.x-s*place.z,place.y,s*place.x+c*place.z);
}
vec4 onScreen(vec3 point) {
  vec3 eye = (point-from)*look;
  return vec4(eye.xy*focal/vec2(800.,450.),eye.z-nearest,eye.z);
}`;

const rockVertex = `${head}
layout(location=0) in vec3 way; // a corner of the ball
layout(location=1) in vec4 spot; // the place and the size
layout(location=2) in vec4 chance;
layout(location=3) in float orbit;
uniform float grid;
${camera}
${atlas}
// Taken where a stone really covers a pixel, or the edges of the small ones would sparkle.
centroid out vec3 stone;
centroid out vec3 point;
flat out float kind;
flat out vec3 tint;
flat out mat3 turned;
mat3 about(vec3 axis, float a) {
  float c = cos(a), s = sin(a), t = 1.-c;
  return mat3(t*axis.x*axis.x+c,t*axis.x*axis.y+s*axis.z,t*axis.x*axis.z-s*axis.y,
    t*axis.x*axis.y-s*axis.z,t*axis.y*axis.y+c,t*axis.y*axis.z+s*axis.x,
    t*axis.x*axis.z+s*axis.y,t*axis.y*axis.z-s*axis.x,t*axis.z*axis.z+c);
}
void main() {
  vec3 middle = carried(spot.xyz,orbit);
  // What is smaller than half a unit of the picture is not drawn.
  if (spot.w*focal < .5*dot(middle-from,look[2])) { gl_Position = vec4(2.,2.,2.,1.); return; }
  kind = floor(chance.x*${(kinds-.01).toFixed(2)});
  vec3 axis = normalize(chance.yzw-.5+vec3(0.,.02,0.));
  // A large one turns slowly, a small one tumbles.
  turned = about(axis,6.2831853*chance.y+time*(.10+.9*chance.z*chance.z)*min(1.,.0035/spot.w));
  float level = max(0.,log2(${cell}./(6.*grid)));
  stone = way*textureLod(stones,onSheet(way,kind)+vec2(.5,0.),level).a*1.7;
  point = middle+turned*stone*spot.w;
  tint = mix(vec3(1.16,.84,.58),vec3(.90,.96,1.06),chance.w);
  gl_Position = onScreen(point);
}`;

const rockFragment = stoneFragment(ringLight, { backlit:true });

// Each boulder that stands close to the sheet throws a long shadow on it, away from the
// star. The star is wide, so the shadow gets narrower and softer with the distance.
const shadowVertex = `${head}
layout(location=1) in vec4 spot;
layout(location=3) in float orbit;
${camera}
${ringLight}
uniform sampler2D ringLanes;
${ringPlaces}
const vec2 corners[6] = vec2[6](vec2(0.),vec2(1.,0.),vec2(1.),vec2(0.),vec2(1.),vec2(0.,1.));
out vec2 on;
flat out float dark;
void main() {
  vec2 corner = corners[gl_VertexID];
  vec3 middle = carried(spot.xyz,orbit);
  float slope = starWay.y/length(starWay.xz), start = spot.y/slope;
  on = vec2(corner.x*2.-1.,corner.y);
  vec2 foot = middle.xz-ringStar*start, side = vec2(ringStar.y,-ringStar.x);
  vec2 place = foot+side*on.x*spot.w*1.5+ringStar*spot.w*mix(.6,-13.,corner.y);
  float far = length(vec3(place.x,0.,place.y)-from);
  dark = starAt(vec3(place.x,0.,place.y))*smoothstep(0.,.35,laneAt(length(foot),.004).x)*smoothstep(12.,3.,start/spot.w)
    *smoothstep(8.,10.,spot.w*focal/max(.01,dot(middle-from,look[2]))); // one sees only the shadows of large stones
  // Seen from below, or in the shadow of the planet, there is none.
  gl_Position = dark < .02 || from.y < 0. || far < .001 ? vec4(2.,2.,2.,1.) : onScreen(vec3(place.x,0.,place.y));
}`;
const shadowFragment = `${head}
in vec2 on;
flat in float dark;
out vec4 color;
void main() {
  // It is as round as its stone where it begins, and the glowing dust around keeps it warm.
  float cap = clamp(on.y/.055,0.,1.), wide = mix(.68,.12,on.y)*sqrt(cap*(2.-cap)), soft = mix(.16,.55,on.y);
  float shade = (1.-smoothstep(wide-soft,wide+soft,abs(on.x)))*smoothstep(0.,.03,on.y)*pow(1.-on.y,1.3);
  color = vec4(1.-dark*shade*vec3(.62,.71,.80),1.);
}`;

// Ice and dust around the camera. Each grain stands still in the ring. As the camera flies
// on, those that it has left behind come back ahead of it. A picture shows the way that a
// grain goes while the shutter is open.
const dustVertex = `${head}
${camera}
uniform mat3 lookBefore;
uniform vec3 fromBefore;
${ringLight}
uniform sampler2D ringLanes;
${ringPlaces}
const vec2 corners[6] = vec2[6](vec2(-1.),vec2(1.,-1.),vec2(1.),vec2(-1.),vec2(1.),vec2(-1.,1.));
out vec2 brush;
flat out float span;
flat out vec3 radiance;
float chance(uint n) {
  n ^= n >> 16; n *= 0x7feb352du; n ^= n >> 15; n *= 0x846ca68bu; n ^= n >> 16;
  return float(n)*(1./4294967296.);
}
void main() {
  uint id = uint(gl_InstanceID)*7u+3u;
  vec4 h = vec4(chance(id),chance(id+1u),chance(id+2u),chance(id+3u));
  // A few boxes, one in the other: most of the grains are near.
  float box = gl_InstanceID%3 == 0 ? .22 : gl_InstanceID%3 == 1 ? .55 : 1.3;
  vec3 at = vec3(0.,(h.y+chance(id+4u)-1.)*.05*(.35+box),0.);
  at.xz = from.xz+look[2].xz*box*.42+(fract(h.xz-(from.xz+look[2].xz*box*.42)/box)-.5)*box;
  vec3 eye = (at-from)*look, before = (at-fromBefore)*lookBefore;
  float matter = laneAt(length(at.xz),.002).x, ice = step(.86,h.w);
  float light = starAt(at)*passing(at), edge = max(abs(at.x-from.x-look[2].x*box*.42),abs(at.z-from.z-look[2].z*box*.42))/(.5*box);
  gl_Position = vec4(2.,2.,2.,1.);
  if (eye.z < nearest*.67 || before.z < nearest*.67 || matter < .05) return;
  vec2 head_ = eye.xy/eye.z*focal, tail = before.xy/before.z*focal;
  if (abs(head_.x) > 900. || abs(head_.y) > 550.) return;
  vec2 axis = head_-tail;
  float length_ = length(axis), pixel = 1600./resolution.x;
  // A very long line would only be a scratch in the picture.
  if (length_ > 70.) { axis *= 70./length_; length_ = 70.; }
  axis = length_ < .001 ? vec2(1.,0.) : axis/length_;
  float size = (.000022+.00010*h.w*h.w*h.w)*focal/eye.z, wide = max(size,.62*pixel);
  vec2 corner = corners[gl_VertexID];
  vec2 place = head_-axis*length_*.5+axis*corner.x*(.5*length_+2.*wide)+vec2(-axis.y,axis.x)*corner.y*2.*wide;
  brush = vec2(corner.x*(.5*length_/wide+2.),corner.y*2.);
  span = .5*length_/wide;
  float ahead = max(0.,dot(normalize(at-from),starWay)), glint = pow(.5+.5*sin(6.2831853*h.z*9.+time*(3.+9.*h.x)+40.*eye.x),18.);
  float power = min(1.4,size*size/(wide*wide))*(wide/(wide+.55*length_));
  radiance = mix(vec3(1.,.70,.42),vec3(1.,.93,.84),ice)*light*(.30+1.5*pow(ahead,5.)+ice*glint*2.2)*smoothstep(.05,.5,matter);
  radiance += vec3(.55,.09,.012)*exp(-1.7*(length(at)-1.));
  radiance *= power*(1.-smoothstep(.75,1.,edge))*smoothstep(.012,.05,eye.z)*2.1;
  gl_Position = vec4(place/vec2(800.,450.),(eye.z-nearest)/eye.z,1.);
}`;
const dustFragment = `${head}
in vec2 brush;
flat in float span;
flat in vec3 radiance;
out vec4 color;
void main() {
  float past = max(0.,abs(brush.x)-span);
  color = vec4(radiance*exp(-1.6*(past*past+brush.y*brush.y)),0.);
}`;

const ballVertex = `${head}
layout(location=0) in vec3 way;
${camera}
void main() { gl_Position = onScreen(way*.997); }`;
const nothing = `${head}void main() {}`;

/** A ball made of the six sides of a cube, each with GRID squares along an edge. */
function ball(grid) {
  const corners = [], triangles = [];
  for (let side=0; side<6; side++) {
    const first = corners.length/3, way = side%2 ? -1 : 1;
    for (let j=0; j<=grid; j++) for (let i=0; i<=grid; i++) {
      const [u, v] = [i, j].map(k => Math.tan((2*k/grid-1)*Math.PI/4));
      const p = side < 2 ? [way, u, v] : side < 4 ? [u, way, v] : [u, v, way], far = Math.hypot(...p);
      corners.push(...p.map(k => k/far));
    }
    for (let j=0; j<grid; j++) for (let i=0; i<grid; i++) {
      const a = first+j*(grid+1)+i, b = a+grid+1;
      // The front of each triangle is its outside. The sides of the cube alternate.
      triangles.push(...way > 0 === (side < 2 || side > 3) ? [a, b+1, a+1, a, b, b+1] : [a, a+1, b+1, a, b+1, b]);
    }
  }
  return { corners, triangles };
}

// How finely a stone is made, and from which size in the picture on, in units of a picture 1600 wide: from the few large ones before
// the lens to the many that are only a few pixels.
const finenesses = [{ grid:40, from:75 }, { grid:18, from:28 }, { grid:9, from:9 }, { grid:4, from:2.6 }, { grid:2, from:0 }], casting = 3;
const grains = 4800, numbersEach = 9;

/** A loose swarm over the near side of the ring and around the ship, that thins out into space. WAY are the places of the camera. Each stone is a
 *  place, a size, four numbers of chance and how far from the planet it circles. Yields after every few hundred tries. */
export function *scatter(way) {
  let seed = 40961;
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0)/4294967296, bell = () => random()+random()+random()-1.5;
  const stones = [], here = Math.atan2(way[0][2], way[0][0]);
  // The large ones by the box that they lie in. No two of them come nearer than a box is wide.
  const box = .0565, boxes = new Map(), boxAt = (x, z) => Math.floor(x/box)*4096+Math.floor(z/box);
  const crowded = ([x, y, z], size) => { for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const [a, b, c, other] of boxes.get(boxAt(x+i*box, z+k*box)) ?? []) { const reach = 1.7*(size+other); if ((x-a)**2+(y-b)**2+(z-c)**2 < reach*reach) return true; } return false; };
  const nearest = ([x, y, z]) => { let least = 1e9; for (const [a, b, c] of way) least = Math.min(least, (x-a)**2+(y-b)**2+(z-c)**2); return Math.sqrt(least); };
  for (let i = 0; i < 9000; i++) {
    if (i%900 === 899) yield;
    // Most hang low over the ring, some higher, and a few far out between it and us.
    const far = random() < .16, orbit = far ? 2.3+.62*random() : 1.32+1.02*Math.sqrt(random()), aside = here+(random()+random()-1)*(far ? .9 : 1.9);
    const at = [orbit*Math.cos(aside), (far ? .11 : .020+.055*random()**3)*bell()+(far ? .10 : .012), orbit*Math.sin(aside)], away = nearest(at);
    // Most are dust that belongs to the ring. The farther away, the smaller even the largest: one sees by them how far the ring goes back.
    const size = Math.min((far ? .008 : .0105)*Math.min(1, (1.25/away)**1.6), .00085*(random()+1e-5)**-.44);
    if (away < .34 || size/away < .0006 || size/away > .022 || orbit > 1.775 && orbit < 1.885 && random() < .8 || crowded(at, size)) continue;
    if (size > .003) { const key = boxAt(at[0], at[2]); boxes.has(key) ? boxes.get(key).push([...at, size]) : boxes.set(key, [[...at, size]]); }
    stones.push([...at, size, random()*freshFrom/kinds, random(), random(), random(), orbit]);
  }
  return stones;
}
/** How large a stone gets at most in the picture, at the VIEWS of the shot, each with the angle that a stone at distance 1.5 has gone. */
function largest([x, y, z, size, , , , , orbit], views) {
  const speed = (1.5/orbit)**1.5; let most = 0;
  for (const { from, look, focal, gone } of views) {
    const c = Math.cos(gone*speed), s = Math.sin(gone*speed), a = c*x-s*z-from[0], b = y-from[1], d = s*x+c*z-from[2], deep = a*look[6]+b*look[7]+d*look[8], room = 1.5*size;
    if (deep < .006-room) continue;
    // The shadow of a stone can reach into the picture where it does not. The margin is for what lies between two views.
    if (Math.abs(a*look[0]+b*look[1]+d*look[2]) > 1.05*deep*800/focal+2*room || Math.abs(a*look[3]+b*look[4]+d*look[5]) > 1.05*deep*450/focal+2*room) continue;
    most = Math.max(most, size*focal/Math.max(deep, .001));
  }
  return most;
}

/** SWARM scatters the stones, none is drawn nearer than NEAREST, and without SHADOWS they throw none on the ring. VIEW gives the camera by the time of this scene, LOOKS is at how many moments we look which stones are in the picture, FROM and TO are the times that it shows, CLOCK is how long the stones have been moving before, and WAY are the places that no stone may come near. */
export function createStones(gl, later, { view, from, to, way, small = false, clock = 0, nearest = .006, swarm = scatter, looks = 14, shadows = true }) {
  const passes = { rocks:later(gl, rockFragment, rockVertex), shadows:later(gl, shadowFragment, shadowVertex), dust:later(gl, dustFragment, dustVertex), globe:later(gl, nothing, ballVertex) };
  const buffers = [], buffer = (kind, data) => { const made = gl.createBuffer(); buffers.push(made); gl.bindBuffer(kind, made); gl.bufferData(kind, data, gl.STATIC_DRAW); };
  const makes = small ? finenesses.map(({ grid, from:least }) => ({ grid:Math.max(2, Math.ceil(grid/2)), from:least })) : finenesses, counts = makes.map(() => []);
  let sets;
  function upload(i, numbers) {
    const { corners, triangles } = ball(makes[i].grid), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, new Float32Array(corners)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles));
    buffer(gl.ARRAY_BUFFER, numbers);
    for (const [slot, size, offset] of [[1, 4, 0], [2, 4, 16], [3, 1, 32]]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 4*numbersEach, offset); gl.vertexAttribDivisor(slot, 1); }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { vao, grid:makes[i].grid, corners:triangles.length, count:numbers.length/numbersEach };
  }
  function *build() {
    const all = yield *swarm(way), views = Array.from({ length:looks }, (_, i) => { const t = from+(to-from)*i/(looks-1); return { ...view(t), gone:-.017*(clock+t) }; });
    for (const [i, stone] of all.entries()) { if (i%1500 === 1499) yield; const most = largest(stone, views); if (most >= .5) counts[makes.findIndex(set => most >= set.from)].push([stone, most]); }
    const made = []; for (let i = 0; i < makes.length; i++) {
      // The largest first, because they hide others.
      yield; counts[i].sort((a, b) => b[1]-a[1]);
      yield; const numbers = new Float32Array(numbersEach*counts[i].length); counts[i].forEach(([stone], k) => numbers.set(stone, numbersEach*k));
      yield; made.push(upload(i, numbers));
    }
    sets = made;
  }
  const building = build();
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const use = (pass, seconds, { look, from:here, focal, dims = 0 }, maps) => {
    gl.useProgram(pass.program); gl.uniformMatrix3fv(place(pass, 'look'), false, look); gl.uniform3fv(place(pass, 'from'), here); gl.uniform1f(place(pass, 'focal'), focal);
    gl.uniform1f(place(pass, 'time'), seconds); gl.uniform1f(place(pass, 'dims'), dims); gl.uniform1f(place(pass, 'nearest'), nearest); gl.uniform2f(place(pass, 'resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    for (const [i, name] of maps.entries()) gl.uniform1i(place(pass, name), i);
  };
  const pictures = { stones:stonePicture, crustBlocks:'crust-blocks', ringLanes:'ring-lanes' }, names = Object.keys(pictures);
  return {
    waitsFor:Object.values(passes),
    get sizes() { return sets.map(({ grid, count }) => [grid, count]); },
    advance() { return building.next().done; },
    /** SECONDS is the time of the scene, CLOCK that of the shaders. OVER says that something solid is in the picture already. */
    draw(seconds, clock, standpoint, maps, { over = false } = {}) {
      for (const [i, name] of names.entries()) { gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D, maps.get(pictures[name])); }
      if (!over) gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      // The planet is in the picture already. Here it only hides what is behind it.
      use(passes.globe, clock, standpoint, []); gl.colorMask(false, false, false, false); gl.bindVertexArray(sets[0].vao); gl.drawElements(gl.TRIANGLES, sets[0].corners, gl.UNSIGNED_SHORT, 0); gl.colorMask(true, true, true, true);
      // Shadows darken what the sheet shows, whatever the order.
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); if (shadows) use(passes.shadows, clock, standpoint, names);
      if (shadows) for (const { vao, count } of sets.slice(0, casting)) if (count) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count); }
      gl.disable(gl.BLEND); gl.depthMask(true); use(passes.rocks, clock, standpoint, names); gl.enable(gl.CULL_FACE);
      for (const { vao, corners, count, grid } of sets) if (count) { gl.bindVertexArray(vao); gl.uniform1f(place(passes.rocks, 'grid'), grid); gl.drawElementsInstanced(gl.TRIANGLES, corners, gl.UNSIGNED_SHORT, 0, count); }
      gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE); use(passes.dust, clock, standpoint, names);
      const before = view(seconds-1/120); gl.uniformMatrix3fv(place(passes.dust, 'lookBefore'), false, before.look); gl.uniform3fv(place(passes.dust, 'fromBefore'), before.from);
      gl.bindVertexArray(null); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, small ? grains/2 : grains);
      gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    },
    release() { for (const one of buffers) gl.deleteBuffer(one); for (const { vao } of sets ?? []) gl.deleteVertexArray(vao); for (const { program } of Object.values(passes)) gl.deleteProgram(program); },
  };
}

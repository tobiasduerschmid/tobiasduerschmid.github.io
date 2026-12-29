import { aim } from './orbit-view.mjs';
import { ringLight } from './fallen-light.mjs';
import { moon, ringPlaces } from './ring-sheet.mjs';
import { atlas, cell, freshFrom, kinds, stoneFragment, stonePicture, stonePlate } from './ring-stone-material.mjs';

export { stonePicture, stonePlate };

// The boulders of the ring that the camera passes, the small moon in its gap, pieces of the
// broken crust that circle the planet, and the ice and dust that stream by. Lengths are
// those of fallen-light.mjs.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const camera = `
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform float time;
uniform vec2 resolution;
vec4 onScreen(vec3 point) {
  vec3 eye = (point-from)*look;
  return vec4(eye.xy*focal/vec2(800.,450.),eye.z-.006,eye.z);
}`;

const rockVertex = `${head}
layout(location=0) in vec3 way; // a corner of the ball
layout(location=1) in vec4 spot; // the place and the size
layout(location=2) in vec4 chance;
uniform float grid;
${camera}
${atlas}
out vec3 stone;
out vec3 point;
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
  kind = floor(chance.x*${(kinds-.01).toFixed(2)});
  vec3 axis = normalize(chance.yzw-.5+vec3(0.,.02,0.));
  // A large one turns slowly, a small one tumbles.
  turned = about(axis,6.2831853*chance.y+time*(.10+.9*chance.z*chance.z)*min(1.,.0035/spot.w));
  float level = max(0.,log2(${cell}./(6.*grid)));
  stone = way*textureLod(stones,onSheet(way,kind)+vec2(.5,0.),level).a*1.7;
  point = spot.xyz+turned*stone*spot.w;
  tint = mix(vec3(1.16,.84,.58),vec3(.90,.96,1.06),chance.w);
  gl_Position = onScreen(point);
}`;

const rockFragment = stoneFragment(ringLight);

// Each boulder that stands close to the sheet throws a long shadow on it, away from the
// star. The star is wide, so the shadow gets narrower and softer with the distance.
const shadowVertex = `${head}
layout(location=1) in vec4 spot;
${camera}
${ringLight}
uniform sampler2D ringLanes;
${ringPlaces}
const vec2 corners[6] = vec2[6](vec2(0.),vec2(1.,0.),vec2(1.),vec2(0.),vec2(1.),vec2(0.,1.));
out vec2 on;
flat out float dark;
void main() {
  vec2 corner = corners[gl_VertexID];
  float slope = starWay.y/length(starWay.xz), start = spot.y/slope;
  on = vec2(corner.x*2.-1.,corner.y);
  vec2 foot = spot.xz-ringStar*start, side = vec2(ringStar.y,-ringStar.x);
  vec2 place = foot+side*on.x*spot.w*1.5+ringStar*spot.w*mix(.6,-13.,corner.y);
  float far = length(vec3(place.x,0.,place.y)-from);
  dark = starAt(vec3(place.x,0.,place.y))*smoothstep(0.,.35,laneAt(length(foot),.004).x)*smoothstep(12.,3.,start/spot.w);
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
  if (eye.z < .004 || before.z < .004 || matter < .05) return;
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
  gl_Position = vec4(place/vec2(800.,450.),(eye.z-.006)/eye.z,1.);
}`;
const dustFragment = `${head}
in vec2 brush;
flat in float span;
flat in vec3 radiance;
out vec4 color;
void main() {
  float past = max(0.,abs(brush.x)-span);
  color = vec4(radiance*exp(-1.6*(past*past+brush.y*brush.y)),1.);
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
// How finely a stone is made, and from which size in the picture on, in units of a picture
// 1600 wide: from the few large ones before the lens to the many that are only a few pixels.
const finenesses = [{ grid:40, from:75 }, { grid:18, from:28 }, { grid:9, from:9 }, { grid:4, from:2.6 }, { grid:2, from:0 }];
const grains = 4800;

/**
 * What stands in the ring around the way of the camera. VIEW gives the camera in seconds,
 * with the buoy in it, LASTS says how long it flies.
 */
export function createStones(gl, compile, view, lasts) {
  const rocks = compile(gl, rockFragment, rockVertex), shadows = compile(gl, shadowFragment, shadowVertex);
  const dust = compile(gl, dustFragment, dustVertex), globe = compile(gl, nothing, ballVertex);
  if (!rocks || !shadows || !dust || !globe) throw new Error('Ring rocks unavailable');
  const all = scatter(view, lasts), inSight = new Float32Array(8*all.length);
  const buffer = (kind, data, use) => {
    const made = gl.createBuffer();
    gl.bindBuffer(kind, made);
    gl.bufferData(kind, data, use);
    return made;
  };
  const spots = buffer(gl.ARRAY_BUFFER, inSight.byteLength, gl.DYNAMIC_DRAW);
  const sets = finenesses.map(({ grid, from }) => {
    const { corners, triangles } = ball(grid), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
    for (const slot of [1, 2]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribDivisor(slot, 1);
    }
    return { vao, corners:triangles.length, grid, from, first:0, count:0 };
  });
  const bare = gl.createVertexArray();
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  /** Hands the stones in the picture to the card, each to the set of its size, the nearest first. */
  // SETTLED lets them grow out of nothing while the camera comes close enough to see them.
  function select({ from, look, focal, settled }) {
    const found = sets.map(() => []), wide = 800/focal, tall = 450/focal;
    for (const rock of all) {
      const x = rock[0]-from[0], y = rock[1]-from[1], z = rock[2]-from[2], grown = settled*rock[3], size = 1.5*grown;
      const deep = x*look[6]+y*look[7]+z*look[8];
      if (deep < .006-size) continue;
      const aside = Math.abs(x*look[0]+y*look[1]+z*look[2]), high = Math.abs(x*look[3]+y*look[4]+z*look[5]);
      // The shadow of a stone can reach into the picture where it does not.
      if (aside > deep*wide+2*size || high > deep*tall+2*size) continue;
      const seen = grown*focal/Math.max(deep, .001);
      if (seen < .5) continue;
      found[sets.findIndex(set => seen >= set.from)].push([deep, rock]);
    }
    let at = 0;
    for (const [i, set] of sets.entries()) {
      set.first = at;
      set.count = found[i].length;
      for (const [, rock] of found[i].sort((a, b) => a[0]-b[0])) {
        inSight.set(rock, 8*at);
        inSight[8*at+3] *= settled;
        at++;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, spots);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inSight.subarray(0, 8*at));
    for (const { vao, first } of sets) {
      gl.bindVertexArray(vao);
      for (const slot of [1, 2]) gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, 32*first+16*(slot-1));
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const use = (pass, seconds, standpoint, maps) => {
    gl.useProgram(pass.program);
    aim(gl, pass, standpoint);
    gl.uniform1f(place(pass, 'time'), seconds);
    gl.uniform2f(place(pass, 'resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    for (const [i, name] of maps.entries()) gl.uniform1i(place(pass, name), 4+i);
  };
  const textureNames = { stones:stonePicture, crustBlocks:'crust-blocks', ringLanes:'ring-lanes' };
  function draw(seconds, standpoint, textures) {
    const maps = Object.keys(textureNames);
    for (const [i, name] of maps.entries()) {
      gl.activeTexture(gl.TEXTURE4+i);
      gl.bindTexture(gl.TEXTURE_2D, textures.get(textureNames[name]));
    }
    select(standpoint);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    // The planet is in the picture already. Here it only hides what is behind it.
    use(globe, seconds, standpoint, []);
    gl.colorMask(false, false, false, false);
    gl.bindVertexArray(sets[0].vao);
    gl.drawElements(gl.TRIANGLES, sets[0].corners, gl.UNSIGNED_SHORT, 0);
    gl.colorMask(true, true, true, true);
    // Shadows darken what the sheet shows, whatever the order.
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    use(shadows, seconds, standpoint, maps);
    for (const { vao, count } of sets.slice(0, 3)) {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    use(rocks, seconds, standpoint, maps);
    gl.enable(gl.CULL_FACE);
    for (const { vao, corners, count, grid } of sets) {
      gl.bindVertexArray(vao);
      gl.uniform1f(place(rocks, 'grid'), grid);
      gl.drawElementsInstanced(gl.TRIANGLES, corners, gl.UNSIGNED_SHORT, 0, count);
    }
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE);
    use(dust, seconds, standpoint, maps);
    const before = view(seconds-1/120);
    gl.uniformMatrix3fv(place(dust, 'lookBefore'), false, before.look);
    gl.uniform3fv(place(dust, 'fromBefore'), before.from);
    gl.bindVertexArray(bare);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, grains);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }
  return draw;
}

// Boulders around the way of the camera. Each is a place, a size and four numbers of chance.
function scatter(view, lasts) {
  let seed = 40961;
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0)/4294967296;
  const way = Array.from({ length:120 }, (_, i) => view(lasts*i/119));
  const stones = [];
  // Forty thousand places are tried against each of these views, so they lie side by side as plain numbers: where the camera
  // stands, where it looks to, and the way to the buoy as one long.
  const wayParts = 9, views = new Float64Array(way.length*wayParts);
  for (const [i, { from, look, buoy }] of way.entries()) {
    const far = Math.hypot(...buoy.from);
    views.set([...from, ...look.slice(6), ...buoy.from.map(v => v/far)], i*wayParts);
  }
  /** How near the camera comes, or nothing if the stone would hit it or cross before the buoy. */
  function nearestTo([x, y, z], size) {
    let nearest = 1e18;
    for (let i = 0; i < views.length; i += wayParts) {
      const dx = x-views[i], dy = y-views[i+1], dz = z-views[i+2], square = dx*dx+dy*dy+dz*dz;
      if (square < nearest) nearest = square;
      if (square > .0256 || dx*views[i+3]+dy*views[i+4]+dz*views[i+5] <= 0) continue;
      // The buoy stands at the origin of her own frame.
      const far = Math.sqrt(square);
      if (-(dx*views[i+6]+dy*views[i+7]+dz*views[i+8])/far > Math.cos(.13+size/far)) return;
    }
    nearest = Math.sqrt(nearest);
    return nearest < .012+2.6*size ? undefined : nearest;
  }
  // Stones that grow into each other would look like lumps. The large ones are kept by the square of the ring they lie in, so that only
  // neighbours are compared.
  const large = new Map(), square = .08, squareOf = v => Math.floor(v/square)+500;
  function crowded(at, size) {
    // As far as the largest of them, the moon and this one can be apart and still touch.
    const reach = 2.1*(size+largest), last = squareOf(at[2]+reach);
    for (let a = squareOf(at[0]-reach); a <= squareOf(at[0]+reach); a++) for (let b = squareOf(at[2]-reach); b <= last; b++) {
      for (const [x, y, z, other] of large.get(1000*a+b) ?? []) {
        const apart = 2.1*(size+other), dx = at[0]-x, dz = at[2]-z;
        if (Math.abs(dx) < apart && Math.abs(dz) < apart && Math.hypot(dx, at[1]-y, dz) < apart) return true;
      }
    }
    return false;
  }
  let largest = 0;
  function add(at, size, kind) {
    const nearest = nearestTo(at, size);
    if (nearest === undefined || size/nearest < .0011 || crowded(at, size)) return;
    if (size > .0022) {
      const key = 1000*squareOf(at[0])+squareOf(at[2]);
      if (!large.has(key)) large.set(key, []);
      large.get(key).push([...at, size]);
      largest = Math.max(largest, size);
    }
    stones.push([...at, size, kind ?? random()*freshFrom/kinds, random(), random(), random()]);
  }
  add([moon.orbit*Math.cos(moon.bearing), 0, moon.orbit*Math.sin(moon.bearing)], moon.size, .30);
  for (let i=0; i<42000; i++) {
    // Some stand close to the way, the others wherever the camera looks to.
    const { from, look } = way[Math.floor(random()*way.length)], near = random() < .45, ahead = near ? 0 : 1.1*random();
    const wide = near ? .5 : 1.9, thick = near ? .030 : .012;
    const at = [from[0]+ahead*look[6]+(random()-.5)*wide, thick*(random()+random()+random()-1.5)*1.6, from[2]+ahead*look[8]+(random()-.5)*wide], orbit = Math.hypot(at[0], at[2]);
    if (orbit < 1.27 || orbit > 2.32 || orbit > 1.765 && orbit < 1.895) continue;
    add(at, Math.min(near ? .0085 : .016, (near ? .00042 : .0009)*random()**-.43));
  }
  // Pieces of the crust that the planet has lost. They circle low over the ground.
  for (let i=0; i<900; i++) {
    const { from } = way[Math.floor(random()**1.5*way.length*.6)], a = 6.283*random(), lift = 1.03+.30*random()**1.6;
    const aside = Math.atan2(from[2], from[0])+(random()-.5)*2.6, high = .75*Math.cos(a)*Math.sqrt(random());
    const at = [Math.cos(aside)*Math.cos(high), Math.sin(high), Math.sin(aside)*Math.cos(high)].map(v => v*lift);
    if (Math.abs(at[1]) < .05) continue;
    add(at, .0022+.020*random()**5, (freshFrom+random()*(kinds-freshFrom))/kinds);
  }
  return stones;
}

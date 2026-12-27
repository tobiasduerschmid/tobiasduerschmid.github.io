import { bridgeSun, rescueSun, sunlight, sunlightShader } from './scene-sun.mjs';

// A tilted belt recedes over the top of the window before it reaches the sun.
// The extra margin lets whole fragments leave the 1600 × 900 frame before wrap.
const margin = 60;
const span = 1600 + 2 * margin;

function fragments() {
  let seed = 79;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const rocks = Array.from({ length: 216 }, () => {
    const size = 1.18 + 13 * random() ** 5;
    const pitch = .41 + .1 * random();
    const altitude = 973 + 137 * (random() - random());
    // At nearly equal orbital velocity the nearest rocks cross the view fastest.
    const speed = (96 + random() * 25) / (2 + 28 / size);
    return { origin: random() * span, altitude, pitch, speed, size };
  });
  return rocks.sort((a,b) => a.size - b.size);
}

const rocks = fragments();
const placesFor = stones => new Float32Array(stones.length * 3);
const positions = placesFor(rocks);

// Feed both renderers from the same projection, including on a seek or pause.
function project(time, stones = rocks, places = positions) {
  for (let i = 0; i < stones.length; i++) {
    const { origin, altitude, pitch, speed, size } = stones[i];
    const x = (origin + time * speed) % span - margin;
    places[3*i] = x;
    places[3*i+1] = altitude + pitch * (x - bridgeSun[0]);
    places[3*i+2] = size;
  }
}

// The tangent line bounds the visible sky above the nearby ocean's curved limb.
const tilt = .187;
const horizon = x => 627 + tilt * (x - 1030);

// Camera space looks toward positive Z. Mesh detail increases with projected size.
export const driftVertex = `#version 300 es
precision highp float;
layout(location = 0) in vec3 point;
layout(location = 1) in vec3 projected;
uniform float time;
uniform float phase;
out vec3 eye;
out vec3 rock;
flat out float seed;
out vec3 surface;

float hash(float i) {
  float x = fract(i * .1031);
  x *= x + 33.33;
  return fract(x * (x + x));
}

mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

// Rotate about one inertial axis. Advancing three Euler angles independently
// would continuously change the spin rate of an unpowered fragment.
vec3 tumble(vec3 p, float id, float angle) {
  vec3 axis = normalize(vec3(hash(id+29.)-.5, .31+hash(id+31.), hash(id+39.)-.5));
  float c = cos(angle);
  return p*c + cross(axis,p)*sin(angle) + axis*dot(axis,p)*(1.-c);
}

// Split along two oblique fault planes. The low ridges run continuously
// across triangle boundaries and the finer fractured edges break the outline.
vec3 fragmentShape(vec3 p, float id) {
  float fault = dot(p,vec3(.54,.82,-.19));
  float wedge = dot(p,vec3(-.18,.62,.76));
  float ridge = abs(sin(3.7*fault + .97*id + 2.4*p.z));
  float seam = abs(sin(7.*wedge + 4.*p.x + id));
  float coarse = .10*sin(5.1*p.x+id)*cos(4.7*p.z-id) + .085*sin(4.*p.y-id);
  float chip = hash(dot(p,vec3(471.2,157.1,391.8)) + id);
  float crater = length(p - normalize(vec3(cos(id),.2,sin(id))));
  float hollow = .109*(1.-smoothstep(.0,.36,crater));
  float lip = .043*(1.-smoothstep(.0,.072,abs(crater-.39)));
  float relief = .77 + coarse + .15*ridge + .075*seam + .047*chip + lip - hollow;
  vec3 shape = p * relief;
  shape -= vec3(.54,.82,-.19) * max(0.,fault - .63) * .79;
  shape += vec3(-.18,.62,.76) * max(0.,-wedge - .5) * .68;
  shape.y *= .50 + .34*hash(id+9.);
  shape.x *= 1. + .44*hash(id+17.);
  shape.z *= .61 + .45*hash(3.*id);
  return shape;
}

void main() {
  float id = float(gl_InstanceID) + 87.*phase + 3.;
  seed = hash(id+7.1);
  float depth = 2. + 28./projected.z + seed;
  float speed = .13 + .22*hash(id+2.);
  vec3 center = vec3((projected.xy-vec2(800.,450.))/800.,1.)*depth;
  rock = fragmentShape(point,id);
  vec3 local = rock * (projected.z*depth/800.);
  local.yz *= turn(id*.76);
  local.xy *= turn(seed*2.8);
  local.xz *= turn(id);
  local = tumble(local,id,time*speed*(seed < .5 ? -1. : 1.));
  eye = center + local;
  surface = center;
  gl_Position = vec4(eye.x,eye.y/.5625,eye.z*1.04-2.,eye.z);
}`;

export const driftFragment = `#version 300 es
precision highp float;
in vec3 eye;
in vec3 rock;
flat in float seed;
in vec3 surface;
${rescueSun}
uniform float time;
uniform sampler2D glass;
uniform sampler2D basalt;
uniform vec2 resolution;
out vec4 color;
${sunlightShader}

// Sample the material in object space. Normals select overlapping projections
// so the cracks stay attached even when a boulder turns end-on.
float stone(vec3 p, vec3 normal) {
  vec3 weight = normal*normal;
  weight *= weight;
  weight /= max(.00001,weight.x+weight.y+weight.z);
  vec3 q = p*.089 + seed;
  return dot(weight,vec3(texture(basalt,q.yz).r,texture(basalt,q.zx).r,texture(basalt,q.xy).r));
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  if (texture(glass,uv).a < .96) discard;
  vec2 p = uv*vec2(1600.,900.);
  if (p.y < ${horizon(0)} + ${tilt}*p.x) discard;
  vec2 toSun = planetSun(0.,time) - p;
  float glare = 1./(1. + dot(toSun,toSun)/(280.*280.));
  vec3 sky = vec3(.22,.5,.91);

  vec3 dx = dFdx(eye), dy = dFdy(eye);
  vec3 face = normalize(cross(dy,dx));
  vec3 view = normalize(-eye);
  vec3 raw = normalize(cross(dFdy(rock),dFdx(rock)));
  float stoneHeight = stone(rock,raw);
  float grain = stoneHeight - .32;
  vec3 across = cross(dy,face), up = cross(face,dx);
  float det = dot(dx,across);
  vec3 slope = dFdx(stoneHeight)*across + dFdy(stoneHeight)*up;
  vec3 n = normalize(face - .0028*sign(det)*slope/max(.0000001,abs(det)));
  // A low sun picks out the broken rim. The planet lights the underside,
  // leaving cavities on the night side a deep indigo.
  vec3 key = normalize(vec3(toSun,575.));
  vec3 ocean = normalize(vec3(.13,-.97,-.31));
  float lit = max(0.,dot(n,key));
  float edge = pow(1.-clamp(dot(face,view),0.,1.),3.);
  vec3 axis = normalize(eye-surface);
  float contact = smoothstep(-.49,.34,dot(axis,key));
  float frost = max(0.,dot(n,ocean));
  float value = clamp(.62 + 1.72*grain + .36*seed,.22,1.2);
  float glint = pow(max(0.,dot(n,normalize(key+view))),18.);
  vec3 cold = sky*(.043 + .41*frost) + vec3(.043,.032,.046);
  float wrap = pow(1. - max(0.,dot(axis,view)),3.);
  vec3 light = vec3(1.,.64,.34)*(lit*1.22 + .69*edge*contact + .28*wrap + glint*.54)*contact;
  vec3 direct = light*value + vec3(.33,.18,.112)*glare*glare;
  // Sunlight and the light of the sunlit ocean both pass the collector.
  vec3 radiance = (cold*value + direct)*sunlight();
  radiance += vec3(.071,.061,.13)*smoothstep(5.,23.,eye.z);
  color = vec4(radiance,1.);
}`;

function facetedSphere(level) {
  const coordinates = [];
  function middle(a, b) {
    const sum = a.map((v, i) => v + b[i]);
    const length = Math.hypot(...sum);
    return sum.map(v => v / length);
  }
  function triangle(a, b, c, level) {
    if (!level) return coordinates.push(...a, ...b, ...c);
    const ab = middle(a, b);
    const ac = middle(a, c);
    const bc = middle(b, c);
    triangle(a, ab, ac, level - 1);
    triangle(b, bc, ab, level - 1);
    triangle(c, ac, bc, level - 1);
    triangle(ab, bc, ac, level - 1);
  }
  for (const x of [1, -1]) {
    for (const y of [1, -1]) {
      for (const z of [1, -1]) triangle([x, 0, 0], [0, y, 0], [0, 0, z], level);
    }
  }
  return new Float32Array(coordinates);
}

/** STONES are other rocks than those of the game, as `fragments` makes them, from the smallest to the largest. Their FINEST says how often the triangles of the largest are divided. */
export function debrisField(gl, pass, stones = rocks) {
  if (!pass) return () => {};
  const places = stones === rocks ? positions : placesFor(stones);
  const layers = [facetedSphere(1), facetedSphere(2), facetedSphere(stones.finest ?? 3)];
  const ends = [3, 7, Infinity].map(size => stones.filter(rock => rock.size < size).length);
  const points = new Float32Array(layers.reduce((size,layer) => size+layer.length, 0));
  let offset = 0;
  for (const layer of layers) {
    points.set(layer,offset);
    offset += layer.length;
  }
  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  gl.bufferData(gl.ARRAY_BUFFER, places.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribDivisor(1, 1);
  gl.bindVertexArray(null);
  let fallenLocation;
  return (seconds, fallen = 0) => {
    project(seconds, stones, places);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, places);
    gl.useProgram(pass.program);
    fallenLocation ??= gl.getUniformLocation(pass.program, 'fallen');
    gl.uniform1f(fallenLocation, fallen);
    gl.uniform1i(pass.uniforms.glass, 0);
    gl.uniform1i(pass.uniforms.basalt, 1);
    gl.uniform1f(pass.uniforms.time, seconds);
    gl.uniform2f(pass.uniforms.resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    let first = 0;
    let instance = 0;
    for (const [i,layer] of layers.entries()) {
      gl.uniform1f(pass.uniforms.phase,i);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, instance * 3 * places.BYTES_PER_ELEMENT);
      gl.drawArraysInstanced(gl.TRIANGLES,first,layer.length/3,ends[i] - instance);
      first += layer.length/3;
      instance = ends[i];
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}

/** Draw into the software player's clipped glass in 1600 × 900 canvas coordinates. */
export function drawDrift(ctx, time, count = 0) {
  project(time);
  ctx.translate(0, 900);
  ctx.scale(1, -1);
  ctx.beginPath();
  ctx.moveTo(0, horizon(0));
  ctx.lineTo(1600, horizon(1600));
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.clip();
  const warmth = sunlight(count);
  const fill = warmth;
  const blue = `rgb(${69*fill} ${84*fill} ${120*fill})`;
  const grey = `rgb(${79*fill} ${80*fill} ${98*fill})`;
  const amber = `rgb(${255*warmth} ${173*warmth} ${102*warmth})`;
  const ochre = `rgb(${157*warmth} ${96*warmth} ${62*warmth})`;
  for (let i = 0; i < rocks.length; i++) {
    const x = positions[3*i], y = positions[3*i+1], r = positions[3*i+2];
    if (x < -2*r || y > 900+2*r || y < horizon(x)-2*r) continue;
    // Angular fragments tumble beneath a light fixed in the sky.
    const angle = i * 2.4 + time * (i % 2 ? -.19 : .24);
    const c = Math.cos(angle), s = Math.sin(angle);
    if (r < 2) {
      ctx.fillStyle = i % 3 ? grey : ochre;
    } else {
      const light = Math.atan2(bridgeSun[1] - y, bridgeSun[0] - x);
      const dx = Math.cos(light) * r, dy = Math.sin(light) * r;
      const ramp = ctx.createLinearGradient(x-dx, y-dy, x+dx, y+dy);
      ramp.addColorStop(0, blue);
      ramp.addColorStop(.29, '#151523');
      const shadow = .66 + .11 * Math.cos(light - angle);
      ramp.addColorStop(shadow, '#302131');
      ramp.addColorStop(shadow + .05, ochre);
      ramp.addColorStop(1, amber);
      ctx.fillStyle = ramp;
    }
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      const radius = r * (.91 + .19 * Math.sin(i + j*2.6));
      const u = Math.cos(a) * radius * 1.17, v = Math.sin(a) * radius * .84;
      ctx.lineTo(x + u*c - v*s, y + u*s + v*c);
    }
    ctx.fill();
    if (r > 5) {
      ctx.fillStyle = 'rgba(4, 9, 24, .38)';
      ctx.beginPath();
      ctx.moveTo(x - .9*r*c, y - .9*r*s);
      ctx.lineTo(x + .67*r*s, y - .67*r*c);
      ctx.lineTo(x + .52*r*c, y + .52*r*s);
      ctx.lineTo(x - .35*r*s, y + .35*r*c);
      ctx.fill();
    }
  }
}

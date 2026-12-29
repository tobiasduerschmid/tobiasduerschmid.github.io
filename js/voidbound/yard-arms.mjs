import { beaconVertex, beaconFragment } from './yard-beacons.mjs';
import { yardSpace } from './yard-space.mjs';
import { createTerrain } from './yard-terrain.mjs';
import { createShuttle } from './yard-shuttle.mjs';
import { stationMembers } from './yard-station.mjs';
import { armReleased, launchAt } from './launch.mjs';
import { createLiftOff } from './lift-off.mjs';
import { yardMaterials } from './yard-materials.mjs';
import { hasFilmDetail } from './film-detail.mjs';

// The arm bases are surveyed against the 1672 × 941 dock. Positive Z extends
// out toward the camera. Each torch follows a separate seam on the hull.
const gantries = [
  { base: [411, 532, 27], reach: [100, 113], cycle: 4.63, radius: 11, direction: 1, offset: .4,
    seam: [[523, 437], [554, 439], [585, 440], [620, 440]] },
  { base: [1061, 525, 19], reach: [81, 86], cycle: 5.92, radius: 9.3, direction: -1, offset: 3.1,
    seam: [[907, 417], [944, 408], [989, 411], [1024, 400]] },
  { base: [1254, 511, 24], reach: [89, 92], cycle: 5.28, radius: 8.2, direction: -1, offset: 6.6,
    seam: [[1086, 400], [1132, 392], [1179, 388], [1201, 383]] },
];

const tau = 2 * Math.PI;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const delta = (a, b) => add(b, a, -1);
const unit = a => scale(a, 1 / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => add(a, delta(a, b), t);
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Integrating symmetric throttle ramps gives a constant-speed weld pass.
// Both velocity and acceleration go to zero before reversing the carriage.
function traverse(phase, ramp) {
  const t = Math.min(phase, 1 - phase);
  const u = clamp(t / ramp);
  const eased = t < ramp ? ramp * u ** 3 * (1 - .5 * u) : t - .5 * ramp;
  return phase < .5 ? eased / (1 - ramp) : 1 - eased / (1 - ramp);
}

// Travel on the workpiece, retract the torch and return to the next seam.
// Offsets stagger the three cycles and leave the welds overlapping in time.
function torch(arm, time, berthed) {
  const shot = (time + arm.offset) / arm.cycle;
  const t = shot - Math.floor(shot);
  const lift = traverse((t - .65) / .1, .4) - traverse((t - .9) / .1, .4);
  const travel = traverse(t / .645, .17) - traverse((t - .69) / .266, .32);
  const seam = arm.seam;
  const u = 1 - travel;
  const at = i => u ** 3 * seam[0][i] + 3 * u * travel * (u * seam[1][i] + travel * seam[2][i]) + travel ** 3 * seam[3][i];
  const heat = smooth(t / .051) * (1 - smooth((t - .593) / .052));
  // Shut the arc off first, then fold the arm away from the hull.
  const away = berthed ? 0 : armReleased(gantries.indexOf(arm), time);
  const [x, y] = [arm.base[0] + 74 * arm.direction, arm.base[1] - 34];
  return [at(0) + away*(x-at(0)), at(1) + lift*17 + away*(y-at(1)-lift*17), lift * 22 * (1-away), heat * (1 - smooth(away * 30))];
}

export function weldLights(seconds, berthed) {
  return gantries.flatMap(arm => torch(arm, seconds, berthed));
}

// Two rigid links meet at the intersection of two spheres. The bend vector
// fixes the plane of the elbow and lets the shoulder pivot around the base.
function solve(arm, tip, time) {
  const { base, direction, reach: [upper, forearm] } = arm;
  const swivel = .54 + .13 * Math.sin(time * 1.7 + arm.offset);
  const wrist = add(tip, [-direction * Math.sin(swivel), Math.cos(swivel), .35], 31);
  const path = delta(base, wrist);
  const span = Math.hypot(...path);
  const x = unit(path);
  const hinge = unit(cross(x, [0, -1, .97 + .23 * Math.cos(time * 1.1)]));
  const y = cross(hinge, x);
  const along = (upper ** 2 + span ** 2 - forearm ** 2) / (2 * span);
  const bend = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const elbow = add(add(base, x, along), y, bend);
  return { wrist, elbow, pin: scale(hinge, -direction) };
}

const projection = `
${yardSpace}
uniform float time;
vec4 project(vec3 p) {
  // A wrist at the workpiece follows the local depth of the keel. The
  // plinth underneath it follows the lower deck instead.
  float depth = 1842.*dockFocal/(2316.-p.x);
  float rail = smoothstep(454.,518.,p.y);
  float near = mix(dockFocal/depth,surveyScale,rail);
  vec2 offset = dolly(time)*near;
  // The climb is long enough to show that the arms stand on the rail.
  offset.y += takeoff.climb*surveyScale;
  vec2 xy = ((p.xy-offset*vec2(1.,-1.))/dockCenter - 1.)*vec2(1.,-1.);
  return shiftLens(vec4(xy,-p.z/240.,1.));
}`;

const metalVertex = `#version 300 es
precision highp float;
${projection}
layout(location=0) in vec3 samplePoint;
layout(location=1) in vec3 origin;
layout(location=2) in vec3 lengthAxis;
layout(location=3) in vec3 widthAxis;
layout(location=4) in vec3 heightAxis;
layout(location=5) in vec3 section;
layout(location=6) in vec4 torch;
out vec3 point;
out vec3 local;
flat out vec4 arc;
flat out float finish;
#ifdef FILM_DETAIL
flat out vec3 beamSize;
#endif
uniform bool depthOnly;
void main() {
  vec3 p = samplePoint;
  if (section.y > .5) p.yz /= max(.79,max(abs(p.y),abs(p.z)));
  p.yz *= mix(1.,section.z,p.x);
  point = origin + mat3(lengthAxis,widthAxis,heightAxis) * p;
  if (torch.w < 0.) {
    // The gantries share the real carrier's depth buffer. The far support
    // arches and moving lift remain occluded by its keel and engine bells.
    point = moveCrane(point,torch.w,time);
    gl_Position = yardClip(point,time);
    // Keep the lift and trolley out of the static shadow map.
    if (depthOnly) gl_Position = torch.w == -1. ? vec4(lightSpace(point),1.) : vec4(2.,2.,2.,1.);
  } else gl_Position = project(point);
  local = p*vec3(length(lengthAxis),length(widthAxis),length(heightAxis));
#ifdef FILM_DETAIL
  beamSize = vec3(length(lengthAxis),length(widthAxis),length(heightAxis));
#endif
  arc = torch;
  finish = section.x;
}`;

const weldVertex = `#version 300 es
precision highp float;
${projection}
layout(location=1) in vec4 line;
layout(location=2) in vec4 light;
out vec2 q;
flat out vec4 lamp;
void main() {
  vec2 corners[] = vec2[6](vec2(0),vec2(1,0),vec2(1),vec2(0),vec2(1),vec2(0,1));
  vec2 along = line.zw;
  vec2 side = normalize(vec2(-along.y,along.x))*light.x;
  q = corners[gl_VertexID] * 2. - 1.;
  lamp = light;
  gl_Position = project(vec3(line.xy + mat2(along,side)*q,0.));
}`;

const weldFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in vec4 lamp;
out vec4 color;
void main() {
  vec3 light;
  if (lamp.z > .5) {
    vec2 p = q*vec2(84.,43.);
    float r = length(p);
    vec3 gold = vec3(1.,.35,.046);
    light = gold * (.69*exp(-r*.069) + .39*exp(-abs(p.x)*.045-abs(p.y)*1.58));
    light += vec3(.52,.74,1.)*exp(-.038*r*r);
    light += vec3(1.) * exp(-r*.44);
  } else {
    float r = dot(q,q);
    light = mix(vec3(1.,.312,.06),vec3(1.,.9,.38),lamp.w) * exp(-r*2.3);
  }
  color = vec4(light*lamp.y,0.);
}`;

const steel = 0, paint = 1, chrome = 2, rubber = 3, stripes = 4, amber = 5, blue = 6;
const normal = [0, 0, 1];

// One chamfered cylinder supplies links, ram barrels, cables and journal bearings.
// Each instance stores its local axes, surface finish, taper and work light.
function mechanism(parts, arm, time, tip, detailed) {
  const { base, radius: r } = arm;
  const { wrist, elbow, pin } = solve(arm, tip, time);
  function beam(a, b, width, height, finish, up = normal, taper = 1, box = false) {
    const axis = delta(a, b);
    const y = unit(cross(up, axis));
    const z = cross(unit(axis), y);
    parts.push(...a, ...axis, ...scale(y, width), ...scale(z, height), finish, +box, taper, ...tip);
  }
  function rod(a, b, radius, finish, up, taper) {
    beam(a, b, radius, radius, finish, up, taper);
  }
  function bearing(point, radius) {
    const at = offset => add(point, pin, radius * offset);
    const across = unit(delta(base, wrist));
    rod(at(-1.15), at(1.12), radius, paint, across);
    rod(at(.88), at(1.29), radius * .87, steel, across);
    rod(at(1.27), at(1.35), radius * .64, chrome, across);
    rod(at(1.33), at(1.46), radius * .47, steel, across);
    rod(at(1.44), at(1.52), radius * .25, rubber, across);
    const lateral = cross(pin, across);
    for (let i = 0; i < 6; i++) {
      const a = tau * i / 6;
      const bolt = add(add(at(1.32), across, Math.cos(a) * radius * .69), lateral, Math.sin(a) * radius * .69);
      rod(bolt, add(bolt, pin, .83), radius * .069, chrome, across);
    }
    if (!detailed) return;
    // Split collar, grease shields, concentric seals and recessed journals.
    rod(at(-.93),at(-.74),radius*1.031,steel,across);
    rod(at(.49),at(.66),radius*1.044,steel,across);
    rod(at(-.72),at(-.64),radius*1.035,chrome,across);
    rod(at(.86),at(.96),radius*.991,rubber,across);
    rod(at(1.52),at(1.57),radius*.198,chrome,across);
    for (let i=0; i<8; i++) {
      const angle = tau*(i+.5)/8;
      const socket = add(add(at(1.28),across,Math.cos(angle)*radius*.81),lateral,Math.sin(angle)*radius*.81);
      rod(socket,add(socket,pin,.48),radius*.078,rubber,across);
    }
  }

  function link(a, b, size) {
    const side = unit(cross(pin, delta(a, b)));
    const station = (t, y = 0, z = 0) => add(add(mix(a, b, t), side, y * size), pin, z * size);
    beam(a, b, size, size * .68, paint, pin, .73, true);
    beam(station(.18, 0, .67), station(.77, 0, .59), size * .49, size * .12, steel, pin, .78, true);
    beam(station(.23, 0, .78), station(.42, 0, .75), size * .37, size * .05, stripes, pin, 1, true);
    // A protectively sleeved oil line and the black return hose.
    const sleeve = station(.08, -1.16, .33);
    const end = station(.94, -1.04, .33);
    rod(sleeve, end, size * .148, chrome);
    rod(sleeve, mix(sleeve, end, .53), size * .267, steel);
    rod(mix(sleeve, end, .48), mix(sleeve, end, .56), size * .304, paint);
    const cable = [station(.01, .48, -.28), station(.19, 1.12, -.24), station(.74, 1.07, -.21), station(.96, .41, -.21)];
    for (let i = 1; i < cable.length; i++) rod(cable[i - 1], cable[i], size * .113, rubber);
    if (!detailed) return;
    // Two protected feed lines route around the elbow. Segments move with
    // both rigid links, so their sockets stay attached during retraction.
    for (const z of [.32,.61]) {
      let last = station(.07,.69,z);
      for (let i=1; i<=9; i++) {
        const u = i/9;
        const next = station(.07+.86*u,.69+.55*Math.sin(Math.PI*u),z+.15*Math.sin(Math.PI*u));
        rod(last,next,.093*size,z>.4 ? steel : rubber,pin);
        last = next;
      }
    }
    for (const t of [.21,.48,.73]) {
      rod(station(t,-.91,.37),station(t,-1.16,.34),size*.104,steel,pin);
      beam(station(t,.51,.74),station(t,1.23,.72),size*.094,size*.123,steel,pin,.92,true);
      rod(station(t,-.59,.64),station(t,-.59,.81),size*.108,chrome,side);
    }
    for (let i=0; i<6; i++) {
      const t = .51+.037*i;
      beam(station(t,-.27,.719),station(t,.27,.719),size*.067,size*.081,chrome,pin,.88,true);
    }
  }

  const foot = add(base, [0, 1, 0], r * 1.41);
  rod(foot, base, 2.04 * r, steel, normal, .73);
  rod(foot, add(foot, [0, -1, 0], 3), 2.21 * r, paint);
  if (detailed) {
    rod(mix(foot,base,.21),mix(foot,base,.39),2.02*r,rubber);
    rod(mix(foot,base,.39),mix(foot,base,.51),1.93*r,chrome);
    for (const sign of [-1,1]) {
      const plate = add(foot,[sign,0,0],1.91*r);
      beam(add(plate,[0,0,1],-.86*r),add(plate,[0,0,1],1.1*r),3.1,3.8,steel,[0,1,0],1,true);
      rod(add(plate,[0,0,1],1.13*r),add(plate,[0,0,1],1.22*r),.12*r,amber,[1,0,0]);
    }
  }
  link(base, elbow, r);
  link(elbow, wrist, r * .79);
  // A fixed-length barrel on the upper link and a telescoping chrome rod
  // attached to the forearm. Both pivot as the elbow opens and closes.
  const anchor = add(mix(base, elbow, .46), pin, r * .92);
  const mount = add(mix(elbow, wrist, .31), pin, r * .92);
  const slide = unit(delta(anchor, mount));
  const cuff = add(anchor, slide, arm.reach[0] * .452);
  rod(cuff, mount, r * .132, chrome);
  rod(anchor, cuff, r * .193, steel);
  rod(add(cuff, slide, -3), cuff, r * .241, paint);
  for (const pivot of [anchor, mount]) {
    rod(add(pivot, pin, -r * .35), add(pivot, pin, r * .23), r * .316, steel, slide);
    rod(add(pivot, pin, r * .22), add(pivot, pin, r * .31), r * .18, chrome, slide);
  }
  bearing(base, r * 1.31);
  bearing(elbow, r * 1.11);
  bearing(wrist, r * .74);
  const nozzle = tip.slice(0, 3);
  rod(wrist, nozzle, r * .5, steel, normal, .136);
  rod(wrist, mix(wrist, nozzle, .61), r * .56, paint, normal, .68);
  rod(mix(wrist, nozzle, .65), mix(wrist, nozzle, .78), r * .34, chrome);
  rod(mix(wrist, nozzle, .88), nozzle, r * .19, blue);
  if (detailed) {
    for (let i=0; i<4; i++) {
      const t = .18+i*.105;
      rod(mix(wrist,nozzle,t),mix(wrist,nozzle,t+.053),r*(.61-t*.25),steel);
    }
    const gas = add(wrist,pin,.61*r);
    rod(gas,add(mix(wrist,nozzle,.73),pin,.35*r),r*.085,chrome);
  }
  const warning = add(elbow, pin, r * 1.7);
  rod(add(warning, pin, -r * .12), warning, r * .113, amber, slide);
  return warning;
}

// Emit hot metal from the torch's past position, so sparks in flight do not
// slide along the seam with the tool. Time is the film clock even on a seek.
function spray(lights, arm, tip, warning, time, berthed) {
  const power = tip[3] * (.89 + .04 * Math.sin(time * 7 + arm.offset) + .025 * Math.sin(time * 13));
  lights.push(tip[0], tip[1], 84, 0, 43, power, 1, 0);
  const beacon = .42 + .32 * Math.sin(arm.offset + time * 2.51);
  lights.push(warning[0], warning[1], 13, 0, 8, beacon * .69, 1, 0);
  // Droplets and dock are in nearly the same free fall. Only a small
  // relative acceleration remains, in projected pixels per second squared.
  const gravity = .32;
  for (let i = 0; i < 106; i++) {
    const clock = time + arm.offset + i * .731;
    const life = .31 + .38 * (.5 + .5 * Math.cos(i * 171.7));
    const age = clock % life;
    const fraction = age / life;
    const start = torch(arm, time - age, berthed);
    if (start[3] <= 0) continue;
    const burst = Math.floor(clock / life) * 5.13 + i * 39.7;
    const angle = .16 * Math.sin(burst * .56) + .96 * Math.sin(burst) - .11 * arm.direction;
    const speed = 109 + 61 * Math.sin(i * 112.4 + burst);
    const dx = speed * Math.sin(angle);
    const dy = speed * Math.cos(angle);
    const x = start[0] + age * dx;
    const y = start[1] + age * (dy + .5 * gravity * age);
    // An exposure ends at the current position. A newly born spark cannot
    // leave a trail inside the hull, or a halo after the torch pulled away.
    const halfExposure = .5 * Math.min(age, .034);
    const tx = dx * halfExposure;
    const ty = (dy + gravity * (age - halfExposure)) * halfExposure;
    const brightness = start[3] * (1 - fraction) ** 1.34 * (1 - smooth((y - arm.base[1]) / 9));
    if (halfExposure > 0 && brightness > 0) {
      lights.push(x - tx, y - ty, tx, ty, 1.32 - .53 * fraction,
        brightness * 1.73, 0, (1 - fraction) ** 4);
    }
  }
  for (let i = 1; i <= 12; i++) {
    const glow = torch(arm, time - i * .042, berthed);
    lights.push(glow[0], glow[1], 3, 0, 1.4, glow[3] * (1 - i / 13) * .47, 0, .04);
  }
}

function cylinder(structure = false) {
  const vertices = [];
  const profile = structure ? [[0,0],[0,1],[1,1],[1,0]] : [[0, 0], [0, .8], [.05, 1], [.95, 1], [1, .8], [1, 0]];
  const steps = structure ? 8 : 12;
  const ring = (j, i) => [profile[j][0], profile[j][1] * Math.cos(i * tau / steps), profile[j][1] * Math.sin(i * tau / steps)];
  for (let i = 0; i < steps; i++) {
    for (let j = 1; j < profile.length; j++) {
      const a = ring(j - 1, i), b = ring(j, i), c = ring(j, i + 1), d = ring(j - 1, i + 1);
      if (j < profile.length - 1) vertices.push(...a, ...b, ...c);
      if (j > 1) vertices.push(...a, ...c, ...d);
    }
  }
  return new Float32Array(vertices);
}

// Geometry uses attribute 0. The remaining attributes advance once per
// instance. Sparks instead expand their own quad from the vertex index.
function instances(gl, sizes, geometry, fixed) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  if (geometry) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  }
  const dynamic = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dynamic);
  if (fixed) gl.bufferData(gl.ARRAY_BUFFER, fixed, gl.STATIC_DRAW);
  const stride = sizes.reduce((sum, n) => sum + n, 0);
  let offset = 0;
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(i + 1, 1);
    offset += size;
  });
  gl.bindVertexArray(null);
  return (records = fixed) => {
    gl.bindVertexArray(vao);
    if (!fixed) {
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamic);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(records), gl.STREAM_DRAW);
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, geometry ? geometry.length / 3 : 6, records.length / stride);
  };
}

// Both backends use the same articulated geometry and particle birth times.
export function yardGeometry(seconds, { detailed = false, berthed = false } = {}) {
  const parts = [];
  const lights = [];
  for (const arm of gantries) {
    const tip = torch(arm, seconds, berthed);
    const warning = mechanism(parts, arm, seconds, tip, detailed);
    spray(lights, arm, tip, warning, seconds, berthed);
  }
  return { parts, lights };
}

export function createBerth(gl, compile, idle, textureLimit) {
  const shuttle = createShuttle(gl, compile);
  const terrain = createTerrain(gl,compile,textureLimit);
  const liftOff = createLiftOff(gl,compile);
  const occluders = compile(gl,'#version 300 es\nvoid main() {}',metalVertex);
  const hardware = compile(gl, yardMaterials, metalVertex);
  const weld = compile(gl, weldFragment, weldVertex);
  const halos = compile(gl, beaconFragment, beaconVertex);
  if (!occluders || !hardware || !weld || !halos) throw new Error('Shipyard shader unavailable');
  const attributes = [3, 3, 3, 3, 3, 4];
  const drawMetal = instances(gl, attributes, cylinder());
  const {members,lamps} = stationMembers(hasFilmDetail(gl));
  const drawBerth = instances(gl, attributes, cylinder(true), members);
  const drawLights = instances(gl,[4,2],null,lamps);
  const lights = idle ? () => new Float32Array(12) : weldLights;
  const drawSparks = instances(gl, [4, 4]);
  function cast() {
    gl.useProgram(occluders.program);
    gl.uniform1i(gl.getUniformLocation(occluders.program,'depthOnly'),1);
    drawBerth();
  }
  function draw(seconds,textures,shadow,berthed) {
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,shadow);
    gl.enable(gl.DEPTH_TEST);
    terrain.draw(seconds);
    gl.useProgram(hardware.program);
    gl.uniform1f(hardware.uniforms.time,seconds);
    gl.uniform4fv(hardware.uniforms.welders ??= gl.getUniformLocation(hardware.program,'welders[0]'),lights(seconds,berthed));
    gl.uniform1i(hardware.uniforms.shadowMap,4);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures.get('alloy'));
    gl.uniform1i(hardware.uniforms.alloy,1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, textures.get('basalt'));
    gl.uniform1i(hardware.uniforms.frame, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, textures.get('hull'));
    gl.uniform1i(hardware.uniforms.plating, 3);
    drawBerth();
    gl.useProgram(halos.program);
    gl.uniform1f(halos.uniforms.time,seconds);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    drawLights();
    if (launchAt('yard',seconds,{ berthed }).jets) liftOff(seconds);
    gl.depthMask(true);
    gl.bindVertexArray(null);
    if (idle) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ZERO);
      return;
    }
    const { parts, lights: sparks } = yardGeometry(seconds,{ detailed:true, berthed });
    shuttle(seconds);
    gl.useProgram(hardware.program);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, textures.get('machinery'));
    gl.clear(gl.DEPTH_BUFFER_BIT);
    drawMetal(parts);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.useProgram(weld.program);
    gl.uniform1f(weld.uniforms.time,seconds);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    drawSparks(sparks);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.activeTexture(gl.TEXTURE2);
  }
  return { cast, lightAndCastGround:terrain.lightAndCast, draw, lights, release:terrain.release };
}

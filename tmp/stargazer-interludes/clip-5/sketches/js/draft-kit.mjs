// What the scenes of the rough film share: builders with the signs of their group in lights on their backs, crowds of them, the little lamp, golden fans, and ways for a camera.
//
//   const friend = builder({ seed:3 });            friend.root, friend.swim(seconds, pose) as in clip 4's swimmer.mjs
//   friend.wear({ none:1 })                         the scattered blue-green lights that everybody has at first
//   friend.wear({ architects:.4 })                  its lights have run .4 of the way together to the sign. Several signs at once cross over into each other.
//   const many = crowd({ count:200, kind:'architects' }); many.stand(i, matrix); many.swim(seconds, pose)
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { swimming } from '/js/builder-stroke.mjs';
import { createSwimmer } from '/js/swimmer.mjs';

export const v3 = (...xyz) => new T.Vector3(...xyz);
export const ease = (from, to, x) => T.MathUtils.smoothstep(x, from, to);
export const mix = T.MathUtils.lerp;
/** Numbers between 0 and 1, always the same. */
export function lots(seed) { let n = seed; return () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0)/4294967296; }

const answer = await fetch('/assets/factions.json');
if (!answer.ok) throw Error('The signs of the three groups are missing');
export const factions = await answer.json(), kinds = Object.keys(factions);
export const colours = { none:[.16, .62, .95], ...Object.fromEntries(kinds.map(kind => [kind, factions[kind].color])) };

// --- Lights on a back --------------------------------------------------------------------------------------------------------
const { near1:body } = await model('builder');
/** The skin of the resting back: places [x, y, z] that look up. */
const back = Array.from({ length:body.attributes.position.count }, (_, i) => i).filter(i => body.attributes.normal.getY(i) > .15).map(i => ['getX', 'getY', 'getZ'].map(get => body.attributes.position[get](i)));
function onBack(x, z) {
  let best = back[0], least = Infinity;
  for (const place of back) { const far = (place[0] - x)**2 + (place[2] - z)**2 - .02*place[1]; if (far < least) { least = far; best = place; } }
  return [x, best[1] + .022, z];
}
const scattered = (() => { const lot = lots(71); return Array.from({ length:92 }, () => { const s = lot()*2 - 1, x = Math.sign(s)*Math.abs(s)**1.5*.85; return onBack(x, -.5 + (1.05 - .55*Math.abs(x))*lot()); }); })();
const lightShapes = Object.fromEntries(kinds.map(kind => {
  const { lights } = factions[kind], lot = lots(5), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(lights.flatMap(([x, z]) => onBack(x, z)), 3));
  shape.setAttribute('home', new T.Float32BufferAttribute(lights.flatMap((_, i) => scattered[i % scattered.length]), 3));
  // Lights that share a home are one light as long as they rest there.
  shape.setAttribute('own', new T.Float32BufferAttribute(lights.flatMap(([, , size, strong], i) => [size, lot(), i < scattered.length ? 1 : 0, strong]), 4));
  return [kind, shape];
}));
const riding = colour => new T.ShaderMaterial({
  uniforms:{ gather:{ value:1 }, halves:{ value:0 }, power:{ value:0 }, screen:{ value:360 }, colour:{ value:v3(...colour) }, plain:{ value:v3(...colours.none) } },
  transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  vertexShader:`
    ${swimming}
    attribute vec3 home; attribute vec4 own; uniform float gather, halves, power, screen; uniform vec3 colour, plain; varying vec3 light;
    void main() {
      ownTime = swim.x;
      float go = smoothstep(0., 1., clamp(gather*1.5 - .5*own.y, 0., 1.));
      vec3 rest = mix(home, position, go); float mine = halves == 0. ? 1. : smoothstep(.0, .05, halves*position.x); rest.y += .10*sin(3.14159*go);
      vec4 seen = modelViewMatrix*vec4(flex(grown(rest, 0.)), 1.);
      float scale = length(modelMatrix[0].xyz);
      seen.xyz *= 1. - .03*scale/max(length(seen.xyz), .1);
      gl_Position = projectionMatrix*seen;
      float px = mix(.012, .0125*own.x, go)*scale*projectionMatrix[1][1]*.5*screen/max(-seen.z, .05), core = max(px, .80*screen/360.);
      gl_PointSize = 6.*core;
      light = mine*mix(plain, colour, smoothstep(.2, .9, go))*power*mix(own.z, own.w, go)*pow(px/core, .8)*(.85 + .15*sin(ownTime*1.3 + 40.*own.y));
    }`,
  fragmentShader:'varying vec3 light; void main(){ vec2 p = 6.*(gl_PointCoord - .5); float r = dot(p, p); gl_FragColor = vec4(light*(exp(-1.1*r) + .10*exp(-.30*r))*step(r, 9.), 1.); }',
});

export function builder({ seed = 3, young = 0, size = 1.25 } = {}) {
  const one = createSwimmer({ seed, young }), stub = { uniforms:{}, vertexShader:'', fragmentShader:'' };
  // The skin hands its moving parts over to whoever asks with an empty shader.
  one.mesh.material.onBeforeCompile(stub);
  const signs = Object.fromEntries(kinds.map(kind => {
    const material = riding(colours[kind]), points = new T.Points(lightShapes[kind], material);
    for (const name of ['strokes', 'bonesOf', 'swim', 'laid', 'build', 'nicks']) material.uniforms[name] = stub.uniforms[name];
    points.frustumCulled = points.visible = false;
    points.renderOrder = 6;
    points.onBeforeRender = renderer => { material.uniforms.screen.value = renderer.getRenderTarget()?.height ?? 360; };
    one.root.add(points);
    return [kind, points];
  }));
  one.root.scale.setScalar(size);
  one.root.traverse(item => { if (item.isMesh) item.frustumCulled = false; });
  /** How far its lights have run together to each sign, and how bright they are. HALVES: cells only on the left half of the back, rays only on the right. SHARES: how bright each sign is. */
  function wear(gathered, power = 1.6, { halves = false, shares = {} } = {}) {
    const { none, ...own } = gathered;
    for (const [kind, points] of Object.entries(signs)) {
      const far = own[kind], { uniforms } = points.material;
      points.visible = far !== undefined || none && kind === 'architects';
      uniforms.gather.value = far ?? 0;
      uniforms.halves.value = halves ? { architects:-1, listeners:1 }[kind] ?? 0 : 0;
      uniforms.power.value = power*(far === undefined ? none ?? 0 : shares[kind] ?? 1);
    }
  }
  wear({ none:1 });
  return { ...one, wear };
}

// --- Crowds --------------------------------------------------------------------------------------------------------------------
/** The sign of a group as light on a black square that shows a back 2.4 wide, nose up. */
const signCard = kind => {
  const sheet = Object.assign(document.createElement('canvas'), { width:256, height:256 }), pen = sheet.getContext('2d'), [r, g, b] = colours[kind].map(v => Math.round(255*v)), at = v => 128 + 128*v/1.2;
  pen.fillStyle = '#000'; pen.fillRect(0, 0, 256, 256);
  pen.globalCompositeOperation = 'lighter';
  const dots = kind === 'none' ? scattered.map(([x, , z]) => [x, z, 1, 1]) : factions[kind].lights;
  for (const [x, z, size, strong] of dots) { const far = 4.6*Math.max(.7, size), light = .9*strong, glow = pen.createRadialGradient(at(x), at(z), 0, at(x), at(z), far); glow.addColorStop(0, `rgba(${r},${g},${b},${light})`); glow.addColorStop(.35, `rgba(${r},${g},${b},${light/2})`); glow.addColorStop(1, 'rgba(0,0,0,0)'); pen.fillStyle = glow; pen.fillRect(at(x) - far, at(z) - far, 2*far, 2*far); }
  return new T.CanvasTexture(sheet);
};
const cards = new Map(), cardOf = kind => cards.get(kind) ?? cards.set(kind, signCard(kind)).get(kind);
export function crowd({ count, kind = 'none', seed = 12, power = 2.4 }) {
  const school = createSwimmer({ seed, schoolSize:count }), square = new T.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI/2).translate(0, .16, 0);
  const signs = new T.InstancedMesh(square, new T.MeshBasicMaterial({ map:cardOf(kind), transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide, color:new T.Color(power, power, power) }), count), root = new T.Group();
  school.mesh.frustumCulled = signs.frustumCulled = false;
  signs.renderOrder = 6;
  root.add(school.root, signs);
  return { root, count, signs, mesh:school.mesh, swim:school.swim,
    stand(i, matrix) { school.mesh.setMatrixAt(i, matrix); signs.setMatrixAt(i, matrix); school.mesh.instanceMatrix.needsUpdate = signs.instanceMatrix.needsUpdate = true; } };
}

// --- Things --------------------------------------------------------------------------------------------------------------------
const glowing = (() => { const sheet = Object.assign(document.createElement('canvas'), { width:64, height:64 }), pen = sheet.getContext('2d'), glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [at, share] of [[0, 1], [.12, .55], [.4, .12], [1, 0]]) glow.addColorStop(at, `rgba(255,255,255,${share})`); pen.fillStyle = glow; pen.fillRect(0, 0, 64, 64); return new T.CanvasTexture(sheet); })();
export const halo = (colour, size) => { const sprite = new T.Sprite(new T.SpriteMaterial({ map:glowing, color:colour, transparent:true, depthWrite:false, blending:T.AdditiveBlending })); sprite.scale.setScalar(size); return sprite; };
/** The little lamp that goes through the story: an amber globe between rods. CROOKED: the first thing that a child built. */
export function littleLamp(size = .16, { crooked = false } = {}) {
  const root = new T.Group(), dark = new T.MeshStandardMaterial({ color:0x6b4a2c, metalness:.6, roughness:.5 }), globe = new T.Mesh(new T.SphereGeometry(size*.55, 20, 14), new T.MeshBasicMaterial({ color:new T.Color(1, .55, .16) })), shine = halo(new T.Color(1, .5, .15), size*9), light = new T.PointLight(0xffa24a, 1, 0, 2);
  // Of a crooked lamp the roof sits askew, and the rods follow it.
  const roof = v3(crooked ? .26*size : 0, .75*size, crooked ? .10*size : 0), leans = crooked ? .34 : 0, up = v3(0, 1, 0);
  for (let i = 0; i < 6; i++) {
    const a = i*Math.PI/3, foot = v3(size*.62*Math.cos(a), -.75*size, size*.62*Math.sin(a)), head = v3(size*.62*Math.cos(a), 0, size*.62*Math.sin(a)).applyAxisAngle(v3(0, 0, 1), -leans).add(roof), long = head.clone().sub(foot);
    const rod = new T.Mesh(new T.CylinderGeometry(size*.045, size*.045, long.length(), 6), dark); rod.position.copy(foot).add(head).multiplyScalar(.5); rod.quaternion.setFromUnitVectors(up, long.normalize()); root.add(rod);
  }
  const floor = new T.Mesh(new T.CylinderGeometry(size*.72, size*.72, size*.14, 6), dark), top = floor.clone(); floor.position.y = -.75*size; top.position.copy(roof); top.rotation.z = -leans; root.add(floor, top);
  root.add(globe, shine, light);
  return { root, light, shines(share, power = 6) { globe.material.color.setRGB(1, .55, .16).multiplyScalar(.02 + 9*share); shine.material.opacity = share; shine.visible = share > 0; light.intensity = power*share; } };
}
/** A half-round golden fan of radius 1 in the plane z = 0: ribs, a scalloped edge and a row of lights, as the Listeners' fans of clip 4. */
export function fanMaterial({ side = T.DoubleSide, clear = .94, lit = 1 } = {}) {
  const sheet = Object.assign(document.createElement('canvas'), { width:512, height:256 }), pen = sheet.getContext('2d'), rays = 17;
  const gold = pen.createRadialGradient(256, 256, 10, 256, 256, 250);
  for (const [at, colour] of [[0, '#4a2a08'], [.15, '#a5701c'], [.6, '#e0a43a'], [1, '#ffd673']]) gold.addColorStop(at, colour);
  pen.beginPath(); pen.moveTo(256, 256);
  for (let i = 0; i <= 160; i++) { const a = Math.PI*(1 + i/160), r = 236 + 9*Math.abs(Math.sin((rays - 1)*Math.PI*i/160)); pen.lineTo(256 + r*Math.cos(a), 256 + r*Math.sin(a)); }
  pen.closePath(); pen.fillStyle = gold; pen.fill();
  for (let i = 0; i < rays; i++) { const a = Math.PI*(1 + i/(rays - 1)); pen.strokeStyle = '#5b3408'; pen.lineWidth = 3; pen.beginPath(); pen.moveTo(256, 256); pen.lineTo(256 + 238*Math.cos(a), 256 + 238*Math.sin(a)); pen.stroke(); pen.fillStyle = '#fff3c4'; pen.beginPath(); pen.arc(256 + 238*Math.cos(a), 256 + 238*Math.sin(a), 4.5, 0, 7); pen.fill(); }
  const map = new T.CanvasTexture(sheet); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return new T.MeshBasicMaterial({ map, transparent:true, alphaTest:.3, side, opacity:clear, color:new T.Color(lit, lit, lit) });
}
export const fanShape = () => new T.PlaneGeometry(2, 1).translate(0, .5, 0);

/** A sheet to draw on, right in front of CAMERA: pen, 1280 x 720. sheet.draw(pen => ...) every picture, or sheet.root.visible = false. */
export function overlay(scene, camera) {
  const page = Object.assign(document.createElement('canvas'), { width:1280, height:720 }), pen = page.getContext('2d'), map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  const root = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map, transparent:true, depthTest:false, depthWrite:false, fog:false })), ahead = v3();
  root.renderOrder = 90; root.frustumCulled = false; root.visible = false; root.userData.throwsShadow = false; scene.add(root);
  return { root, pen, draw(paint) {
    pen.clearRect(0, 0, 1280, 720); pen.save(); paint(pen); pen.restore(); map.needsUpdate = true;
    const far = .5, high = 2*far*Math.tan(camera.fov*Math.PI/360);
    camera.updateMatrixWorld(); camera.getWorldDirection(ahead); root.position.copy(camera.position).addScaledVector(ahead, far); root.quaternion.copy(camera.quaternion); root.scale.set(high*camera.aspect, high, 1); root.visible = true;
  } };
}
/** Words on such a sheet, readable on any picture. */
export function write(pen, text, x, y, size = 30, colour = '#f4f1e6', share = 1, weight = 600) {
  if (share <= 0) return;
  pen.save(); pen.globalAlpha *= share; pen.font = `${weight} ${size}px system-ui, sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round'; pen.lineWidth = size*.22; pen.strokeStyle = 'rgba(2,6,14,.72)'; pen.strokeText(text, x, y); pen.fillStyle = colour; pen.fillText(text, x, y); pen.restore();
}

// --- What grows and swims ------------------------------------------------------------------------------------------------------
/** A bunch of seagrass, HIGH metres tall, that waves: grass.waves(seconds). */
export function seagrass(high = 1, { blades = 11, seed = 5, light = .5 } = {}) {
  const lot = lots(seed), root = new T.Group(), material = new T.MeshStandardMaterial({ color:0x3fae5c, emissive:0x1f8a3c, emissiveIntensity:light, roughness:.6, side:T.DoubleSide }), all = [];
  for (let i = 0; i < blades; i++) {
    const long = high*(.6 + .4*lot()), wide = high*(.028 + .02*lot()), shape = new T.PlaneGeometry(wide, long, 1, 9).translate(0, long/2, 0), rest = shape.attributes.position.array.slice(), blade = new T.Mesh(shape, material);
    for (let j = 0; j < rest.length; j += 3) rest[j] *= 1 - .9*(rest[j + 1]/long)**2;
    blade.rotation.y = 6.28*lot(); blade.position.set(high*.05*(lot() - .5), 0, high*.05*(lot() - .5)); root.add(blade); all.push({ blade, rest, long, lean:.10 + .30*lot(), late:6.28*lot() });
  }
  return { root, material, waves(seconds) { for (const { blade, rest, long, lean, late } of all) { const at = blade.geometry.attributes.position; for (let j = 0; j < at.count; j++) { const u = rest[3*j + 1]/long; at.setZ(j, rest[3*j + 2] + long*u*u*(lean + .16*Math.sin(seconds*1.3 + late - 2.4*u))); at.setX(j, rest[3*j]); } at.needsUpdate = true; } } };
}
/** A little fish: body, tail, one light eye. */
export function fish(long = .4, colour = 0x7fd6e8) {
  const root = new T.Group(), skin = new T.MeshStandardMaterial({ color:colour, emissive:colour, emissiveIntensity:.35, roughness:.4 }), body = new T.Mesh(new T.SphereGeometry(.5, 16, 10), skin), tail = new T.Mesh(new T.ConeGeometry(.26, .42, 4).rotateX(Math.PI/2).translate(0, 0, .16), skin), eye = new T.Mesh(new T.SphereGeometry(.05, 8, 6), new T.MeshBasicMaterial({ color:0x05080c }));
  body.scale.set(.26, .42, 1); tail.scale.x = .25; tail.position.z = .46; eye.position.set(.11, .07, -.32); const other = eye.clone(); other.position.x = -.11; root.add(body, tail, eye, other); root.scale.setScalar(long);
  return { root, swims(seconds) { tail.rotation.y = .6*Math.sin(seconds*11); body.rotation.y = .10*Math.sin(seconds*11 + 1); } };
}
/** A bed of flowers at PLACES [x, y, z, height, own number 0 to 1]. bed.opens(share) or bed.opens(i => share): 0 a bud, 1 wide open. */
export function flowers(places, { petal = 0xfff4ee, heart = 0xffb9a0, leaf = 0x2c7a48, size = .30, petals = 7 } = {}) {
  const many = places.length, root = new T.Group(), pose = new T.Object3D(), stem = new T.InstancedMesh(new T.CylinderGeometry(.016, .026, 1, 5).translate(0, .5, 0), new T.MeshStandardMaterial({ color:leaf, emissive:leaf, emissiveIntensity:.15, roughness:.8 }), many);
  const outline = [[0, 0], [.20, .28], [.27, .60], [.17, .88], [0, 1], [-.17, .88], [-.27, .60], [-.20, .28]], shape = new T.BufferGeometry(), at = [], tint = [], base = new T.Color(heart), tip = new T.Color(petal);
  const point = ([x, y]) => { at.push(x*size, y*size, size*(.20*y*y - .32*x*x)); const c = base.clone().lerp(tip, Math.min(1, y*2.2)); tint.push(c.r, c.g, c.b); };
  for (let i = 0; i < outline.length; i++) { point([0, .45]); point(outline[i]); point(outline[(i + 1) % outline.length]); }
  shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); shape.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, roughness:.6, emissive:petal, emissiveIntensity:.10 }), crown = new T.InstancedMesh(shape, material, many*petals), leaves = new T.InstancedMesh(new T.ConeGeometry(.045, .5, 4).translate(0, .25, 0), stem.material, many*3), turn = new T.Quaternion(), lean = new T.Quaternion(), up = v3(0, 1, 0), aside = v3(1, 0, 0);
  for (const mesh of [stem, crown, leaves]) { mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); }
  places.forEach(([x, y, z, high, own], i) => {
    pose.scale.set(1, high, 1); pose.position.set(x, y, z); pose.quaternion.identity(); pose.updateMatrix(); stem.setMatrixAt(i, pose.matrix);
    for (let k = 0; k < 3; k++) { pose.scale.setScalar(.7 + .6*own); pose.quaternion.setFromAxisAngle(up, 6.28*(own + k/3)).multiply(lean.setFromAxisAngle(aside, .55)); pose.updateMatrix(); leaves.setMatrixAt(3*i + k, pose.matrix); }
  });
  let drawn = '';
  return { root, material, places, opens(share) {
    const open = typeof share === 'function' ? places.map((place, i) => share(place, i)) : places.map(() => share), sum = open.map(v => v.toFixed(3)).join();
    if (sum === drawn) return; drawn = sum;
    places.forEach(([x, y, z, high, own], i) => { for (let k = 0; k < petals; k++) { const o = open[i]; pose.position.set(x, y + high, z); pose.quaternion.copy(turn.setFromAxisAngle(up, 6.28*(own*7 + k/petals))).multiply(lean.setFromAxisAngle(aside, .10 + (1.12 + .12*(k % 2))*o)); pose.scale.set((.55 + .75*o)*(.85 + .3*own), .85 + .3*own, .85 + .3*own); if (o < 0) pose.scale.setScalar(.0001); pose.updateMatrix(); crown.setMatrixAt(petals*i + k, pose.matrix); } });
    crown.instanceMatrix.needsUpdate = true;
  } };
}
/** A black point that has broken off, LONG metres: the thick end is jagged, at y = 0, the point is up. */
export function brokenPoint(long = 1, seed = 2) {
  const lot = lots(seed), sides = 9, steps = [0, .10, .28, .52, .76, .92, 1], at = [], jag = Array.from({ length:sides }, () => .16*lot() - .02), own = Array.from({ length:sides }, () => .82 + .36*lot());
  const place = (j, i) => { const t = steps[j], a = 6.2832*i/sides, r = .118*long*(1 - t)**.72*own[i % sides], y = t === 0 ? jag[i % sides]*long : t*long; return [r*Math.cos(a) + .10*long*t*t, y, .8*r*Math.sin(a)]; };
  for (let j = 0; j < steps.length - 1; j++) for (let i = 0; i < sides; i++) at.push(...place(j, i), ...place(j + 1, i), ...place(j, i + 1), ...place(j, i + 1), ...place(j + 1, i), ...place(j + 1, i + 1));
  for (let i = 0; i < sides; i++) at.push(0, .07*long, 0, ...place(0, i), ...place(0, i + 1));
  const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.computeVertexNormals();
  const mesh = new T.Mesh(shape, new T.MeshStandardMaterial({ color:0x020203, roughness:.20, metalness:.35, flatShading:true, side:T.DoubleSide })); mesh.castShadow = true;
  return mesh;
}

// --- Ways ----------------------------------------------------------------------------------------------------------------------
/** A soft way through [second, value …], at rest at its first and its last stop. */
export function way(...stops) {
  const slope = stops.map((stop, i) => i && i < stops.length - 1 ? stop.map((_, j) => (stops[i + 1][j] - stops[i - 1][j])/(stops[i + 1][0] - stops[i - 1][0])) : stop.map(() => 0));
  return time => {
    let i = stops.findIndex(stop => stop[0] > time); i = i < 0 ? stops.length - 1 : Math.max(1, i);
    const [a, b] = [stops[i - 1], stops[i]], long = b[0] - a[0], t = Math.min(1, Math.max(0, (time - a[0])/long)), u = t*t, w = u*t;
    return a.slice(1).map((v, j) => v*(2*w - 3*u + 1) + slope[i - 1][j + 1]*long*(w - 2*u + t) + b[j + 1]*(3*u - 2*w) + slope[i][j + 1]*long*(w - u));
  };
}
/** Puts a camera at AT, looking TO, with a lens of FOV degrees. APERTURE as in lens.mjs. */
export function look(camera, at, to, { fov = 40, roll = 0, aperture = 0, focus } = {}) {
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.position.set(...at); camera.up.set(0, 1, 0); camera.lookAt(...to); camera.rotateZ(roll); camera.updateMatrixWorld();
  camera.userData.aperture = aperture; camera.userData.focus = focus ?? camera.position.distanceTo(v3(...to));
}
/** The matrix of somebody at AT whose nose points along NOSE and whose back looks to BACK. */
export function facing(at, nose, back, size = 1, out = new T.Matrix4()) {
  const z = v3(...nose).normalize().negate(), x = v3(...back).cross(z).normalize(), y = z.clone().cross(x);
  return out.makeBasis(x, y, z).scale(v3(size, size, size)).setPosition(...at);
}
/** Puts a builder there. */
export function stands({ root }, at, nose, back, size = 1.25) { facing(at, nose, back, size).decompose(root.position, root.quaternion, root.scale); root.visible = true; }

/** The sign of a group as a drawing in lines, round X and Y with the radius R. */
export function drawSign(pen, kind, x, y, r) {
  const line = points => { pen.beginPath(); points.forEach(([a, b], i) => i ? pen.lineTo(x + a*r, y + b*r) : pen.moveTo(x + a*r, y + b*r)); pen.stroke(); }, dot = (a, b, size) => { pen.beginPath(); pen.arc(x + a*r, y + b*r, size*r, 0, 7); pen.fill(); };
  if (kind === 'architects') { for (const size of [1, .66, .33]) line(Array.from({ length:7 }, (_, i) => [size*Math.sin(i*Math.PI/3), size*Math.cos(i*Math.PI/3)])); dot(0, 0, .07); }
  if (kind === 'listeners') { dot(0, .75, .09); for (let i = 0; i < 9; i++) { const a = Math.PI*(1.12 + .76*i/8); line([[.18*Math.cos(a), .75 + .18*Math.sin(a)], [1.45*Math.cos(a), .75 + 1.45*Math.sin(a)]]); dot(1.6*Math.cos(a), .75 + 1.6*Math.sin(a), .055); } }
  if (kind === 'skeptics') for (const high of [-.75, -.25, .25, .75]) line(Array.from({ length:49 }, (_, i) => [-1.15 + 2.3*i/48, high + .14*Math.sin(i/48*Math.PI*5)]));
}

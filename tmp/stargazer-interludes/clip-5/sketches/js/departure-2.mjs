// The Listeners leave, second version. A longer lens: the star in its shell is enormous, the ships beside it are fine points on straight ways out from it,
// a few come past us, and one is near: tiny under a sail more than ten times as wide as the ship is long.
// The camera stands in the origin. Metres; the star is 1500 km away, which is a licence of the drawing: seen from here nothing changes if all of it were a million times larger.
import * as T from '/three/three.module.js';
import { heavens } from '/js/heavens.mjs';
import { risingShell } from '/js/building-shell.mjs';
import { parts } from '/js/voidbound/cathedral-shape.mjs';
import { createVessel } from '/js/vessel.mjs';
import { turned } from './departure-sail.mjs';
import { createHulls, createThreads } from './departure-ships.mjs';
import { createGlints, createSails, holds } from './departure-2-sail.mjs';

const SHIP = 1.2, FAR = 1.5e6, WIDE = 700, HANGS = 520, tau = Math.PI*2, v3 = (...p) => new T.Vector3(...p), degrees = Math.PI/180;
function sequence(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }

/** Places in the picture run from -1 to 1 across and from -.5625 to .5625 up. SHELL is the half angle under which one sees the shell.
 *  A ship is AT a place, so many metres FAR, and turned by STEERS degrees from the straight way out towards GOES, an angle in the picture. */
export const framings = {
  across:{ fov:31, star:[-.60, -.08], shell:13.5, sky:[.1, -.15, -.6], lean:.3,
    ship:{ at:[.20, -.10], far:2300, steers:30, goes:20, turn:.5 },
    more:[{ at:[.80, -.42], far:9000, turn:.2 }, { at:[.10, .46], far:16000, turn:1.1 }, { at:[-.93, .47], far:21000, turn:.7 }, { at:[.44, -.47], far:26000, turn:1.6 }] },
  through:{ glows:1.2, sail:.30, fov:34, star:[.16, .05], shell:10.5, sky:[.1, .3, 0], lean:.3,
    ship:{ at:[-.18, -.16], far:2300, steers:32, goes:205, turn:.9 },
    more:[{ at:[.80, -.36], far:9000, turn:.2 }, { at:[.62, .44], far:19000, turn:1.1 }, { at:[-.90, .42], far:15000, turn:.7 }, { at:[.36, -.48], far:27000, turn:1.6 }] },
  // From inside the cabin, over the wings of one of the crew, back to the star. INSIDE: how far above the ring of the crew and how far across the axis we stand,
  // how far beside the star that one hangs, in degrees round the axis, and how far we stand to the side.
  behind:{ fov:46, star:[-.14, .10], shell:18, sky:[.1, .4, 0], lean:.3, unseen:true, clear:1, mist:.07, lamp:.62,
    ship:{ inside:[7, -2, 20, 1.1], steers:34, goes:90 },
    more:[{ at:[-.93, -.44], far:9000, turn:.2 }, { at:[-.72, .46], far:14000, turn:1.1 }, { at:[.62, .44], far:23000, turn:.7 }] },
};

/** In open space the star shines into the water from one side, and the long lamp warms the middle of it. MIST: how much of both the water sends back; from inside, less. */
function deepWater({ root }, mist) {
  const { material } = root.children.find(({ renderOrder }) => renderOrder === -1), before = material.onBeforeCompile;
  const must = (text, from, to) => { if (!text.includes(from)) throw Error('The glass of the vessel has changed: ' + from); return text.replace(from, to); };
  material.customProgramCacheKey = () => 'vessel far, before the night';
  material.onBeforeCompile = shader => {
    before(shader);
    shader.fragmentShader = must(must(must(shader.fragmentShader, 'behind*=open_;', 'behind*=open_*' + (mist**3).toFixed(4) + ';'), '(sunLight*(.035+', `(sunLight*(.012+.19*exp(-(1.-dot(normalize(sunIn.xz+1e-5),vec2(flat_.y,-flat_.x))*side)*2.1)+`),
      'water+=round_*vec3(.24,.25,.17)*(1.-keep)*.5;', 'water+=round_*vec3(.62,.44,.24)*(1.-keep)+lampLight*vec3(.006,.075,.14)*(1.-side*side)*smoothstep(-8.,2.,vAt.y); water*=' + mist.toFixed(3) + ';');
  };
}

export async function createDeparture({ renderer, framing = framings.across }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(framing.fov, 16/9, framing.unseen ? .5 : 5, 4e6);
  camera.updateMatrixWorld();
  const open = Math.tan(framing.fov/2*degrees)*16/9, size = new T.Vector2(), random = sequence(11);
  const towards = ([x, y]) => v3(x*open, y*open, -1).normalize();
  const starWay = towards(framing.star), star = starWay.clone().multiplyScalar(FAR), radius = FAR*Math.sin(framing.shell*degrees), starLight = new T.Color(1, .80, .56).multiplyScalar(5);

  // The sky, for the picture and for what glass and metal mirror.
  const skyTurn = new T.Quaternion().setFromEuler(new T.Euler(...framing.sky)), around = new T.Scene(), sky = heavens({ renderer, turn:skyTurn });
  const disc = new T.Mesh(new T.SphereGeometry(radius*.62, 32, 16), new T.MeshBasicMaterial({ color:starLight.clone().multiplyScalar(2.2) }));
  await sky.ready;
  disc.position.copy(star);
  around.add(sky, disc);
  const cube = new T.WebGLCubeRenderTarget(512, { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  new T.CubeCamera(1, 4e6, cube).update(renderer, around);
  const painter = new T.PMREMGenerator(renderer);
  scene.environment = painter.fromCubemap(cube.texture).texture;
  scene.environmentIntensity = 2.2;
  painter.dispose();

  // The star in its shell. A rose window looks at us, a little from the side, as in the approved picture.
  const shell = await risingShell({ renderer }), rose = v3(...parts.rose[8].middle).normalize(), north = v3(0, 1, 0).addScaledVector(rose, -rose.y).normalize(), east = north.clone().cross(rose);
  const [beside, over] = framing.rose ?? [-.36, -.40], theirs = rose.clone().addScaledVector(east, beside).addScaledVector(north, over).normalize();
  const basis = (ahead, up) => { const x = up.clone().cross(ahead).normalize(); return new T.Matrix4().makeBasis(x, ahead.clone().cross(x), ahead); };
  const ours = starWay.clone().negate(), shellTurn = new T.Quaternion().setFromRotationMatrix(basis(theirs, north).multiply(basis(ours, v3(Math.sin(framing.lean), Math.cos(framing.lean), 0)).transpose()));
  const toShell = way => way.clone().applyQuaternion(shellTurn).toArray();
  const night = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(shellTurn.clone().invert()).premultiply(new T.Matrix4().makeRotationFromQuaternion(skyTurn).transpose()).premultiply(new T.Matrix4().makeScale(1, 1, -1))).elements;
  const stands = { eye:toShell(star.clone().multiplyScalar(-1/radius)), look:[v3(1,0,0), v3(0,1,0), v3(0,0,-1)].map(toShell), focal:800/open, sky:night, nights:.8,
    calm:.94, hems:1.12, starGain:.72, grain:1.35, vignette:0, exposure:1.05, corona:.25, halo:.30, glowing:.095, ribs:1.12, ember:.37, seams:.21, closest:(FAR*-starWay.z/radius - 1.1)*.9, ...framing.star_ };
  scene.add(shell.sheet);

  // Everybody flies straight away from the star, and every sail faces it.
  const away = place => place.clone().sub(star).normalize();
  const hidden = place => { const way = place.clone().normalize(), along = star.dot(way); return place.length() > along && star.clone().addScaledVector(way, -along).length() < radius*1.012; };
  const pose = ({ at, far, turn, steers = 0, goes = 0, crew = false }) => {
    const ship = towards(at).multiplyScalar(far), out = away(ship), side = v3(Math.cos(goes*degrees), Math.sin(goes*degrees), 0).addScaledVector(out, -out.x*Math.cos(goes*degrees) - out.y*Math.sin(goes*degrees)).normalize();
    out.multiplyScalar(Math.cos(steers*degrees)).addScaledVector(side, Math.sin(steers*degrees)).normalize();
    // Or it is the ring of its crew that stands AT that place.
    if (crew) ship.addScaledVector(out, -14.4*SHIP);
    return { ship, out, turn, wide:WIDE, seed:random(), scale:SHIP, at:ship.clone().addScaledVector(out, HANGS) };
  };
  /** The ship round the camera, see INSIDE. */
  function around_({ inside:[above, across, aside, sideways = 0], steers, goes }) {
    const own = pose({ at:framing.star, far:1, turn:0, steers, goes }), { out } = own, side = starWay.clone().addScaledVector(out, -starWay.dot(out)).normalize();
    const local = side.clone().applyQuaternion(turned(out, 0).invert());
    own.ship.set(0, 0, 0).addScaledVector(out, -(13 + above)).addScaledVector(side, across).addScaledVector(out.clone().cross(side), sideways);
    own.at.copy(own.ship).addScaledVector(out, HANGS);
    own.turn = Math.atan2(local.x, local.z) - (165 - aside)*degrees - 2.7;
    return own;
  }
  const one = framing.ship.inside ? around_(framing.ship) : pose(framing.ship), vessel = await createVessel();
  vessel.root.position.copy(one.ship);
  vessel.root.quaternion.copy(turned(one.out, one.turn + (framing.ship.roll ?? 2.7)));
  vessel.root.scale.setScalar(SHIP);
  deepWater(vessel, framing.mist ?? 1);
  vessel.root.children.find(({ material }) => material?.uniforms?.waterTint).material.uniforms.waterTint.value.setRGB(.026, .25, .58);
  const sun = new T.DirectionalLight(new T.Color(1, .76, .48), 20), shade = new T.HemisphereLight(0x4f74d8, 0x1a2a50, .9);
  sun.position.copy(one.ship).addScaledVector(starWay, 130);
  sun.target.position.copy(one.ship);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left:-52, right:52, top:52, bottom:-52, near:1, far:260 });
  sun.shadow.normalBias = .06;
  sun.shadow.bias = -.0004;
  // The sail throws the light of the star back on its ship, in gold.
  const back = new T.DirectionalLight(new T.Color(1, .60, .26), 5);
  back.position.copy(one.at);
  back.target.position.copy(one.ship);
  scene.add(vessel.root, sun, sun.target, shade, back, back.target);
  scene.userData.sun = sun;

  // A few ships in the middle, each with those that follow it on the same way: they stand in the picture on a line to the star.
  const middle = [], points = [];
  for (const first of framing.more) {
    const leads = pose(first), behind = leads.out.clone().negate();
    middle.push(leads);
    for (let far = first.far*2.3; far < FAR*.9; far *= 1 + .9*(first.far/far)**.35) {
      // On the line between the first one and the star.
      const along = leads.ship.clone().sub(star), ship = star.clone().addScaledVector(along, 1 - (far - first.far)/FAR/starWay.dot(along.clone().normalize().negate()));
      const inFront = ship.angleTo(starWay) < framing.shell*degrees*1.06;
      if (inFront) break;
      if (far > FAR*.3) points.push(ship);
      else middle.push({ ...leads, ship, out:away(ship), at:ship.clone().addScaledVector(away(ship), HANGS) });
    }
  }
  middle.sort((p, q) => q.ship.length() - p.ship.length());
  // The great sphere: ways out in all directions, evenly round the star, and one ship after the other on each of them.
  const ways = framing.ways ?? 64, waves = framing.waves ?? 30;
  for (let i = 0; i < ways; i++) {
    const y = 1 - 2*(i + .5)/ways, a = i*2.399963, r = Math.sqrt(1 - y*y), way = v3(r*Math.cos(a), y, r*Math.sin(a));
    // Who flies almost straight towards us would be a heap of points before the star.
    if (way.dot(starWay) < -.96) continue;
    for (let k = 0; k < waves; k++) {
      const place = way.clone().multiplyScalar(radius*(1.05 + .040*k + .0022*k*k)).add(star);
      if (place.length() > FAR*.25 && !hidden(place)) points.push(place);
    }
  }

  const about = { star, starLight, sky:cube.texture }, add = (mesh, order) => { mesh.renderOrder = order; scene.add(mesh); return mesh; };
  const glints = add(createGlints({ places:points, star, wide:WIDE, size, strength:framing.glints ?? 1 }), -80);
  glints.material.uniforms.shellFar.value = radius;
  add(createHulls({ poses:middle, wall:vessel.about.wall, ...about }), 0);
  add(createSails({ ...about, poses:middle, round:96, deep:12, panes:24 }), 3);
  if (!framing.unseen) add(createSails({ ...about, poses:[one], round:384, deep:64, panes:40, glows:framing.glows ?? 2.6, hull:[one.ship.clone().addScaledVector(one.out, -54), one.ship.clone().addScaledVector(one.out, 54)], hides:framing.sail ?? .40 }), 7);
  function rigging({ ship, at, out, turn, wide }, fine) {
    const q = turned(out, turn), light = [1.5, 1.0, .55];
    return (fine ? holds : holds.slice(0, 3)).map(({ at:[x, y, z], tip }) => {
      const l = Math.hypot(x, z);
      return { a:v3(4.4*x/l, 32.4, 4.4*z/l).multiplyScalar(SHIP).applyQuaternion(q).add(ship), b:v3(x, y, z).multiplyScalar(wide).applyQuaternion(q).add(at), wide:framing.unseen ? .011 : tip ? .30 : .16, light:tip ? light : light.map(c => c*.75) };
    });
  }
  add(createThreads(middle.filter(({ ship }) => ship.length() < 40000).flatMap(other => rigging(other)), { size }), 4);
  add(createThreads(rigging(one, true), { size }), 8);

  scene.userData.look = { warmth:0, vignette:.35, shade:0, haze:0, lampHaze:0, bloom:.32, clarity:.3 };
  console.info(points.length, 'points', middle.length, 'middle ships');
  function update({ seconds, fineness = 2 }) {
    renderer.getDrawingBufferSize(size);
    shell.paint(3 + seconds, stands);
    vessel.update({ seconds, sun, fineness, air:0, lamp:framing.lamp ?? 1.35, open:1, clear:framing.clear ?? 0, close:!!framing.unseen, drift:framing.unseen ? 1 : 0 });
    vessel.lamps[0].intensity *= framing.lamp ? 1 : 2.1;
    shade.intensity = 1.5;
  }
  return { scene, camera, update };
}

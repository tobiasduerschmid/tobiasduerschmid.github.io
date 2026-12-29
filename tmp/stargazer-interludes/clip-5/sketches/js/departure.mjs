// The Listeners leave: hundreds of ships of glass and water, each under a sail of leaf metal, going every way from their star.
// The camera stands in the origin, far out among them. Metres; the star is forty kilometres away and its shell eleven wide, which is a licence:
// really both are hundreds of thousands of times larger and farther. The picture of them is the same.
import * as T from '/three/three.module.js';
import { heavens } from '/js/heavens.mjs';
import { risingShell } from '/js/building-shell.mjs';
import { createVessel } from '/js/vessel.mjs';
import { createSails, turned } from './departure-sail.mjs';
import { createHulls, createThreads } from './departure-ships.mjs';

/** The ships are a little larger than the one that left the sea. */
const SHIP = 1.2, FAR = 32000, tau = Math.PI*2, v3 = (...p) => new T.Vector3(...p);
function sequence(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }

/** Places in the picture run from -1 to 1 across and from -.5625 to .5625 up. */
export const framings = {
  // The near ship crosses to the upper right under the lit side of its sail, the star stands low at the left. The sail stands 43 degrees off the light, as if it steered.
  across:{ fov:56, star:[-.66, -.25], shell:4900, ship:{ at:[-.005, -.085], far:150, lean:74, goes:27, wide:120, hangs:83, turn:.05, roll:2.7 }, sky:[.1, .3, 0], turns:[.35, .5, .1],
    more:[{ at:[-.41, .285], far:960 }, { at:[.24, -.42], far:1150 }],
    keep:[[.0,-.10,.16],[-.2,-.18,.14],[.2,.0,.14],[-.66,-.25,.24],[.6,.3,.2],[.7,.05,.2],[.78,-.3,.2],[-.42,.33,.22],[.24,-.42,.2]] },
  // A ship comes towards us. We look at the back of its sail, and the star shines through the metal in blue.
  through:{ fov:46, star:[.12, .06], shell:5100, ship:{ at:[-.10, -.10], far:290, lean:36, goes:215, wide:165, hangs:95, turn:1.2, roll:2.7 }, sky:[.1, .3, 0], turns:[.35, .5, .1],
    more:[{ at:[.74, -.34], far:1000 }], keep:[[-.45,0,.42],[.0,-.35,.4],[.12,.06,.2],[.74,-.34,.22]] },
};

/** In open space the star shines into the water from one side, and the long lamp warms the middle of it. */
function deepWater({ root }) {
  const { material } = root.children.find(({ renderOrder }) => renderOrder === -1), before = material.onBeforeCompile;
  const must = (text, from, to) => { if (!text.includes(from)) throw Error('The glass of the vessel has changed: ' + from); return text.replace(from, to); };
  material.customProgramCacheKey = () => 'vessel far, before the night';
  material.onBeforeCompile = shader => {
    before(shader);
    shader.fragmentShader = must(must(shader.fragmentShader, '(sunLight*(.035+', `(sunLight*(.012+.19*exp(-(1.-dot(normalize(sunIn.xz+1e-5),vec2(flat_.y,-flat_.x))*side)*2.1)+`),
      'water+=round_*vec3(.24,.25,.17)*(1.-keep)*.5;', 'water+=round_*vec3(.62,.44,.24)*(1.-keep)+lampLight*vec3(.006,.075,.14)*(1.-side*side)*smoothstep(-8.,2.,vAt.y);');
  };
}

export async function createDeparture({ renderer, framing = framings.across, count = 1700 }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(framing.fov, 16/9, 2, 160000);
  camera.updateMatrixWorld();
  const open = Math.tan(T.MathUtils.degToRad(framing.fov/2))*16/9;
  const towards = ([x, y]) => v3(x*open, y*open, -1).normalize();
  const starWay = towards(framing.star), star = starWay.clone().multiplyScalar(FAR), starLight = new T.Color(1, .80, .56).multiplyScalar(5);
  const random = sequence(11), size = new T.Vector2();

  // The sky, for the picture and for what glass and metal mirror.
  const shellTurn = new T.Quaternion().setFromEuler(new T.Euler(...framing.turns)), skyTurn = new T.Quaternion().setFromEuler(new T.Euler(...framing.sky));
  const around = new T.Scene(), sky = heavens({ renderer, turn:skyTurn }), disc = new T.Mesh(new T.SphereGeometry(framing.shell*.62, 32, 16), new T.MeshBasicMaterial({ color:starLight.clone().multiplyScalar(2.2) }));
  await sky.ready;
  disc.position.copy(star);
  around.add(sky, disc);
  const cube = new T.WebGLCubeRenderTarget(512, { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const eyes = new T.CubeCamera(1, 1e5, cube);
  eyes.update(renderer, around);
  const painter = new T.PMREMGenerator(renderer);
  scene.environment = painter.fromCubemap(cube.texture).texture;
  scene.environmentIntensity = 2.2;
  painter.dispose();

  // The star in its shell. Its painter wants the camera in the frame of the shell, and the same sky as ours.
  const shell = await risingShell({ renderer });
  const toShell = way => way.clone().applyQuaternion(shellTurn).toArray();
  const m = new T.Matrix4().makeRotationFromQuaternion(shellTurn.clone().invert()).premultiply(new T.Matrix4().makeRotationFromQuaternion(skyTurn).transpose()).premultiply(new T.Matrix4().makeScale(1, 1, -1));
  const night = new T.Matrix3().setFromMatrix4(m).elements;
  const stands = { eye:toShell(star.clone().multiplyScalar(-1/framing.shell)), look:[v3(1,0,0), v3(0,1,0), v3(0,0,-1)].map(toShell), focal:800/open, sky:night, nights:.8,
    calm:.94, hems:1.12, starGain:.95, grain:0, vignette:0, exposure:1.15, corona:.32, halo:.47, glowing:.095, ribs:1.3, ember:.45, seams:.21, closest:(FAR*Math.abs(starWay.z)/framing.shell - 1.1)*.8 };
  scene.add(shell.sheet);
  // Ships beyond the star are hidden by it.
  const hides = new T.Mesh(new T.SphereGeometry(framing.shell*.99, 64, 32), new T.MeshBasicMaterial({ colorWrite:false }));
  hides.position.copy(star);
  hides.renderOrder = -90;
  scene.add(hides);

  // The near ship. LEAN is how far its axis is turned away from the line of sight, GOES where it flies to in the picture.
  const { ship:near } = framing, sight = towards(near.at), right = v3(0,1,0).cross(sight).negate().normalize(), above = right.clone().cross(sight).normalize();
  const lean = near.lean*Math.PI/180, goes = near.goes*Math.PI/180;
  const out = sight.clone().multiplyScalar(-Math.cos(lean)).addScaledVector(right, Math.sin(lean)*Math.cos(goes)).addScaledVector(above, Math.sin(lean)*Math.sin(goes));
  const one = { ship:sight.clone().multiplyScalar(near.far), out, turn:near.turn, wide:near.wide, hangs:near.hangs, seed:.31 };
  console.info('The near sail is tilted by', Math.round(out.angleTo(starWay.clone().negate())*180/Math.PI), 'degrees against the light');
  one.at = one.ship.clone().addScaledVector(out, one.hangs);
  const vessel = await createVessel();
  vessel.root.position.copy(one.ship);
  // Turned so that the folded machines at its side are on the far one.
  vessel.root.quaternion.copy(turned(out, near.turn + (near.roll ?? 0)));
  vessel.root.scale.setScalar(SHIP);
  scene.add(vessel.root);
  deepWater(vessel);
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
  back.position.copy(one.at).multiplyScalar(.75);
  back.target.position.copy(one.ship);
  scene.add(sun, sun.target, shade, back, back.target);
  scene.userData.sun = sun;

  // All the others. Everybody flies straight away from the star, give or take the tilt with which a sail steers.
  const away = (at, tilt) => at.clone().sub(star).normalize().add(v3(random() - .5, random() - .5, random() - .5).multiplyScalar(tilt)).normalize();
  const fleet = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - 2*(i + random())/count, a = i*2.399963 + random()*.8, r = Math.sqrt(1 - y*y), far = framing.shell*(1.2 + 5.6*random()**1.7);
    const ship = v3(r*Math.cos(a), y, r*Math.sin(a)).multiplyScalar(far).add(star);
    if (ship.length() > 7000) fleet.push({ ship, tilt:.25 });
  }
  // Between the crowd and us. Who is farther from the star in the picture is nearer to us: that is what flying every way looks like from one place in it.
  const taken = (framing.keep ?? []).map(([x, y, r]) => ({ x, y, r }));
  for (let i = 0, tries = 0; i < 36 && tries < 6000; tries++) {
    const from = .25 + 1.55*random()**.85, a = random()*tau, x = framing.star[0] + from*Math.cos(a), y = framing.star[1] + from*Math.sin(a);
    if (Math.abs(x) > 1.08 || Math.abs(y) > .64) continue;
    const far = 14000*Math.exp(-1.75*from)*(.42 + 1.9*random()**1.3), r = 205/far/open;
    if (taken.some(other => Math.hypot(other.x - x, other.y - y) < (other.r + r)*1.02)) continue;
    taken.push({ x, y, r });
    fleet.push({ ship:towards([x, y]).multiplyScalar(far), tilt:.34 });
    i++;
  }
  for (const extra of framing.more ?? []) fleet.push({ ship:towards(extra.at).multiplyScalar(extra.far), tilt:.1 });
  for (const other of fleet) Object.assign(other, { scale:SHIP, out:away(other.ship, other.tilt), turn:random()*tau, wide:165 + 30*random(), hangs:98, seed:random() });
  for (const other of fleet) other.at = other.ship.clone().addScaledVector(other.out, other.hangs);
  fleet.sort((p, q) => q.at.length() - p.at.length());

  const about = { star, starLight, sky:cube.texture }, middle = fleet.filter(({ at }) => at.length() < 5000), distant = fleet.filter(({ at }) => at.length() >= 5000);
  const without = new URLSearchParams(location.search).get('without')?.split(',').map(Number) ?? [];
  const add = (mesh, order) => { mesh.visible = !without.includes(order); mesh.renderOrder = order; scene.add(mesh); return mesh; };
  add(createSails({ ...about, poses:distant, round:36, deep:2 }), 2);
  add(createHulls({ poses:middle, wall:vessel.about.wall, ...about }), 0);
  add(createSails({ ...about, poses:middle, round:144, deep:8 }), 3);
  const reach = 45*SHIP;
  add(createSails({ ...about, poses:[one], round:384, deep:48, panes:17, hull:[one.ship.clone().addScaledVector(out, -reach), one.ship.clone().addScaledVector(out, reach)] }), 7);
  // Lines from the three tips of the sail, and from places along its sides, to a ring at the nose of the ship.
  const tips = [0, 1, 2].map(i => [Math.cos(i*tau/3), Math.sin(i*tau/3)]), beside = part => tips.map(([x, y], i) => { const [u, w] = tips[(i + 1) % 3], k = 1 - .075*(1 - (2*part - 1)**2); return [(x + (u - x)*part)*k, (y + (w - y)*part)*k]; });
  const held = [...tips, ...beside(1/4), ...beside(1/2), ...beside(3/4)];
  function rigging({ ship, at, out, turn, wide }, fine) {
    const q = turned(out, turn), light = [1.5, 1.0, .55];
    return (fine ? held : tips).map(([x, y], i) => {
      const l = Math.hypot(x, y);
      return { a:v3(4.4*x/l, 32.4, 4.4*y/l).multiplyScalar(SHIP).applyQuaternion(q).add(ship), b:v3(x*wide, -.018*wide, y*wide).applyQuaternion(q).add(at), wide:i < 3 ? .09 : .045, light:i < 3 ? light : light.map(c => c*.7) };
    });
  }
  add(createThreads(middle.flatMap(other => rigging(other)), { size }), 4);
  add(createThreads(distant.map(({ ship, out }) => ({ a:ship.clone().addScaledVector(out, -45), b:ship.clone().addScaledVector(out, 45), wide:8, light:[2.2, 1.35, .62] })), { size }), 4);
  add(createThreads(rigging(one, true), { size }), 8);

  scene.userData.look = { warmth:0, vignette:.35, shade:0, haze:0, lampHaze:0, bloom:.6, clarity:.3 };
  function update({ seconds, fineness = 2 }) {
    renderer.getDrawingBufferSize(size);
    vessel.root.visible = !without.includes(-1);
    shell.sheet.visible = !without.includes(-2);
    shell.paint(3 + seconds, stands);
    vessel.update({ seconds, sun, fineness, air:0, lamp:1.35, open:1, clear:0, close:true });
    vessel.lamps[0].intensity *= 2.1;
    shade.intensity = 1.5;
  }
  return { scene, camera, update };
}

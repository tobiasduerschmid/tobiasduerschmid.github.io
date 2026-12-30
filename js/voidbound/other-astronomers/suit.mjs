// One of the builders in a space suit: a thin clear skin that is filled with water, closed round the whole body. They take the sea along.
//
//   const worker = await createSuited({ marked, seed, star, brace });
//   brace: optional { side, roll } for one hand planted on a support, with wrist roll in radians.
//   scene.add(worker.root);                 its measures are those of createSwimmer: half a wing span is 1, scale 1.25 is a grown one, forward is -z, up is +y
//   worker.move(seconds, { look:1, reach:.6, aside:{ right:1.2 }, … });   everything that swim() of createSwimmer takes, and
//       rolled   0 to 1: how far the tail is rolled up
//       aside    { right, left }: how far a stretched arm is swung out to its side, in radians
//       lamps    1: how bright the small lamps on the bronze are
//   worker.draw(frame.fineness)              2 everything, 1 and 0 simpler
//   worker.holdOn('left', place)             moves the whole body so that this palm lies at a place, for the pose of the last move()
//   worker.ownSun.value                      which of two suns of the scene shines on it, see ownStar in building-light.mjs; -1 for all
//   worker.hold                              where the tether is fastened, an Object3D on its back behind the pack
//
// STAR is the light it works in, shared by all who stand in the same scene and changed with the time of the film:
//   { way:Vector3 (unit, towards the star), wide:.5 (its radius as an angle), colour:Color (light of its face, 1 is white paper) }
// The water bends light. For this the scene is drawn twice, by Three.js itself: all that is solid first, and then the suit, which looks that
// picture up. So whatever stands behind the suit must be opaque, and a backdrop should write 0 into alpha: then the suit knows it for far away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { skeleton } from './builder-body.mjs';
import { bronze } from './materials.mjs';
import { createSwimmer } from './swimmer.mjs';
import { braceWrists, swimming } from './builder-stroke.mjs';
import { broadSun, ownStar } from './building-light.mjs';
import { inWater, waterSkin } from './suit-water.mjs';
import { film } from './light-fineness.mjs';

const shape = await model('suit');
// A little air has come in with the water: [x, y, z, radius] in the resting body. The first rises beside the head, clear of the face.
const air = [[.10,.115,-.93,.014], ...shape.about.bubbles.slice(1).map(([x, y, z, r]) => [x, y, z, .6*r])];
// Where on the arm a place lies, for the sleeves alone. Three.js would take "uv" for a picture.
for (const part of ['sleeve','other']) shape[part].setAttribute('armAt', shape[part].getAttribute('uv'));
for (const part of ['hull','sleeve','other','gear','cuffs']) shape[part].boundingSphere = new T.Sphere(new T.Vector3(0,0,.75), 2.5);

/** The suit has room for a head with open ears (roomForHead() in builder-face-form.mjs): so much wider and higher is it there than round a bare snout, and so much it draws in before the eyes. */
export const roomy = '#define SUITED\nconst vec2 HEAD_ROOM = vec2(.29, .20), HEAD_TAPER = vec2(.34, .34);\n';

// No ring lies round the neck, and nothing before the face: the two long straps run in one line from the shoulders and the breast to the tail, and no valve stands beside the head. The only ring is the one at the hips.
{
  const { index, attributes:{ position } } = shape.gear, ofRing = i => position.getZ(i) > -.50 && position.getZ(i) < -.45, inLine = i => Math.abs(Math.abs(position.getX(i)) - .168) < .032;
  const kept = [];
  for (let i = 0; i < index.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => index.getX(i + k)); const front = [a, b, c].some(k => position.getZ(k) < (position.getY(k) > 0 ? -.30 : -.445)), besideHead = [a, b, c].every(k => Math.abs(position.getX(k)) > .22 && position.getZ(k) < -.60);
    if (!front && !besideHead && (![a, b, c].every(ofRing) || [a, b, c].every(inLine))) kept.push(a, b, c); }
  shape.gear.setIndex(kept);
}

/** The petals of a valve turn outwards round their foot, one valve after the other, as the water is changed. */
const valves = /* glsl */`
uniform vec3 valveAt[6], valveUp[6]; uniform float valveClock;
void petal(inout vec3 p, inout vec3 n) {
  int k = 0; float best = 9.;
  for (int i = 0; i < 6; i++) { float far = distance(p, valveAt[i]); if (far < best) { best = far; k = i; } }
  vec3 up = valveUp[k], off = p - valveAt[k]; float high = dot(off, up) - .005; vec3 flat_ = off - dot(off, up)*up; vec3 way = normalize(flat_ + 1e-6);
  float t = fract(valveClock/3.4 + float(k)*.37), open = smoothstep(.0, .22, t)*(1. - smoothstep(.50, .85, t)), a = open*.95;
  // It turns where it is fastened, .021 from the middle.
  float r = length(flat_) - .021, c = cos(a), s = sin(a); vec2 q = vec2(r*c + high*s, high*c - r*s);
  p = valveAt[k] + way*(.021 + q.x) + up*(q.y + .005);
  float nr = dot(n, way), nh = dot(n, up); n = n - way*nr - up*nh + way*(nr*c + nh*s) + up*(nh*c - nr*s);
}
`;

/** The tail can be rolled up in its sleeve, so that it is in nobody's way: from Z = 1 on it runs along a spiral beside the body. */
export const rolling = /* glsl */`
uniform float rolled;
void roll(vec3 rest, inout vec3 p, inout vec3 n) {
  float s = p.z - 1.; if (rolled <= 0. || s <= 0. || rest.z < .9) return;
  // The spiral gets narrower. Its line is the sum of its small steps (Gauss, four places).
  vec4 at = s*vec4(.0694318, .3300095, .6699905, .9305682), a = rolled*(1.5*at + 1.05*at*at); const vec4 share = vec4(.1739274, .3260726, .3260726, .1739274);
  float end = rolled*(1.5*s + 1.05*s*s), c = cos(end), t = sin(end);
  p = vec3(s*dot(share, sin(a)) + p.x*c, p.y - .09*rolled*s, 1. + s*dot(share, cos(a)) - p.x*t);
  n = vec3(n.x*c + n.z*t, n.y, n.z*c - n.x*t);
}
`;

/** Lets MATERIAL lie on the moving body, and then does MORE to its shader. */
export function worn(material, moving, more = () => {}) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = roomy + swimming + rolling + valves + 'attribute vec4 deep;\nvarying vec4 vDeep;\nvarying vec3 vRest;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 placeNow, objectNormal, still = position, facing = normal;\n#ifdef HAS_VALVES\n if (deep.a > .5) petal(still, facing);\n#endif\npose(still, facing, placeNow, objectNormal);\nroll(position, placeNow, objectNormal);\nvDeep = deep; vRest = position;')
      .replace('#include <begin_vertex>', 'vec3 transformed = placeNow;');
    more(shader);
  };
  return material;
}

function shadowOf(moving) {
  const pass = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking });
  pass.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, moving);
    shader.vertexShader = '#define PLACE_ONLY\n' + roomy + swimming + rolling + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed, unused;\npose(position, vec3(0,1,0), transformed, unused);\nroll(position, transformed, unused);');
  };
  return pass;
}

function gearOf(moving, light) {
  const metal = worn(bronze({ silt:0, wear:1.2, scale:.35 }), moving, shader => {
    shader.uniforms.lampLight = light.lamps; Object.assign(shader.uniforms, { gearClock:light.seconds, valveClock:light.seconds, valveAt:{ value:shape.about.valves.map(v => new T.Vector3(...v)) }, valveUp:{ value:shape.about.valves.map(v => new T.Vector3(...v.slice(3))) } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float lampLight, gearClock; varying vec4 vDeep; varying vec3 vRest;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vDeep.g*lampLight*vec3(6.,3.,1.);
        // Behind the window of the pack the water goes round: up on one side and down on the other, with fine grains in it.
        vec2 pane = vec2(vRest.x/.066, (vRest.z - .13)/.195); float inPane = pow(pow(abs(pane.x), 3.) + pow(abs(pane.y), 3.), 1./3.);
        if (vDeep.b > .02 && inPane < 1.06) {
          // An instrument that breathes: rings of fine teeth turn into each other, and a bright drop runs round in each channel.
          vec2 q = (vRest.xz - vec2(0.,.13))*100.; float rim = (1. - smoothstep(.95, 1.0, inPane)); vec3 light_ = vec3(.006,.011,.020); float bronze_ = 0.;
          for (int i = 0; i < 3; i++) {
            float k = float(i), turn = (mod(k,2.) < .5 ? 1. : -1.)*gearClock*(.55 + .20*k); vec2 o = q - vec2(0., (k - 1.)*11.); float r = length(o), a = atan(o.y, o.x), wide = max(fwidth(r), .02);
            float teeth = 4.7 + .28*smoothstep(-.35, .35, sin(24.*a + turn*24.*.12)), ring_ = smoothstep(wide, -wide, abs(r - teeth + .30) - .30), spokes = smoothstep(wide, -wide, abs(sin(6.*a + turn*.72))*r*.5 - .16)*step(1.5, r)*step(r, 4.4);
            float inner = smoothstep(wide, -wide, abs(r - 2.9) - .10) + smoothstep(wide, -wide, abs(r - 1.3) - .14), iris = smoothstep(wide, -wide, abs(r - .5) - .22);
            bronze_ = max(bronze_, max(ring_, max(spokes*.8, inner)));
            float runs = fract(a/6.2831853 + turn*.16), drop = exp(-pow(abs(r - 3.6)/.16, 2.))*(exp(-runs*26.) + .10);
            light_ += lampLight*(vec3(1.3,.78,.26)*(drop*1.6 + iris) + vec3(.05,.12,.22)*exp(-abs(r - 3.6)*1.6));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.36,.16)*bronze_, rim); roughnessFactor = mix(roughnessFactor, .30, rim); metalnessFactor = mix(metalnessFactor, bronze_, rim);
          totalEmissiveRadiance += rim*light_;
        }`);
  });
  metal.defines = { ...metal.defines, HAS_VALVES:1 };
  metal.side = T.DoubleSide;
  metal.customProgramCacheKey = () => 'gear of a suit';
  return broadSun(metal);
}

export async function createSuited({ marked = false, seed = 1, star, brace } = {}) {
  const light = star ?? { way:new T.Vector3(-.8,.3,.5).normalize(), wide:.5, colour:new T.Color(9,6.2,3.4) };
  // Through the water one sees no difference to the finest body, and this one is drawn twice as quickly.
  const wearer = createSwimmer({ marked, seed, brace, lamps:false, coarser:1 }), root = wearer.root, moving = { ...wearer.moving, nicks:{ value:new T.Vector4() }, rolled:{ value:0 } };
  const now = { seconds:{ value:0 }, lamps:{ value:1 }, detail:{ value:2 } }, pictures = await inWater.pictures();
  wearer.mesh.material.defines.IN_WATER_SUIT = 1;
  inWater(wearer.mesh.material, light, now);
  const bare = wearer.mesh.material.onBeforeCompile;
  wearer.mesh.material.onBeforeCompile = (shader, renderer) => {
    bare.call(wearer.mesh.material, shader, renderer);
    shader.uniforms.rolled = moving.rolled;
    const posed = 'pose(position, normal, placeNow, objectNormal);';
    if (!shader.vertexShader.includes(posed)) throw Error('The builder is posed in another way now.');
    shader.vertexShader = rolling + shader.vertexShader.replace(posed, posed + '\nroll(position, placeNow, objectNormal);');
  };
  // The body is inside the water. The brass harness is outside. If the
  // harness enters the transmission map it repeats across the shoulders
  // each time a bent ray crosses a front rail or the edge of a cuff.
  function waterLayer(mesh, inside) {
    let count;
    mesh.onBeforeRender = (renderer, scene, camera, geometry) => {
      const transmission = !!renderer.getRenderTarget()?.texture.generateMipmaps;
      if (now.detail.value && transmission !== inside) {
        count = geometry.drawRange.count;
        geometry.drawRange.count = 0;
      }
    };
    mesh.onAfterRender = (renderer, scene, camera, geometry) => {
      if (count !== undefined) geometry.drawRange.count = count;
      count = undefined;
    };
  }
  waterLayer(wearer.mesh, true);
  root.name = 'builder';

  const [skin, simple] = [false, true].map(simple => waterSkin({ moving, light, now, pictures, bubbles:air, simple })), skins = [];
  const shadow = shadowOf(moving), add = (geometry, material, casts) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = casts;
    mesh.receiveShadow = casts;
    if (casts) mesh.customDepthMaterial = shadow;
    root.add(mesh);
    return mesh;
  };
  for (const part of ['hull','sleeve','other']) skins.push(add(shape[part], skin, false));
  for (const part of skins) part.name = 'skin';
  const metal = gearOf(moving, now);
  if (brace) {
    braceWrists([skin, simple, metal, shadow], brace.side);
    // Cast from the body inside the transparent sleeve. Use the suited
    // depth pass so the rolled tail has the same silhouette as the skin.
    wearer.mesh.customDepthMaterial = shadow;
    wearer.mesh.castShadow = wearer.mesh.receiveShadow = true;
  }
  for (const part of ['gear','cuffs']) waterLayer(add(shape[part], metal, true), false);

  // The lamps of the harness light the one who wears it: from below the neck and from between the shoulders.
  const glow = [[0,-.24,-.50,.10], [0,.34,-.30,.22]].map(([x, y, z, strength]) => {
    const at = [x, y, z], lamp = new T.PointLight(0xffb066, 0, 2.2, 1.6);
    lamp.userData.strength = strength;
    lamp.position.set(...at);
    lamp.userData.noHaze = true;
    root.add(lamp);
    return lamp;
  });

  // Where the palms are in the resting body: the root of the middle finger, on the right, and its mirror picture on the left.
  const palms = skeleton.find(({ name }) => name === 'finger20').at, palm = new T.Vector3();
  /** Puts ROOT so that the palm on SIDE ('left' or 'right') lies at PLACE, for the pose of the last move. ROOT has to be a child of the scene. */
  function holdOn(side, place) {
    const left = side === 'left';
    palm.set(...palms);
    if (left) palm.x *= -1;
    palm.applyMatrix4(moving.bonesOf.value[left ? 31 : 6]).multiply(root.scale).applyQuaternion(root.quaternion);
    root.position.copy(place).sub(palm);
  }
  const ownSun = { value:-1 };
  for (const material of [wearer.mesh.material, metal]) ownStar(material, ownSun);

  const hold = new T.Object3D();
  hold.position.set(0, .19, .625);
  root.add(hold);

  const shoulder = new T.Vector3(), swung = new T.Matrix4(), away = new T.Matrix4();
  /** Swings a stretched arm out to its side, so many radians from straight ahead. FIRST is where its bones begin. */
  function swing(first, angle) {
    if (!angle) return;
    const side = first ? -1 : 1;
    shoulder.set(...skeleton[0].at);
    shoulder.x *= side;
    away.makeTranslation(shoulder.clone().negate());
    // The place before the upper arm goes half of the way, where the skin of the shoulder bends.
    for (let i = 1; i < 25; i++) moving.bonesOf.value[first + i].premultiply(away).premultiply(swung.makeRotationY(-side*angle*(i === 1 ? .5 : 1))).premultiply(swung.makeTranslation(shoulder));
  }
  function move(seconds, { lamps = 1, energy = .10, aside = {}, rolled = 0, ...pose } = {}) {
    moving.rolled.value = rolled;
    now.seconds.value = seconds;
    now.lamps.value = lamps;
    for (const lamp of glow) lamp.intensity = lamp.userData.strength*lamps;
    wearer.swim(seconds, { energy, ...pose });
    swing(0, aside.right);
    swing(25, aside.left);
  }
  /** How much this computer can draw: 2, 1 or 0, as in frame.fineness. */
  function draw(level) {
    if (film.ultra) level = 2;
    wearer.draw(level);
    now.detail.value = level;
    for (const part of skins) part.material = level ? skin : simple;
    for (const lamp of glow) lamp.visible = level > 0;
  }
  move(0);
  return { root, move, hold, holdOn, draw, mesh:wearer.mesh, face:wearer.face, coarser:wearer.coarser, moving, star:light, ownSun };
}

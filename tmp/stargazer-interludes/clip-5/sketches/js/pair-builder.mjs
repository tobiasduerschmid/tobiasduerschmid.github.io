// One builder of clip 5: clip 4's body, arms and strokes with the skin of js/pair-skin.mjs and the face of js/pair-face.mjs.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';
import { arms, childForm, grownForm } from './pair-arms.mjs';
import { createFace, look } from './pair-face.mjs';
import { createLamps } from './pair-lamps.mjs';
import { softHands } from './pair-soft-hands.mjs';
import { livingSkin } from './pair-skin.mjs';
import { ROUND } from './pair-stroke.mjs';

// On the intermediate mesh two narrow faces at each wing root fold
// across the trunk on a strong stroke. Spread the vertex along its
// existing edge by 2.4 mm, carrying pigment and normal with the skin.
// Keep the shared builder mesh intact for the other films.
function wingRoots(body) {
  const {position}=body.attributes;
  const seams=[[4808,4810],[11267,11268]];
  if(position.count<12846||seams.some(([i,j])=>
    Math.abs(Math.abs(position.getX(i))-.18619)>.001||
    Math.abs(position.getZ(i)+.53890)>.001||Math.abs(position.getZ(j)+.52041)>.001))return body;
  const fitted=body.clone();
  for(const [from,to] of seams) {
    for(const key of ['position','normal','uv']) {
      const attr=fitted.attributes[key];
      const vector=key==='uv'?new T.Vector2():new T.Vector3();
      vector.fromBufferAttribute(attr,from).lerp(vector.clone().fromBufferAttribute(attr,to),.12);
      if(key==='normal')vector.normalize();
      if(key==='uv')attr.setXY(from,vector.x,vector.y);
      else attr.setXYZ(from,vector.x,vector.y,vector.z);
    }
  }
  return fitted;
}

const builder=await model('builder');
/** The same bodies with more corners on the head, with eyeballs and ears: tools/models/builder_face.py. The corners of the body keep their places in the list. */
const faced=look ? await model('builder-face') : builder;
const softer=body=>look ? softHands(body,builder.about.bones,look) : body;
export const shape={...builder,near0:softer(faced.near0),near1:softer(wingRoots(faced.near1)),near2:softer(faced.near2)};
const { at:wrist, axes:[, , along], long } = shape.about.bones[2];
export const palm = new T.Vector3(...wrist).addScaledVector(new T.Vector3(...along), long);
const reaches = new T.Sphere(new T.Vector3(0, 0, .75), 2.3);
let best;
/** The finest body: that of clip 4's camera operator, with the sculpted hands. */
export const finest = () => best ??= look ? model('builder-face-finest').then(({ operator }) => softer(operator)) : model('recording-swimmer').then(({ operator }) => operator);

/** What makes one of them different from the next. NUMBER gives always the same being. */
export function being(number, young = 0) {
  const lot = n => { const x = Math.sin(number*12.9898 + n*78.233)*43758.5453; return x - Math.floor(x); };
  const about = (middle, spread, n) => middle + spread*(2*lot(n) - 1), side = n => lot(n) < .5 ? -1 : 1, turn = about(.6, .5, 14)*side(15);
  return {
    lot, young,
    build:young ? new T.Vector4(1, 1, 1, 1) : new T.Vector4(1 + about(0, .06, 1), about(1, .09, 2), about(1, .06, 3), 1),
    nicks:young ? new T.Vector4() : new T.Vector4(side(4)*about(.52, .16, 5), .012*lot(6), side(7)*about(.36, .12, 8), .010*lot(9)),
    own:new T.Vector4(about(.45, .35, 10), about(.32, .22, 11), about(.08, .10, 12), lot(13)),
    scar:young ? new T.Vector4(9, 9, 1, 0) : new T.Vector4(side(16)*about(.45, .14, 17), about(.02, .14, 18), Math.cos(turn), Math.sin(turn)),
    // The flesh of a child is thinner and clearer: it glows more golden.
    body:new T.Vector4(young ? .62 : about(1, .16, 23), young ? .35 : about(.95, .35, 24), young ? .75 : about(1, .2, 25), number),
  };
}

/** HELD: { left, right }: a hand at a given place, see held() in pair-arms.mjs. CRADLE: { left, right }: a wing bent round somebody, below 0 towards the belly.
 *  GAZE: [turn toward +X, lift toward +Y] in radians around the nape.
 *  SHAPES: the body from coarse to fine, for the levels 0, 1 and 2 (and 3, the recorder's own, if it is given).
 *  IRIS: 'gold' for one of the three friends. Everybody else has the eyes that belong to its NUMBER, and never gold (irisOf() in pair-face-skin.mjs).
 *  Half a wing span is 1, forward is -z, up is +y. swim() takes what swim() of clip 4's js/swimmer.mjs takes. */
export function createBuilder({ number = 1, young = 0, shapes, braced = false, count = 0, iris }) {
  const self = being(number, young), limbs = arms(shape.about.bones, young ? childForm : grownForm), skin = livingSkin(limbs.matrices, self, palm);
  skin.look.irisGold.value = iris === 'gold' ? 1 : 0;
  for (const one of shapes) one.boundingSphere = reaches;
  const mesh = count ? new T.InstancedMesh(shapes.at(-1), skin.material, count) : new T.Mesh(shapes.at(-1), skin.material);
  mesh.customDepthMaterial = skin.depth;
  mesh.customDistanceMaterial = skin.distance;
  mesh.castShadow = mesh.receiveShadow = true;
  const lamps = createLamps({ number, young, moving:skin.moving, wake:skin.wake, count }), root = new T.Group();
  root.add(mesh, lamps.mesh);
  if (braced) for (const material of [skin.material, skin.depth, skin.distance]) material.defines = { ...material.defines, BRACED_WRISTS:1 };
  skin.moving.child.value = young;
  const start = ROUND*self.lot(20), pace = .94 + .12*self.lot(21), { swim:moves, laid } = Object.fromEntries(['swim', 'laid'].map(key => [key, skin.moving[key].value])), both = value => typeof value === 'object' ? { left:0, right:0, ...value } : { left:value, right:value };
  const way = new T.Vector3();
  function swim(seconds, { faceSeconds = seconds, energy = 1, glide = 0, bank = 0, reach = 0, left = reach, right = reach, spread = 1, point = 0, palm = 0, look = 0, lean = 0, cradle, gaze, held = {}, grip, touch } = {}) {
    const own = start + pace*seconds, against = both(lean);
    // A wing beat follows the distance covered. A blink keeps its duration, even mid-stroke.
    skin.moving.faceOffset.value = pace*(faceSeconds - seconds);
    moves.set(own, energy*(1 - glide), bank, look);
    laid.set(against.left, against.right);
    skin.moving.cradle.value.set(cradle?.left ?? 0, cradle?.right ?? 0, gaze?.[0] ?? 0, gaze?.[1] ?? 0);
    limbs.pose(own, { reach:right, spread, point, palm, held:held.right }, { reach:left, spread, point, palm, touch, held:held.left }, grip);
    // Where the arms are, for the ears: elbow, wrist, and nearly the ends of the fingers.
    skin.moving.armsNow.value.forEach((at, i) => {
      const left_ = i > 2, joint = i % 3, bone = shape.about.bones[Math.max(1, joint)], long_ = joint === 2 ? 1.9*bone.long : 0;
      const from = joint === 2 ? bone : shape.about.bones[joint + 1];
      at.set(...from.at).addScaledVector(way.set(...from.axes[2]), long_);
      if (left_) at.x *= -1;
      at.applyMatrix4(limbs.matrices[(left_ ? 25 : 0) + (joint === 0 ? 4 : 6)]);
    });
  }
  /** 0, 1 or 2, as in frame.fineness; the recorder gets the last one. */
  function draw(level) {
    mesh.geometry = shapes[film.ultra ? shapes.length - 1 : Math.min(level, shapes.length - 1)];
    skin.simple(!film.ultra && level < 2);
  }
  /** STRENGTH of the lamps, SCREEN: height of the picture in pixels, RIPPLE: seconds since the wave of wonder reached this one. */
  function shine({ strength = 1, screen, ripple = -1 }) {
    // A scene may hang lamps of its own on the body (js/whirl-lamps.mjs does). Then these step back, so that nothing shines twice.
    const own = !mesh.children.length;
    lamps.mesh.visible = own;
    lamps.glow({ strength, screen });
    skin.look.lampStrength.value = own ? strength : 0;
    skin.wake.value = own ? ripple : -1;
  }
  /** Eyes, lids, ears and the bearing of the head: all it takes stands at the top of js/pair-face.mjs. */
  const face = createFace(root, skin.moving, number);
  const one = { root, mesh, swim, draw, shine, face, skin, limbs, self };
  // lab/overlaps-film.html asks for everybody who is on the stage.
  globalThis.everybody?.push(one);
  return one;
}

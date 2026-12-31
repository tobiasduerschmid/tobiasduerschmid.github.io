// One of the builders, or a school of them. They are the builders of clip 5 with what this film needs besides: three ivory spots, speech on the skin, bands, braced hands.
// builder-stroke.mjs moves the body, builder-arms.mjs the arms, builder-face.mjs the face; swimmer-skin.mjs is the skin, builder-lamps.mjs the lamps in it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { arms, childForm, grownForm } from './builder-arms.mjs';
import { distant, nearby, palm, skeleton } from './builder-body.mjs';
import { calm } from './builder-acting.mjs';
import { createFace } from './builder-face.mjs';
import { createLamps } from './builder-lamps.mjs';
import { film } from './light-fineness.mjs';
import { livingSkin, wornBy } from './swimmer-skin.mjs';
import { braceWrists, ROUND } from './builder-stroke.mjs';

const bands = await model('builder-band');
for (const band of [bands.arm, bands.armLens, bands.tail, bands.tailLens]) band.boundingSphere = nearby[2].boundingSphere;
const both = value => typeof value === 'object' ? { left:0, right:0, ...value } : { left:value, right:value };
/** Keep the astronomer's pattern of lights at every age. The three spots and yellow eyes follow MARKED. */
const ASTRONOMER = 9;

/** The size of a head against the form it was drawn in. Seen from the back, as in this film, a head is the nearest thing to the lens and the wings are seen narrow; so it is a little smaller here. */
const HEAD = { child:.80, grown:.90 };

/** What makes one of them different from the next. NUMBER gives always the same being. */
function being(number, marked, young, head = young ? HEAD.child : HEAD.grown) {
  const lot = n => { const x = Math.sin(number*12.9898 + n*78.233)*43758.5453; return x - Math.floor(x); };
  const about = (middle, spread, n) => middle + spread*(2*lot(n) - 1), side = n => lot(n) < .5 ? -1 : 1, turn = about(.6, .5, 14)*side(15);
  return {
    lot, marked, young, number:marked ? ASTRONOMER : number,
    build:young ? new T.Vector4(head, 1, 1, 1) : new T.Vector4(head + (marked ? 0 : about(0, .06, 1)), about(1, .09, 2), about(1, .06, 3), 1),
    nicks:young ? new T.Vector4() : new T.Vector4(side(4)*about(.52, .16, 5), .012*lot(6), side(7)*about(.36, .12, 8), .010*lot(9)),
    own:marked ? new T.Vector4(.34, .26, .04, .1) : new T.Vector4(about(.45, .35, 10), about(.32, .22, 11), about(.08, .10, 12), lot(13)),
    scar:young ? new T.Vector4(9, 9, 1, 0) : new T.Vector4(marked ? .44 : side(16)*about(.45, .14, 17), about(.02, .14, 18), Math.cos(turn), Math.sin(turn)),
    // How much flesh the light meets, pigment in the wings, and blood. The flesh of a child is thinner and clearer. Last the number, for the eyes.
    body:young ? new T.Vector4(1.04, .92, .8, marked ? ASTRONOMER : number) : new T.Vector4(about(1, .16, 23), about(.95, .35, 24), about(1, .2, 25), marked ? ASTRONOMER : number),
    // The astronomer wears a band above the right wrist; of the others some do, and some wear it round the tail. Children have none.
    band:young ? null : marked ? 'arm' : [null, 'arm', 'tail'][Math.floor(3*lot(22))],
  };
}

/** A skin display swells and subsides on the shot clock. A second swimmer can echo
 *  it after a delay, independently of either animal's natural swimming rhythm. */
export function signal(time, start, tone, strength = 1, duration = 3) {
  const t = (time-start)/duration;
  const envelope = T.MathUtils.smoothstep(t, 0, .16)*(1-T.MathUtils.smoothstep(t, .7, 1));
  return { speak:strength*envelope, tone, phraseTime:3*Math.max(0, t) };
}

/** SCHOOLSIZE draws many at once from a light model: place each with mesh.setMatrixAt. YOUNG gives the form of a child. MARKED: the one with the three ivory spots.
 *  GOLD: golden eyes, which only the three friends of clip 5 have. LISTENER, 0 to 1: how far its ears have grown into the pale golden ones of a Listener.
 *  COAT: the dark blue-green skin of children, and of everybody who has not joined one of the three groups. Without it light comes through the wings as through stained glass.
 *  HEAD: its size, if a scene needs another one than usual (HEAD). Whoever plays in several shots has the same in all of them.
 *  LAMPS false: no lenses in the skin, for a body that something else bends as well, a suit or a surface of water.
 *  It is drawn as finely as the film, unless FINENESS or draw() say otherwise; COARSER steps below that, for those far away.
 *  Half a wing span is 1, forward is -z, up is +y. */
export function createSwimmer(options = {}) {
  return swimmer(options);
}

/** The one who films, with both hands at the grips. All bodies share the same wrist joints and twelve finger chains. */
export async function createRecordingSwimmer({ seed = 17, best = 2 } = {}) {
  return swimmer({ seed, fineness:best, braced:true });
}

/** Everybody in a school has a skin, a build and a rhythm of its own, all of them as attributes of the instances. */
function crew(seed, size, head) {
  const beings = Array.from({ length:size }, (_, i) => being(seed + 29*i, false, 0, head));
  const attribute = (width, values) => new T.InstancedBufferAttribute(new Float32Array(values ?? width*size), width);
  const attributes = { voice:attribute(2), swimOf:attribute(4) };
  for (const name of ['build', 'nicks', 'own', 'scar', 'body']) attributes[name + 'Of'] = attribute(4, beings.flatMap(one => one[name].toArray()));
  function swim({ x:seconds, y, z, w }) {
    for (let i = 0; i < size; i++) attributes.swimOf.setXYZW(i, seconds*(.93 + .14*(i*.7548777 % 1)) + ROUND*(i*.6180340 % 1), y, z, w);
    attributes.swimOf.needsUpdate = true;
  }
  return { attributes, swim, forms:distant.map(form => Object.entries(attributes).reduce((all, [name, values]) => all.setAttribute(name, values), form.clone())) };
}

const way = new T.Vector3();
/** Where the arms are on the body before its strokes, for the ears, which give way to them: elbow, wrist, and nearly the ends of the fingers, right and left. */
function tellArms(places, matrices) {
  places.forEach((at, i) => {
    const left = i > 2, joint = i % 3, bone = skeleton[joint === 2 ? 2 : joint + 1];
    at.set(...bone.at).addScaledVector(way.set(...bone.axes[2]), joint === 2 ? 1.9*bone.long : 0);
    if (left) at.x *= -1;
    at.applyMatrix4(matrices[(left ? 25 : 0) + (joint === 0 ? 4 : 6)]);
  });
}

function swimmer({ marked = false, seed = 1, schoolSize = 0, young = 0, gold = false, head, listener = 0, coat = true, lamps:lit = true, fineness, coarser = 0, braced = false, brace }) {
  const self = being(seed, marked, young, head), limbs = arms(skeleton, brace, young ? childForm : grownForm), skin = livingSkin(limbs.matrices, { ...self, gold, coat }, palm, schoolSize > 0);
  const school = schoolSize ? crew(seed, schoolSize, head) : null, forms = school ? school.forms : nearby;
  skin.moving.faceEars.value.set(listener, listener);
  const mesh = school ? new T.InstancedMesh(forms[2], skin.material, schoolSize) : new T.Mesh(forms[2], skin.material);
  if (young) skin.material.defines.YOUNG = 1;
  mesh.customDepthMaterial = skin.depth;
  mesh.customDistanceMaterial = skin.distance;
  const root = new T.Group(), pieces = [mesh];
  if (self.band && !school) {
    const { metal, lens } = wornBy(skin.moving);
    for (const [part, material] of [[self.band, metal], [self.band + 'Lens', lens]]) {
      const piece = new T.Mesh(bands[part], material);
      piece.customDepthMaterial = skin.depth;
      piece.customDistanceMaterial = skin.distance;
      pieces.push(piece);
    }
  }
  root.add(...pieces);
  if (braced || brace) for (const part of pieces) braceWrists([part.material, part.customDepthMaterial, part.customDistanceMaterial], brace?.side);
  // Children keep more of their scattered lights.
  const strength = young ? 1.3 : .45, lamps = !school && lit && createLamps({ number:self.number, young, moving:skin.moving, wake:skin.look.wake, bare:skin.bare });
  skin.look.lampStrength.value = school ? .38 : strength;
  if (lamps) {
    if (braced || brace) braceWrists([lamps.mesh.material], brace?.side);
    lamps.glow(strength);
    root.add(lamps.mesh);
  }
  /** Eyes, lids, mouth, ears and the bearing of the head: what it takes stands at the top of builder-face.mjs. Call it after swim(), once the body and the camera are placed. Without it a builder looks ahead, blinks and glances about.
   *  A school has one face for all: its places are those of the root, and everybody looks there from where it swims. */
  const face = createFace(root, skin.moving, self.number);
  let follows = fineness === undefined, drawn, steps = 0, asked = true;
  const start = ROUND*self.lot(20), pace = .94 + .12*self.lot(21);

  /** The whole animal at a moment. Everything but the seconds lies between 0 and 1 and may be left out:
   *  strokeTime  seconds into the stroke cycle for a choreographed swim
   *  energy   strength of the strokes; glide 1 holds the wings still
   *  bank     -1 to 1: lies along a curve to the left or the right
   *  reach    arms laid back along the body (0) or stretched forward (1); left and right for one of them alone
   *  spread   how far the fingers stand apart; point: one stays straight and the others close; palm 1: held up against a pane
   *  relax    draw just the two outside fingers of the right hand closer together, keeping the palm in place
   *  look     both wings open and turn their hollow sides forward: the way in which it looks at something
   *  lean     a wing laid flat against a pane .6 units ahead of the shoulders, as { left, right }; the body turns aside to do it
   *  speak    how clearly it speaks with its skin. Tone 0 is a calming outward wave, 1 an inward inquiry and 2 a ripple of wonder.
   *  phraseTime seconds since the start of a display, or -1 to follow its own rhythm
   *  hand the right one at a given place, whatever the body does: { wrist, turn, out }, see holdAt() in builder-arms.mjs
   *  touch palm centre and six pad centres for a braced left hand, before mirroring */
  function swim(seconds, { strokeTime, energy = 1, glide = 0, bank = 0, reach = 0, left = reach, right = reach, spread = 1, relax = 0, point = 0, palm = 0, look = 0, lean = 0, speak = 0, tone = 0, phraseTime = -1, grip, touch, hand } = {}) {
    if (follows && drawn !== film.fineness) take(film.fineness);
    // Nobody has asked for a coarser body since the last picture: this is another scene.
    if (!asked) coarsely(0);
    asked = false;
    const own = strokeTime ?? start + pace*seconds, laid = both(lean);
    skin.swim.set(own, energy*(1 - glide), bank, look);
    skin.laid.set(laid.left, laid.right);
    skin.voice.set(speak, tone);
    skin.phraseTime.value = phraseTime;
    school?.swim(skin.swim);
    limbs.pose(own, { reach:right, spread, relax, point, palm, look, at:hand }, { reach:left, spread, point, palm, look, touch }, grip);
    if (!school) tellArms(skin.moving.armsNow.value, limbs.matrices);
  }
  /** How much this computer can draw: 2, 1 or 0, as in frame.fineness. May change at any time. */
  function draw(level) { follows = false; take(level); }
  function take(level) {
    drawn = level;
    const own = film.ultra ? 2 : Math.max(0, level - coarser);
    shape(own);
    skin.simple(own < 2);
    if (lamps) lamps.mesh.visible = own > 0;
  }
  function shape(own) { mesh.geometry = forms[film.ultra ? own : Math.max(0, own - steps)]; }
  /** Draws only the form so many steps coarser, for a shot in which this one stays small. The skin keeps all it has. Ask in every picture of the shot, after swim(). */
  function coarsely(many) {
    asked = true;
    if (steps === many) return;
    steps = many;
    shape(film.ultra ? 2 : Math.max(0, drawn - coarser));
  }
  /** Lets one of a school speak. */
  function say(index, speak, tone = 0) {
    school.attributes.voice.setXY(index, speak, tone);
    school.attributes.voice.needsUpdate = true;
  }
  take(fineness ?? film.fineness);
  swim(0);
  face(calm);
  return { root, swim, mesh, say, draw, coarser:coarsely, face, moving:skin.moving };
}

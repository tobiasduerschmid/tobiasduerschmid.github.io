// One of the builders, or a school of them. js/builder-stroke.mjs moves the body, js/builder-arms.mjs the arms, j./swimmer-skin.mjs is the skin.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { arms, mapFingers } from './builder-arms.mjs';
import { film } from './light-fineness.mjs';
import { livingSkin, wornBy } from './swimmer-skin.mjs';
import { ROUND } from './builder-stroke.mjs';

const [shape, bands] = await Promise.all([model('builder'), model('builder-band')]);
const nearby = [shape.near0, shape.near1, shape.near2], distant = [shape.far0, shape.far1, shape.far2];
for (const body of [...nearby, ...distant, bands.arm, bands.armLens, bands.tail, bands.tailLens]) body.boundingSphere = new T.Sphere(new T.Vector3(0,0,.75), 2.3);
const { at:wrist, axes:[, , along], long } = shape.about.bones[2], palm = new T.Vector3(...wrist).addScaledVector(new T.Vector3(...along), long);
const both = value => typeof value === 'object' ? { left:0, right:0, ...value } : { left:value, right:value };

/** What makes one of them different from the next. NUMBER gives always the same being. */
function being(number, marked, young) {
  const lot = n => { const x = Math.sin(number*12.9898 + n*78.233)*43758.5453; return x - Math.floor(x); };
  const about = (middle, spread, n) => middle + spread*(2*lot(n) - 1), side = n => lot(n) < .5 ? -1 : 1, turn = about(.6, .5, 14)*side(15);
  return {
    lot,
    build:new T.Vector4(1 + .20*young + (marked ? 0 : about(0, .06, 1)), about(1, .09, 2) - .22*young, about(1, .06, 3), 1),
    nicks:young ? new T.Vector4() : new T.Vector4(side(4)*about(.52, .16, 5), .012*lot(6), side(7)*about(.36, .12, 8), .010*lot(9)),
    own:marked ? new T.Vector4(.34, .26, .04, .1) : new T.Vector4(about(.45, .35, 10), about(.32, .22, 11), about(.02, .12, 12), lot(13)),
    scar:young ? new T.Vector4(9,9,1,0) : new T.Vector4(marked ? .44 : side(16)*about(.45, .14, 17), about(.02, .14, 18), Math.cos(turn), Math.sin(turn)),
    // The astronomer wears a band above the right wrist; of the others some do, and some wear it round the tail. Children have none.
    band:young ? null : marked ? 'arm' : [null, 'arm', 'tail'][Math.floor(3*lot(22))],
    individual:new T.Vector3(Number(marked), number, young),
  };
}

/** A skin display swells and subsides on the shot clock. A second swimmer can echo
 *  it after a delay, independently of either animal's natural swimming rhythm. */
export function signal(time, start, tone, strength = 1, duration = 3) {
  const t = (time-start)/duration;
  const envelope = T.MathUtils.smoothstep(t, 0, .16)*(1-T.MathUtils.smoothstep(t, .7, 1));
  return { speak:strength*envelope, tone, phraseTime:3*Math.max(0, t) };
}

/** SCHOOLSIZE draws many at once from a light model: place each with mesh.setMatrixAt. YOUNG (0 to 1) gives a child its larger head and shorter tail.
 *  It is drawn as finely as the film, unless FINENESS or draw() say otherwise; COARSER steps below that, for those far away.
 *  Half a wing span is 1, forward is -z, up is +y. */
export function createSwimmer(options = {}) {
  return swimmer(options, nearby);
}

/** All three versions use the same wrist joints and twelve finger chains.
 * A small screen need not download the close-up sculpt. */
export async function createRecordingSwimmer({ seed = 17, best = 2 } = {}) {
  const operator = best === 2 ? (await model('recording-swimmer')).operator : nearby[2];
  operator.boundingSphere = nearby[2].boundingSphere;
  return swimmer({ seed, fineness:best, braced:true }, [nearby[1], nearby[2], operator]);
}

function swimmer({ marked = false, seed = 1, schoolSize = 0, young = 0, fineness, coarser = 0, braced = false }, close) {
  const self = being(seed, marked, young), limbs = arms(shape.about.bones), skin = livingSkin(limbs.matrices, self, palm);
  if (!schoolSize) skin.material.defines.DIGIT_RELIEF = 1;
  const mesh = schoolSize ? new T.InstancedMesh(distant[2], skin.material, schoolSize) : new T.Mesh(close[2], skin.material);
  const voices = schoolSize && new T.InstancedBufferAttribute(new Float32Array(2*schoolSize), 2);
  // Every school has forms of its own, because each of its members has a voice of its own.
  const forms = schoolSize ? distant.map(form => form.clone().setAttribute('voice', voices)) : close;
  mesh.customDepthMaterial = skin.depth;
  mesh.customDistanceMaterial = skin.distance;
  const root = new T.Group();
  root.add(mesh);
  if (self.band && !schoolSize) {
    const { metal, lens } = wornBy(skin.moving);
    for (const [part, material] of [[self.band, metal], [self.band + 'Lens', lens]]) {
      const piece = new T.Mesh(bands[part], material);
      piece.customDepthMaterial = skin.depth;
      piece.customDistanceMaterial = skin.distance;
      root.add(piece);
    }
  }
  if (braced) for (const part of root.children) {
    for (const material of [part.material, part.customDepthMaterial, part.customDistanceMaterial]) material.defines = { ...material.defines, BRACED_WRISTS:1 };
  }
  let follows = fineness === undefined, drawn;
  const start = ROUND*self.lot(20), pace = .94 + .12*self.lot(21);

  /** The whole animal at a moment. Everything but the seconds lies between 0 and 1 and may be left out:
   *  energy   strength of the strokes; glide 1 holds the wings still
   *  bank     -1 to 1: lies along a curve to the left or the right
   *  reach    arms laid back along the body (0) or stretched forward (1); left and right for one of them alone
   *  spread   how far the fingers stand apart; point: one stays straight and the others close; palm 1: held up against a pane
   *  look     both wings open and turn their hollow sides forward: the way in which it looks at something
   *  lean     a wing laid flat against a pane .6 units ahead of the shoulders, as { left, right }; the body turns aside to do it
   *  speak    how clearly it speaks with its skin. Tone 0 is a calming outward wave, 1 an inward inquiry and 2 a ripple of wonder.
   *  phraseTime seconds since the start of a display, or -1 to follow its own rhythm
   *  touch palm centre and six pad centres for a braced left hand, before mirroring */
  function swim(seconds, { energy = 1, glide = 0, bank = 0, reach = 0, left = reach, right = reach, spread = 1, point = 0, palm = 0, look = 0, lean = 0, speak = 0, tone = 0, phraseTime = -1, grip, touch } = {}) {
    if (follows && drawn !== film.fineness) take(film.fineness);
    const own = start + pace*seconds, laid = both(lean);
    skin.swim.set(own, energy*(1 - glide), bank, look);
    skin.laid.set(laid.left, laid.right);
    skin.voice.set(speak, tone);
    skin.phraseTime.value = phraseTime;
    limbs.pose(own, { reach:right, spread, point, palm, look }, { reach:left, spread, point, palm, look, touch }, grip);
  }
  /** How much this computer can draw: 2, 1 or 0, as in frame.fineness. May change at any time. */
  function draw(level) { follows = false; take(level); }
  function take(level) {
    drawn = level;
    const own = film.ultra ? 2 : Math.max(0, level - coarser);
    mesh.geometry = forms[own];
    if (own===2 && !schoolSize) mapFingers(mesh.geometry,shape.about.bones);
    skin.simple(own < 2);
  }
  /** Lets one of a school speak. */
  function say(index, speak, tone = 0) {
    voices.setXY(index, speak, tone);
    voices.needsUpdate = true;
  }
  take(fineness ?? film.fineness);
  swim(0);
  return { root, swim, mesh, say, draw };
}

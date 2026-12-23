/**
 * How a head sits on the cast's body. The cast draws one body. A character sheet gives the
 * person's proportions the way a model sheet does: height in head heights, and the neck in head
 * heights and face widths (cast.mjs). From those and the painted face's landmarks this module
 * works out how large the head is, where the chin rests above the collar, the neck that joins
 * them, the points a hand can touch, and how the camera frames the speaker.
 *
 * Figure units are the cast's own (opera-cast.js): x runs to the picture's right, y down, the
 * body's midline at x = 80. Head art is authored in the wearable head's units: the midline at
 * x = 400, the pupils at y = 185 and a mouth 40 below them.
 */

// The cast's body, from its own drawing: the pit of the neck and the floor under the soles.
const NOTCH = 81;
const FLOOR = 294;
const MIDLINE = 80;
// A worn head's units in figure units, and where its unscaled chin meets the body.
const HEAD_UNIT = .34;
const WORN_CHIN = { head: 240.6, figure: 72 };
const HEAD = { x: 400, eyes: 185, mouth: 225 };
// The picture is this wide for its height (the stage and the portrait frame agree on it).
const ASPECT = 140 / 175;
// A head without a painting: the wearable head's own face.
const drawn = Object.freeze({ chin: WORN_CHIN.head, halfWidth: 46 });

/** A painted face's chin and half its width, in head units. */
function paintedFace(material) {
  const scale = (HEAD.mouth - HEAD.eyes) / (material.mouth - material.eyes);
  return {
    chin: HEAD.eyes + (material.chin - material.eyes) * scale,
    halfWidth: (material.cheeks[1] - material.cheeks[0]) * scale / 2,
  };
}

const toHead = y => WORN_CHIN.head + (y - WORN_CHIN.figure) / HEAD_UNIT;

/**
 * An actor's anatomy in figure units. `transform` places the head art (in head units) so the
 * chin rests on the neck. `neck` is in head units, for the layer under the collar.
 */
export function anatomyOf(actor) {
  const { heads, neck, hands } = actor.build;
  const face = actor.material ? paintedFace(actor.material) : drawn;
  // The eyes sit halfway down a head. Standing height is `heads` of them, floor to crown.
  const painted = 2 * (face.chin - HEAD.eyes) * HEAD_UNIT;
  const head = (FLOOR - NOTCH) / (heads - 1 - neck.length);
  const scale = head / painted;
  const chin = NOTCH - neck.length * head;
  const eyes = chin - head / 2;
  const crown = chin - head;
  const half = face.halfWidth * HEAD_UNIT * scale;
  const mouth = eyes + (HEAD.mouth - HEAD.eyes) * HEAD_UNIT * scale;
  const transform = `translate(${HEAD.x} ${toHead(chin).toFixed(2)}) scale(${scale.toFixed(4)}) translate(${-HEAD.x} ${(-face.chin).toFixed(2)})`;
  return Object.freeze({
    head, scale, chin, eyes, crown, mouth, halfWidth: half, hands, transform,
    neck: Object.freeze({
      // Out of sight behind the jaw at the top, inside the collar at the bottom.
      top: toHead(chin - .2 * head), chin: toHead(chin), base: toHead(NOTCH + .02 * head),
      halfWidth: neck.width * half / HEAD_UNIT,
    }),
    // Where a hand can come to rest. The head's points are on the picture's right, and the
    // other side mirrors them. The heart is one place: the person's left, the picture's right.
    touch: Object.freeze({
      temple: [MIDLINE + .93 * half, eyes - .11 * head],
      chin: [MIDLINE + .16 * half, chin + .02 * head],
      cheek: [MIDLINE + .92 * half, mouth - .03 * head],
      heart: [MIDLINE + .2 * head, NOTCH + .62 * head],
      sternum: [MIDLINE, NOTCH + .5 * head],
    }),
  });
}

/**
 * The camera: `shot.head` is the head's height as a share of the picture's, and `shot.headroom`
 * the room above the crown, so every speaker is framed alike whatever their build.
 */
export function shotFrame(anatomy, shot) {
  const height = anatomy.head / shot.head;
  const width = height * ASPECT;
  const top = anatomy.crown - shot.headroom * height;
  return [MIDLINE - width / 2, top, width, height].map(n => +n.toFixed(2));
}

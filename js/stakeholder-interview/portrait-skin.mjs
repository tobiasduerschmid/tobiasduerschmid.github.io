/**
 * The hands belong to the face. A painted close-up already says what this person's skin looks
 * like in this light: read the lit and the shaded cheek from the painting itself, and give the
 * hands those tones and the body that light. A new character's hands then match their own face
 * with nothing to tune, and a sheet's `hands` colours remain an override.
 */
const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const luminance = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;
const channel = v => { const u = Math.max(0, v) / 255; return u <= .04045 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4; };
/** The share of light a colour reflects, 0 to 1. */
const linear = ([r, g, b]) => .2126 * channel(r) + .7152 * channel(g) + .0722 * channel(b);
// How much lighter a hand is drawn than the face's mid-tone: its back faces the lamp more
// squarely than a cheek does.
const TONE_GAIN = 1.1;
// The reflectance at which a highlight takes its full warm colour.
const REFLECT_FULL = .3;

/** Average a patch large enough that a freckle cannot tint the whole hand. */
function patch(context, image, map, x, y, side, illuminate) {
  const scale = 8 / side;
  context.resetTransform();
  context.clearRect(0, 0, 8, 8);
  context.setTransform(scale, 0, 0, scale, 4 - x * scale, 4 - y * scale);
  context.drawImage(image, 0, 0, map.width, map.height);
  illuminate(context);
  const { data } = context.getImageData(0, 0, 8, 8);
  const sum = [0, 0, 0];
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    for (let c = 0; c < 3; c++) sum[c] += data[i + c];
    seen++;
  }
  return seen ? sum.map(v => v / seen) : null;
}

/**
 * A palm carries little pigment: the darker the skin, the paler its palm beside it, and the less
 * brown. The colour is how much the palm brightens each channel of the skin under it (the cast
 * lays it over the palm as a colour dodge, so black leaves the skin as it is).
 */
function palmLift(tone) {
  const paler = Math.min(.4, Math.max(.07, (163 - luminance(tone)) / 190));
  return [.62, .78, .95].map(channel => 255 * (1 - 1 / (1 + channel * paler)));
}

/**
 * The skin of a painted face: tones for the hands, and where its light comes from as a
 * direction in the picture (x to the right, y down). Null when the painting cannot be read.
 */
export function skinTones(image, map, illuminate = () => {}) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    // A cheekbone catches much more light than the flat below it. The turn
    // towards the ear gives us the colour of skin facing away from the key.
    const span = map.mouth - map.eyes;
    const read = (x, down) => patch(context, image, map, x, map.eyes + down * span, .16 * span, illuminate);
    const cheeks = map.pupils.map(x => read(x, .61));
    const high = map.pupils.map(x => read(x, .41));
    const low = map.pupils.map((x, i) => read(x + .63 * (map.cheeks[i] - x), .48));
    // The face's own mid-tone: the middle half of many patches across both cheeks below the
    // cheekbones, so neither a cheekbone's sheen nor the shadow under it decides this skin's colour.
    const spread = map.pupils.flatMap((x, i) => [0, .3, .6].flatMap(across => [.56, .66, .76]
      .map(down => read(x + across * (map.cheeks[i] - x), down)))).filter(Boolean)
      .sort((a, b) => luminance(a) - luminance(b));
    const middle = spread.slice(Math.floor(spread.length / 4), Math.ceil(3 * spread.length / 4));
    canvas.width = 0;
    if (cheeks.some(cheek => !cheek) || !middle.length) return null;
    const [left, right] = cheeks;
    const fromRight = luminance(right) >= luminance(left);
    const [lit, shaded] = fromRight ? [right, left] : [left, right];
    // How much more light one cheek has than the other says how far round the light is.
    const contrast = Math.min(1, 3.5 * (luminance(lit) - luminance(shaded)) / Math.max(1, luminance(lit)));
    const peak = high.reduce((a, b) => b && luminance(b) > luminance(a) ? b : a, lit);
    const side = low[fromRight ? 0 : 1] ?? shaded;
    const skin = middle.reduce((sum, colour) => sum.map((v, c) => v + colour[c] / middle.length), [0, 0, 0]);
    // A hand's lit side catches more light than a cheek turned from the lamp.
    const tone = skin.map(v => v * TONE_GAIN);
    // Light adds to skin in proportion to what the skin reflects: the same lamp leaves a darker
    // highlight on darker skin. Scale the highlights' colour by that, so no hand outshines its face.
    const reflect = Math.min(1, Math.max(.35, linear(tone) / REFLECT_FULL));
    return {
      tone: hex(tone),
      // The pads and lights carry the face's own sheen, as bright as it shows on the cheekbone.
      pad: hex(mix(peak, tone, .32)),
      light: hex(mix(peak, [255, 212, 162], .31 * reflect)),
      rim: hex(mix(peak, [255, 238, 208], .69 * reflect)),
      mid: hex(mix(shaded, side, .62)),
      // Blood shows through at the knuckles, the fingertips and the heel of the palm.
      flush: hex([tone[0] * 1.06, tone[1] * .7, tone[2] * .45]),
      // Keep the deep occlusion between fingers warm, like the folds of the face.
      shade: hex([shaded[0] * .32, shaded[1] * .2, shaded[2] * .12]),
      palm: hex(palmLift(tone)),
      key: [(fromRight ? 1 : -1) * (.35 + .75 * contrast), -.72],
    };
  } catch {
    // A canvas that cannot be read leaves the sheet's or the costume's colours.
    return null;
  }
}

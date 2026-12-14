/**
 * The hands belong to the face. A painted close-up already says what this person's skin looks
 * like in this light: read the lit and the shaded cheek from the painting itself, and give the
 * hands those tones and the body that light. A new character's hands then match their own face
 * with nothing to tune, and a sheet's `hands` colours remain an override.
 */
const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const luminance = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;

/** The mean colour of a small square of the painting, in its registered pixels. */
function patch(context, image, map, x, y, side) {
  const scale = image.naturalWidth / map.width;
  context.clearRect(0, 0, 8, 8);
  context.drawImage(image, (x - side / 2) * scale, (y - side / 2) * scale, side * scale, side * scale, 0, 0, 8, 8);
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
function palmLift(lit) {
  const paler = Math.min(.44, Math.max(.06, (160 - luminance(lit)) / 130));
  return [.62, .78, .95].map(channel => 255 * (1 - 1 / (1 + channel * paler)));
}

/**
 * The skin of a painted face: tones for the hands, and where its light comes from as a
 * direction in the picture (x to the right, y down). Null when the painting cannot be read.
 */
export function skinTones(image, map) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    // The flat of each cheek, under the eye and above the corner of the mouth.
    const down = map.eyes + .62 * (map.mouth - map.eyes);
    const side = .2 * (map.mouth - map.eyes);
    const cheeks = map.pupils.map(x => patch(context, image, map, x, down, side));
    canvas.width = 0;
    if (cheeks.some(cheek => !cheek)) return null;
    const [left, right] = cheeks;
    const fromRight = luminance(right) >= luminance(left);
    const [lit, shaded] = fromRight ? [right, left] : [left, right];
    // How much more light one cheek has than the other says how far round the light is.
    const contrast = Math.min(1, 3.5 * (luminance(lit) - luminance(shaded)) / Math.max(1, luminance(lit)));
    const tone = mix(lit, shaded, .55);
    return {
      tone: hex(tone),
      // The fleshy pads and the lit side take the lit cheek's own colour, never a paler one:
      // a washed-out hand beside a warm face is the first thing that gives it away.
      pad: hex(lit),
      light: hex(mix(lit, [255, 206, 160], .22)),
      rim: hex(mix(lit, [255, 228, 196], .45)),
      mid: hex(mix(tone, shaded, .7).map(v => v * .9)),
      // Blood shows through at the knuckles, the fingertips and the heel of the palm.
      flush: hex([tone[0] * 1.03, tone[1] * .72, tone[2] * .64]),
      // A hand's own shadows are deeper than a cheek's: darken the shaded side, keeping its hue.
      shade: hex(shaded.map(v => v * .34)),
      palm: hex(palmLift(lit)),
      key: [(fromRight ? 1 : -1) * (.35 + .75 * contrast), -.72],
    };
  } catch {
    // A canvas that cannot be read leaves the sheet's or the costume's colours.
    return null;
  }
}

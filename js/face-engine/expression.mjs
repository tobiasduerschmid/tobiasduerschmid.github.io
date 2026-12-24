// All controls are sampled at the same presentation time. Positive smile
// draws the lip corners up. Positive inner lifts the medial brows. A
// negative squint opens the eyes. Speech owns the jaw and the lip seal.
const neutral = {
  jaw:0, wide:0, round:0, smile:0, blink:0, brow:0, inner:0, tilt:0,
  squint:0, press:0, gazeX:0, gazeY:0, nod:0, turn:0, breath:.5,
};

const signed = x=>Math.max(-1,Math.min(1,x));
const lowest=.6;

// Keep subtle intentions legible at small sizes without overshooting
// at full expression or changing the resting position.
function gain(value,strength) {
  const t=signed(value);
  return t*(1+strength*(1-Math.abs(t)));
}

export function expressivePose(input={},response={}) {
  const p={...neutral,...input};
  const {brow=.3,cheek=.32,corner=.24} = response;
  const joy=Math.max(0,p.smile);
  const concern=Math.max(0,-p.smile)*Math.max(0,-p.brow);
  const focus=Math.max(0,p.press)*Math.max(0,-p.brow);
  p.smile=gain(p.smile,corner);
  // The corners of a mouth sink by half a centimetre at most, much less than they
  // rise. Below that a face shows its sorrow with the brows and the chin.
  if (p.smile<0) p.smile=-lowest*Math.tanh(-p.smile/lowest);
  p.brow=gain(p.brow,brow);
  p.inner=gain(p.inner+.45*concern-.21*focus,brow);
  // The cheek holds the lower lid up throughout a smile, including
  // mid-blink. The lid solver closes the remaining aperture.
  p.squint=signed(p.squint+cheek*(joy+.5*focus-.43*Math.max(0,p.brow)));
  return p;
}

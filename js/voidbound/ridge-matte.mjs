// Lifts the loose hair off the painted night. A strand finer than a pixel
// covers only part of it, so the painted colour is a blend of hair and sky.
// A threshold on that colour breaks a thin strand into pieces and cuts its
// tip off blunt. Estimate the sky behind the hair instead and solve each
// pixel for the fraction that the hair covers.
const cell = 8;
const rounds = 40;
const fullHair = 118;   // red of a strand that fills its pixel
const warmth = .55;     // red against blue: above this it is hair, not a star
const visible = 18;     // coverage out of 255 that still leads along a strand
const gap = 3;          // pixels that a strand may fade out between two others

// The sky is out of focus, so one colour per cell describes it. Where hair
// fills a whole cell, let the colour of the cells around it spread inwards.
function skyBehind({ data, width, height }, solid, darkest) {
  const w = Math.ceil(width/cell), h = Math.ceil(height/cell);
  let sky = new Float32Array(w*h*4);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const p = i*4, c = ((y/cell|0)*w+(x/cell|0))*4, red = data[p];
    if (solid[i] || data[p+2] < darkest || red > .62*data[p+2]+10 || sky[c+3] && red >= sky[c]) continue;
    sky[c] = red;
    sky[c+1] = data[p+1];
    sky[c+2] = data[p+2];
    sky[c+3] = 1;
  }
  for (let round = 0; round < rounds; round++) {
    // First smooth the known sky, then only fill what is still unknown.
    const smoothing = round < 4;
    const next = sky.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = (y*w+x)*4;
      if (!!sky[c+3] !== smoothing) continue;
      let count = 0, r = 0, g = 0, b = 0;
      for (let v = Math.max(0,y-1); v <= Math.min(h-1,y+1); v++)
        for (let u = Math.max(0,x-1); u <= Math.min(w-1,x+1); u++) {
          const n = (v*w+u)*4;
          if (!sky[n+3]) continue;
          count++;
          r += sky[n];
          g += sky[n+1];
          b += sky[n+2];
        }
      if (count) next.set([r/count,g/count,b/count,1],c);
    }
    sky = next;
  }
  return { sky, w, h };
}

function ramp(a,b,v) {
  const t = Math.min(1,Math.max(0,(v-a)/(b-a)));
  return t*t*(3-2*t);
}

// Follow every strand from the head outwards. What cannot be reached is a
// speck of the painted sky, or a tip whose strand the painter left out.
function dropLoosePieces({ data, width, height }, solid) {
  const reached = new Uint8Array(width*height);
  const queue = [];
  const inside = i => solid[i] === 255;
  for (let i = 0; i < reached.length; i++) if (solid[i]) {
    reached[i] = 1;
    // The inner pixels lead nowhere. Start from the rim.
    if (![i,i-1,i+1,i-width,i+width].every(inside)) queue.push(i);
  }
  while (queue.length) {
    const i = queue.pop(), x = i%width, y = i/width|0;
    for (let v = Math.max(0,y-gap); v <= Math.min(height-1,y+gap); v++)
      for (let u = Math.max(0,x-gap); u <= Math.min(width-1,x+gap); u++) {
        const n = v*width+u;
        if (reached[n]) continue;
        reached[n] = data[n*4+3] >= visible ? 1 : 2;
        if (reached[n] === 1) queue.push(n);
      }
  }
  // The faint border of a strand was passed on the way and stays.
  for (let i = 0; i < reached.length; i++) if (!reached[i]) data[i*4+3] = 0;
}

// `image` holds the painting, `solid` how much of each pixel, 0 to 255, the
// head and the body of the ponytail cover. Leaves the colour of the hair
// itself and its coverage in `image`. No sky has less blue than `darkest`.
export function liftHair(image, solid, darkest = 0) {
  const { data, width, height } = image;
  const { sky, w, h } = skyBehind(image,solid,darkest);
  const behind = [0,0,0];
  for (let y = 0, i = 0; y < height; y++) {
    const v = Math.max(0,Math.min(h-1.001,(y+.5)/cell-.5)), j = v|0, t = v-j;
    for (let x = 0; x < width; x++, i++) {
      if (solid[i] === 255) continue;
      const u = Math.max(0,Math.min(w-1.001,(x+.5)/cell-.5)), a = u|0, s = u-a;
      const c = (j*w+a)*4, d = c+w*4, p = i*4;
      for (let k = 0; k < 3; k++)
        behind[k] = (sky[c+k]*(1-s)+sky[c+4+k]*s)*(1-t)+(sky[d+k]*(1-s)+sky[d+4+k]*s)*t;
      const red = data[p]-behind[0], blue = data[p+2]-behind[2];
      const lit = Math.min(1,Math.max(0,(red-2)/(fullHair-behind[0])))*ramp(4,16,red-warmth*blue);
      // Hair in shadow is as red as the sky but hides its blue.
      const shade = blue < 0 ? ramp(.12,.8,-blue/behind[2])*ramp(14,30,behind[2]) : 0;
      const cover = 1-(1-solid[i]/255)*(1-Math.max(lit,shade));
      if (cover) for (let k = 0; k < 3; k++) data[p+k] = (data[p+k]-(1-cover)*behind[k])/cover;
      data[p+3] = 255*cover;
    }
  }
  dropLoosePieces(image,solid);
}

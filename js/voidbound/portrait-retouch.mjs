// The paintings of the crew, retouched for large pictures. A painter's blue light lies on bare skin as a flat patch with a
// hard border. Here the skin under it comes back, with its own pores, stubble and form, and only a soft half of the light.
// The captain gets single strands into the pale lock at his temple, and a line on his cheek that was too long and too even.
//
// Lengths are units of a portrait, which is 724 high. It is done once, before the painting goes to the graphics card, and
// if possible beside the page, see portrait-retouch-worker.mjs.

/**
 * Bare skin under blue light, by the name of a portrait. AREA is the outline of the patch with some skin round it.
 * BESIDE is a line down the clean skin next to it, as [y, x], from where the colour comes. GREY is how much of the colour
 * goes where a beard grows, and COLD between which two shares a colour counts as blue light. SOFT is how wide
 * the edge of the area is: narrow where the background or the collar begins right beside it. FILLED also paints over the dark
 * background at the edge of a neck, which would show there as a line.
 */
const rims = {
  pilot:[
    { area:[[316,158],[348,164],[350,190],[352,216],[356,300],[356,436],[330,446],[296,422],[274,394],[260,356],[262,322],[258,298],[270,282],[272,262],[272,240],[278,214],[292,184]], beside:[[222,346],[300,356],[380,360],[430,362]], cold:[-.46,-.22] },
    // Cover the whole nape, including the strip seen only as the jaw turns.
    { area:[[226,353],[267,353],[300,380],[318,424],[326,500],[300,515],[242,487],[232,432]], beside:[[354,300],[400,300],[440,322],[487,334]], cold:[-.46,-.22], filled:true, soft:6 },
  ],
  captain:[
    { area:[[228,318],[262,322],[286,370],[284,424],[258,452],[238,428],[222,394],[220,350]], beside:[[318,290],[450,294]], grey:.35, cold:[-.15,.03] },
    { area:[[201,428],[222,424],[250,446],[258,484],[222,474],[201,467]], beside:[[412,250],[492,268]], soft:2 },
  ],
  // Her light had drops on every pore. So the whole strip goes, and not only what is blue in it.
  hana:[{ area:[[258,360],[276,366],[304,392],[314,440],[308,512],[272,520],[263,503],[262,470],[264,440],[262,400]], beside:[[384,336],[512,334]], cold:[-.9,-.7], soft:6, filled:true }],
  engineer:[{ area:[[262,410],[306,416],[322,470],[318,522],[262,510]], beside:[[414,324],[520,330]] }],
};

// The pale lock at the captain's temple, on the side of the light.
const lock = [[492,82],[518,92],[540,136],[556,186],[568,232],[566,276],[550,282],[538,236],[528,184],[508,134],[494,104]];
// The line on his cheek as [x, y], and how much of it goes, from its beginning to its end.
const crease = { path:[[352,222],[341,226],[329,233.5],[316,239],[307,247],[299,257],[293,268],[289.5,278],[284.5,291]], gone:[.35,.75,.55,.95,1,1,1,1,1] };
const secondCrease = { path:[[321,308],[322,330],[321,350],[322,364]], gone:[.3,.7,.5,.8] };

// The painter's blue light runs as a thin line along the rim of his ear and in the fold inside it, sharp as a cut. SHADED: the skin of the ear
// goes on to its edge and turns away there. It lies to the right of the line.
const earRims = [
  { path:[[149,252],[144,262],[141,280],[141,296],[148,316],[153,330],[162,344],[172,352],[181,357],[190,365]], gone:[.3,.8,.95,.95,.95,.95,.95,.95,.9,.3], shaded:.72 },
  { path:[[161,285],[157.5,293],[156,302],[157,316],[161,328]], gone:[.7,.95,1,1,.7] },
  { path:[[185,331],[187,341]], gone:[.7,.6] },
];

// Only the sharp streaks from the old blue rim light. The soft edge
// and the shadow inside Malik's ear still turn under the cabin lights.
const pilotEar = [
  { path:[[234,327],[234,331],[235,335],[236,339],[233,342],[231,346],[230,349],[230,352]], gone:[.25,.85,.9,.9,.9,.9,.82,.28] },
  { path:[[211,299],[209,305],[209,313],[210,320],[212,326],[213,328]], gone:[.2,.65,.78,.74,.6,.16] },
  { path:[[234,258],[239,258],[244,259]], gone:[.22,.83,.22] },
];

/** An empty picture to draw on, on the page or in a worker. */
const blank = (width, height) => globalThis.document ? Object.assign(document.createElement('canvas'), { width, height }) : new OffscreenCanvas(width, height);
const mix = (a, b, t) => a+(b-a)*t;
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const smooth = (x, from, to) => { const t = clamp((x-from)/(to-from)); return t*t*(3-2*t); };

/** The mean of every value over a square of 2 RADIUS + 1, twice, which comes close to a soft blur. */
function blurred(values, width, height, radius) {
  let from = values;
  for (let round = 0; round < 2; round++) for (const [step, lines, along, across] of [[1, height, width, width], [width, width, height, 1]]) {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const at = i => line*across+clamp(i, 0, along-1)*step;
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += from[at(i)];
      for (let i = 0; i < along; i++) { to[at(i)] = sum/(2*radius+1); sum += from[at(i+radius+1)]-from[at(i-radius)]; }
    }
    from = to;
  }
  return from;
}

/** The outline as a mask with a soft edge. */
function maskOf(area, x, y, width, height, scale, soft) {
  const pen = blank(width, height).getContext('2d', { willReadFrequently:true });
  pen.fillStyle = '#fff';
  pen.beginPath();
  for (const [u, v] of area) pen.lineTo((u-x)*scale, (v-y)*scale);
  pen.fill();
  const { data } = pen.getImageData(0, 0, width, height), mask = new Float32Array(width*height);
  for (let i = 0; i < mask.length; i++) mask[i] = data[4*i+3]/255;
  return blurred(mask, width, height, Math.round(soft*scale/2));
}

const across = (line, y) => {
  if (y >= line.at(-1)[0]) return line.at(-1)[1];
  const i = clamp(line.findIndex(([at]) => at > y), 1, line.length-1), [[a, u], [b, v]] = [line[i-1], line[i]];
  return u+(v-u)*clamp((y-a)/(b-a));
};

const margin = 14; // units round a patch that its soft edges need
const half = [.012, .062, .088]; // the blue light that is left on the skin

function freeSkin(pen, left, scale, { area, beside, grey = 0, cold:[least, most] = [-.36, -.12], soft:edge = 9, filled = false }) {
  const xs = [...area.map(([x]) => x), ...beside.map(([, x]) => x)], ys = area.map(([, y]) => y);
  const x = Math.min(...xs)-margin, y = Math.min(...ys)-margin, width = Math.round((Math.max(...xs)+margin-x)*scale), height = Math.round((Math.max(...ys)+margin-y)*scale);
  const picture = pen.getImageData(Math.round(left+x*scale), Math.round(y*scale), width, height), { data } = picture, count = width*height;
  const colour = [0, 1, 2].map(k => Float32Array.from({ length:count }, (_, i) => data[4*i+k]/255)), [red, green, blue] = colour;
  const px = units => Math.max(1, Math.round(units*scale)), soft = (values, units) => blurred(values, width, height, px(units));
  const light = red.map((r, i) => .3*r+.55*green[i]+.15*blue[i]);
  // How far a colour is on the cold side, as a share of its red. Skin of any shade lies near -.5.
  const chill = soft(red.map((r, i) => (Math.min(green[i], blue[i])-r)/Math.max(.06, r)), .7);
  const mask = maskOf(area, x, y, width, height, scale, edge), patch = chill.map((c, i) => mask[i]*smooth(c, least, most)), glow = soft(chill.map((c, i) => mask[i]*smooth(c, 0, .9)), 7);
  const donorAt = Array.from({ length:height }, (_, row) => row*width+clamp(Math.round((across(beside, y+row/scale)-x)*scale), 0, width-1));
  const near = colour.map(values => soft(values, 4)), lightOf = i => .3*near[0][i]+.55*near[1][i]+.15*near[2][i];
  // The skin comes in from all sides where it is clean, so the patch has no border. Hair and background do not count.
  const clean = light.map((l, i) => (1-smooth(chill[i], least-.1, least))*smooth(l, .45*lightOf(donorAt[Math.floor(i/width)]), .8*lightOf(donorAt[Math.floor(i/width)]))), known = soft(clean, 13), wide = colour.map(values => soft(values.map((v, i) => v*clean[i]), 13));
  // Pores, stubble and creases stay: how light a point is among its neighbours in the patch.
  const inside = soft(patch, 1.6), around = soft(light.map((l, i) => l*patch[i]), 1.6), deep = soft(patch, 9);
  for (let i = 0; i < light.length; i++) {
    if (patch[i] < .004 && glow[i] < .004) continue;
    // A dark hair over the skin stays.
    const donor = donorAt[Math.floor(i/width)], share = patch[i]*(filled ? 1 : smooth(light[i], .22*lightOf(donor), .5*lightOf(donor))), few = .06;
    // The filled strip includes bright specks from the blue rim. Keep dark flyaways, but limit those highlights.
    const grain = inside[i] > .02 ? clamp(light[i]*inside[i]/Math.max(.004, around[i]), .80, filled ? 1.05 : 1.22) : 1, form = 1-(filled ? .08 : .30)*smooth(deep[i], .45, 1);
    const skin = [0, 1, 2].map(k => (wide[k][i]+few*near[k][donor])/(known[i]+few)), plain = .3*skin[0]+.55*skin[1]+.15*skin[2];
    for (let k = 0; k < 3; k++) data[4*i+k] = 255*clamp(mix(colour[k][i], mix(skin[k], plain, grey)*form*grain, share)+half[k]*glow[i]*grain);
  }
  pen.putImageData(picture, Math.round(left+x*scale), Math.round(y*scale));
}

/**
 * A neck beside its face. The painter lit it in another colour, and hardly any shade fell on it from the jaw. JAW is the
 * line of the jaw from the ear to the chin, TINT brings the skin to the hue of the cheek, and FRONT is the edge below the chin.
 */
const necks = {
  hana:{ area:[[262,352],[270,372],[281,384],[292,398],[304,408],[317,418],[345,434],[374,447],[403,456],[432,462],[464,463],[462,500],[466,546],[480,580],[300,580],[286,556],[262,504],[269,470],[273,440],[270,400]],
    jaw:[[264,350],[276,370],[292,390],[317,415],[345,432],[374,445],[403,454],[432,461],[460,461]], tint:[1.01,1,1.11], front:457 },
};
// A hard diagonal of sunlight was painted just below Sophia's chin. Diffuse it within the neck, keeping the
// chin and the collar out of the average. Let some of that light reach the original beauty mark in deep shade.
function diffuseNeckLight(pen, left, scale) {
  const x = Math.round(left+372*scale), y = Math.round(463*scale);
  const width = Math.round(82*scale), height = Math.round(58*scale);
  const picture = pen.getImageData(x, y, width, height), { data } = picture;
  const weights = new Float32Array(width*height);
  for (let i = 0; i < weights.length; i++) {
    const u = (i%width+.5)/scale, v = (Math.floor(i/width)+.5)/scale;
    const light = smooth(u, 18, 43)*(1-smooth(u, 72, 82))*(1-smooth(v, 16, 58));
    const mark = 1-smooth(Math.hypot(u-14.7, v-19.9), 1.3, 3);
    weights[i] = .85*light+.46*mark;
  }
  for (let channel = 0; channel < 3; channel++) {
    const values = Float32Array.from(weights, (_, i) => data[4*i+channel]);
    const diffuse = blurred(values, width, height, Math.round(10*scale));
    for (let i = 0; i < weights.length; i++) data[4*i+channel] = mix(values[i], diffuse[i], weights[i]);
  }
  pen.putImageData(picture, x, y);
}

function shadeNeck(pen, left, scale, { area, jaw, tint, front }) {
  const xs = area.map(([x]) => x), ys = area.map(([, y]) => y), x = Math.min(...xs)-margin, y = Math.min(...ys)-margin;
  const width = Math.round((Math.max(...xs)+margin-x)*scale), height = Math.round((Math.max(...ys)+margin-y)*scale), picture = pen.getImageData(Math.round(left+x*scale), Math.round(y*scale), width, height), { data } = picture;
  const mask = maskOf(area, x, y, width, height, scale, 8);
  // The outline is constant down each column. Continue the last horizontal segment beyond the chin.
  const outline = Array.from({ length:width }, (_, column) => {
    const u = x+column/scale, next = jaw.findIndex(([at]) => at > u);
    const k = next < 0 ? jaw.length-1 : Math.max(1, next);
    const [a, b] = jaw[k-1], [c, d] = jaw[k], slope = (d-b)/(c-a);
    return { at:b+(u-a)*slope, cosine:1/Math.hypot(1, slope), round:.28*smooth(u, front-43, front) };
  });
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] < .004) continue;
    const { at, cosine, round } = outline[i%width], v = y+Math.floor(i/width)/scale;
    // Close under the jaw it is dark, and the shade runs out softly down the neck. It is warm, for the skin shines through.
    const below = Math.max(0, v-at)*cosine, shade = .10*Math.exp(-((below/17)**2))+.25*Math.exp(-((below/47)**2));
    // Only skin takes the tint, not the collar.
    const skin = smooth(data[4*i]-data[4*i+2], 14, 50);
    for (let k = 0; k < 3; k++) data[4*i+k] *= mix(1, mix(1, tint[k], skin)*(1-shade*[.86, 1, 1][k])*(1-round), mask[i]);
  }
  pen.putImageData(picture, Math.round(left+x*scale), Math.round(y*scale));
}

/** Closes a line by the skin on both sides of it, here more and there less. */
function heal(pen, left, scale, { path, gone, shaded }) {
  const wide = 9, xs = path.map(([x]) => x), ys = path.map(([, y]) => y), x = Math.min(...xs)-wide, y = Math.min(...ys)-wide;
  const width = Math.round((Math.max(...xs)+wide-x)*scale), height = Math.round((Math.max(...ys)+wide-y)*scale), picture = pen.getImageData(Math.round(left+x*scale), Math.round(y*scale), width, height), { data } = picture, before = Uint8ClampedArray.from(data);
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    const u = x+column/scale, v = y+row/scale;
    let near = Infinity, share = 0, normal;
    for (let k = 1; k < path.length; k++) {
      const [[a, b], [c, d]] = [path[k-1], path[k]], long = Math.hypot(c-a, d-b), t = clamp(((u-a)*(c-a)+(v-b)*(d-b))/long**2), away = Math.hypot(u-a-t*(c-a), v-b-t*(d-b));
      if (away < near) { near = away; share = mix(gone[k-1], gone[k], t); normal = [(d-b)/long, (a-c)/long]; }
    }
    const much = share*(1-smooth(near, 1.6, 4));
    if (much <= 0) continue;
    const i = 4*(row*width+column), beside = side => 4*(clamp(Math.round(row+side*normal[1]*5.5*scale), 0, height-1)*width+clamp(Math.round(column+side*normal[0]*5.5*scale), 0, width-1));
    for (let k = 0; k < 3; k++) data[i+k] = mix(before[i+k], shaded ? shaded*before[beside(1)+k] : .5*(before[beside(1)+k]+before[beside(-1)+k]), much);
  }
  pen.putImageData(picture, Math.round(left+x*scale), Math.round(y*scale));
}

/** Takes the glare off the lock and brings out the strands that are painted in it. */
function comb(pen, left, scale) {
  const xs = lock.map(([x]) => x), ys = lock.map(([, y]) => y), x = Math.min(...xs)-margin, y = Math.min(...ys)-margin;
  const width = Math.round((Math.max(...xs)+margin-x)*scale), height = Math.round((Math.max(...ys)+margin-y)*scale), picture = pen.getImageData(Math.round(left+x*scale), Math.round(y*scale), width, height), { data } = picture;
  const light = Float32Array.from({ length:width*height }, (_, i) => (.3*data[4*i]+.55*data[4*i+1]+.15*data[4*i+2])/255), around = blurred(light, width, height, Math.round(3*scale)), near = blurred(light, width, height, Math.max(1, Math.round(.5*scale))), mask = maskOf(lock, x, y, width, height, scale, 16);
  for (let i = 0; i < light.length; i++) {
    if (mask[i] < .004) continue;
    // A fine grain along the fall of the hair makes single hairs of what the painter left smooth.
    const u = x+i%width/scale, v = y+Math.floor(i/width)/scale-110, fall = u-505-.62*v+.0013*v*v, hair = grain(fall*.5)*.55+grain(fall*.95+40)*.45;
    const strand = clamp((near[i]/Math.max(.03, around[i]))**1.8, .5, 1.45)*(.80+.40*hair), much = mask[i];
    const calm = mix(.74, .56, clamp((v-90)/150));
    for (let k = 0; k < 3; k++) data[4*i+k] *= mix(1, calm*strand*[1.02, .97, .90][k], much);
  }
  pen.putImageData(picture, Math.round(left+x*scale), Math.round(y*scale));
}
/** Uneven steps between 0 and 1 along a line, softly joined. */
function grain(x) {
  const at = Math.floor(x), draw = n => { const v = Math.sin(n*12.9898)*43758.5453; return v-Math.floor(v); };
  return mix(draw(at), draw(at+1), smooth(x-at, 0, 1));
}

/** The captain's earpiece, the one that he wears at his desk: a dark case in the hollow of the ear, with a narrow lamp. */
function earpiece(pen, left, scale) {
  pen.save();
  pen.translate(left, 0); pen.scale(scale, scale); pen.translate(200, 319); pen.rotate(.12);
  pen.filter = `blur(${2.2*scale}px)`; pen.fillStyle = 'rgba(10,5,4,.75)';
  pen.beginPath(); pen.ellipse(1, 2, 12, 18, 0, 0, 7); pen.fill();
  pen.filter = `blur(${.35*scale}px)`;
  const case_ = pen.createLinearGradient(-9, -8, 9, 10);
  case_.addColorStop(0, '#39424a'); case_.addColorStop(.35, '#171c21'); case_.addColorStop(1, '#07090b');
  pen.fillStyle = case_;
  pen.beginPath(); pen.ellipse(0, 0, 9.5, 15.5, 0, 0, 7); pen.fill();
  pen.strokeStyle = 'rgba(120,140,150,.45)'; pen.lineWidth = .7;
  pen.beginPath(); pen.ellipse(0, 0, 8.6, 14.6, 0, 2.7, 4.6); pen.stroke();
  pen.lineCap = 'round';
  pen.strokeStyle = 'rgba(40,190,220,.45)'; pen.lineWidth = 4.4;
  pen.beginPath(); pen.moveTo(-.5, -8); pen.lineTo(.5, 7.5); pen.stroke();
  pen.strokeStyle = '#a6f6ff'; pen.lineWidth = 2;
  pen.beginPath(); pen.moveTo(-.5, -7.5); pen.lineTo(.5, 7); pen.stroke();
  pen.restore();
}

/**
 * Retouches PICTURE, whose portraits stand side by side in the order of NAMES, one small step after the other. Goes on
 * with every `next()` and returns a canvas at the end.
 */
export function *retouch(picture, names) {
  const canvas = blank(picture.width, picture.height), pen = canvas.getContext('2d', { alpha:false, willReadFrequently:true });
  pen.drawImage(picture, 0, 0);
  yield;
  const scale = canvas.height/724;
  for (const [column, name] of names.entries()) {
    const left = column*canvas.height;
    for (const rim of rims[name] ?? []) { freeSkin(pen, left, scale, rim); yield; }
    if (name === 'hana') { diffuseNeckLight(pen, left, scale); yield; }
    if (necks[name]) { shadeNeck(pen, left, scale, necks[name]); yield; }
    if (name === 'pilot') { for (const rim of pilotEar) heal(pen, left, scale, rim); yield; }
    if (name !== 'captain') continue;
    heal(pen, left, scale, crease); heal(pen, left, scale, secondCrease); yield;
    for (const rim of earRims) heal(pen, left, scale, rim);
    yield;
    comb(pen, left, scale); yield;
    earpiece(pen, left, scale); yield;
  }
  return canvas;
}

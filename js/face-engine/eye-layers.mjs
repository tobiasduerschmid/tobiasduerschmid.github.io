import { eyelid } from './geometry.mjs';

// A painted eye shows one gaze. To let it look elsewhere, the painting is
// taken apart into what moves differently:
//
//   painting = light * ball + glass
//
// `light` is how plain white looks at each place, with the shade of the lids
// and the colour of the room. It stays with the lids. `ball` is the share of
// that light which the eyeball gives back, 1 on the white and less on the
// iris. It turns. `glass` holds the reflections on the cornea, which move less
// than the iris.
//
// The alpha of `light` is the light that reaches the iris.
//
// Places are in portrait units. A height is 0 at the upper lid and 1 at the
// lower one. A radius is 1 at the rim of the iris.
export const eyeLayers = ['light','ball','glass'];

// The share of light that a full channel of the ball stands for.
export const ballRange = 1.25;

// The iris fades into the white between these radii.
export const softRim = [.905,1.095];

// Portrait units around the lids that the layers still cover.
const margin = 9;

const channels = [0,1,2];
const mix = (a,b,t) => a+(b-a)*t;
const clamp = (x,low,high) => Math.max(low,Math.min(high,x));
const smooth = (from,to,x) => { const t = clamp((x-from)/(to-from),0,1); return t*t*(3-2*t); };
const brightness = colour => .3*colour(0)+.59*colour(1)+.11*colour(2);
const average = values => values.reduce((sum,value) => sum+value,0)/values.length;
function softMin(a, b, width) {
  const near = Math.max(0,1-Math.abs(a-b)/width);
  return Math.min(a,b)-near*near*width*.25;
}

// Blurs a plane along its rows (`step` 1) or its columns (`step` columns).
function blurred(plane, columns, rows, sigma, step) {
  const reach = Math.ceil(2.5*sigma), weights = Array.from({ length:2*reach+1 },(_,k) => Math.exp(-((k-reach)**2)/(2*sigma*sigma)));
  const total = weights.reduce((sum,weight) => sum+weight,0), length = step===1 ? columns : rows;
  return plane.map((_,n) => {
    const place = step===1 ? n%columns : Math.floor(n/columns), first = n-place*step;
    let sum = 0;
    for (let k = -reach; k<=reach; k++) sum += weights[k+reach]*plane[first+clamp(place+k,0,length-1)*step];
    return sum/total;
  });
}

// The part of the portrait around one eye that its layers cover.
export function eyeFrame(lids) {
  const x = lids[0][0]-margin, y = Math.min(...lids.map(([,top]) => top))-margin;
  const right = lids.at(-1)[0]+margin, bottom = Math.max(...lids.map(([,,low]) => low))+margin;
  return { x, y, width:right-x, height:bottom-y };
}

// The painting around an eye, read by place instead of by texel.
function reader({ pixels,columns,rows,frame }, lids, [centreX,centreY,radiusX,radiusY]) {
  const across = frame.width/columns, down = frame.height/rows;
  const xOf = column => frame.x+(column+.5)*across;
  const upper = new Float32Array(columns), lower = new Float32Array(columns);
  for (let i = 0; i<columns; i++) [upper[i],lower[i]] = eyelid(lids,xOf(i));
  const columnAt = x => clamp(Math.round((x-frame.x)/across-.5),0,columns-1);
  return {
    columns, xOf, columnAt, upper, lower,
    nearest:(x, y) => clamp(Math.round((y-frame.y)/down-.5),0,rows-1)*columns+columnAt(x),
    atHeight(x, height) { const i = columnAt(x); return mix(upper[i],lower[i],height); },
    heightAt(column, y) { return (y-upper[column])/Math.max(.3,lower[column]-upper[column]); },
    value(x, y, c) {
      const i = clamp((x-frame.x)/across-.5,0,columns-1.001), j = clamp((y-frame.y)/down-.5,0,rows-1.001);
      const left = Math.floor(i), top = Math.floor(j), here = 4*(top*columns+left)+c, below = here+4*columns, t = i-left;
      return mix(mix(pixels[here],pixels[here+4],t),mix(pixels[below],pixels[below+4],t),j-top)/255;
    },
    texel:(at, c) => pixels[at+c]/255,
    // The grain of the painting: how much brighter each texel is than its
    // surroundings within about a portrait unit. Glints brighter than `most`
    // do not count.
    grain(most) {
      const light = Float32Array.from({ length:columns*rows },(_,n) => Math.min(most,brightness(c => pixels[4*n+c])/255));
      const around = blurred(blurred(light,columns,rows,1.1/across,1),columns,rows,1.1/down,columns);
      return light.map((value,n) => value/Math.max(.02,around[n]));
    },
    // Fills one layer, four values from 0 to 1 for every texel.
    layer(paint) {
      const layer = new Uint8ClampedArray(4*columns*rows);
      for (let column = 0; column<columns; column++) {
        const paintAt = paint(column,(xOf(column)-centreX)/radiusX);
        for (let row = 0; row<rows; row++) {
          const y = frame.y+(row+.5)*down, at = 4*(row*columns+column);
          const colour = paintAt(at,y,(y-centreY)/radiusY);
          for (let c = 0; c<4; c++) layer[at+c] = 255*colour[c];
        }
      }
      return layer;
    },
  };
}

// Colours between the lids are listed at this many heights.
const levels = 32;
const heightOf = level => (level+.5)/levels;

// The bare white on one side of the iris, `side` -1 or 1: the ring around the
// iris on which it is brightest. Closer in the blur of the rim darkens it.
// `join` names another ring, in iris radii. `edge` is where the ring lies at
// each level, `painted` the colours there. `clean` has no blur of the lower
// lid, and `crest` is `clean` on the brightest ring.
function whiteBeside(read, [centreX,centreY,radiusX,radiusY], side, join) {
  function ring(reach) {
    const edge = new Float32Array(levels), painted = new Float32Array(3*levels);
    for (let level = 0; level<levels; level++) {
      const height = heightOf(level);
      let x = centreX+side*radiusX;
      // Follow the curve at this height out to the ring.
      for (let pass = 0; pass<4; pass++) {
        const rise = (read.atHeight(x,height)-centreY)/radiusY;
        x = centreX+side*radiusX*Math.sqrt(Math.max(.02,reach*reach-rise*rise));
      }
      edge[level] = x;
      for (const c of channels) painted[3*level+c] = read.value(x,read.atHeight(x,height),c);
    }
    const open = average(Array.from({ length:levels>>2 },(_,k) => brightness(c => painted[3*((levels>>1)+k)+c])));
    return { edge, painted, open };
  }
  const brightest = [1.06,1.09,1.12,1.15,1.18,1.21,1.24].map(ring).reduce((best,next) => next.open>1.01*best.open ? next : best);
  const { edge, painted } = join ? ring(join) : brightest, clean = withoutGlints(painted);
  return { edge, painted, clean, crest:join ? withoutGlints(brightest.painted) : clean };
}

// Takes the glints off a ring of white, in place, and returns the ring without
// the blur of the lower lid.
function withoutGlints(painted) {
  const light = level => brightness(c => painted[3*level+c]), clean = new Float32Array(3*levels);
  let brightest = levels>>1;
  for (let level = brightest; level<.88*levels; level++) if (light(level)>light(brightest)) brightest = level;
  for (const c of channels) {
    // Upwards the shade of the lid only deepens. What is brighter is a glint.
    for (let at = 3*brightest-3+c; at>=0; at -= 3) painted[at] = Math.min(painted[at],painted[at+3]);
    for (let level = 0; level<levels; level++) for (let k = -4; k<=4; k++) {
      clean[3*level+c] += painted[3*clamp(level+k,0,brightest)+c]*(5-Math.abs(k))/25;
    }
  }
  return clean;
}

const atLevel = (list, height) => {
  const place = clamp(height*levels-.5,0,levels-1.001), level = Math.floor(place);
  return mix(list[level],list[level+1],place-level);
};

// How plain white looks in every column, as `white(column, height, c)`. Where
// the painted iris hides it, it passes from the white on the left of the iris
// to the white on the right. `depth(x, height)` is the distance from the nearest
// place where the painting shows it, below 0 there. `noseSide` is -1 if the nose
// is on the left. With a `join` the new white is rounder: brightest in the
// middle, and it falls to the slope of the painted white at that ring.
function plainWhite(read, rim, noseSide, join) {
  const left = whiteBeside(read,rim,-1), right = whiteBeside(read,rim,1,join), near = .5*rim[2];
  const tones = new Float32Array(3*levels*read.columns), redder = [.03,-.022,-.03];
  const [lashShade,lashReach] = join ? [.3,.6] : [.24,.5];
  for (let column = 0, at = 0; column<read.columns; column++) for (let level = 0; level<levels; level++, at += 3) {
    const x = read.xOf(column), height = heightOf(level), from = left.edge[level], to = right.edge[level];
    const way = clamp((x-from)/(to-from),0,1), middle = 4*way*(1-way), inwards = noseSide>0 ? way : 1-way;
    // The ball turns away towards both corners. The lashes shade its middle
    // from above and the lower lid from below. A trace of red lies towards
    // the nose. None of this reaches the white that shows.
    const shape = (1-lashShade*middle*(1-smooth(.02,lashReach,height)))*mix(1,.85,smooth(.88,1,height));
    const red = smooth(.45,.8,inwards)*(1-smooth(.92,1,inwards)), passage = smooth(0,1,way)**1.5;
    // The middle has the colour of both sides and is no brighter than the
    // brighter one.
    const [besideLeft,besideRight] = [left.clean,right.crest].map(list => brightness(c => list[3*level+c]));
    const top = Math.max(besideLeft,Math.min(besideRight,1.2*besideLeft))/Math.max(.01,besideLeft+besideRight);
    const pastLeft = smooth(from,from+near,x), atRight = smooth(to-near,to,x);
    for (const c of channels) {
      const k = 3*level+c, from = left.clean[k], to = right.clean[k], bend = 2*top*(from+right.crest[k])-(from+to)/2;
      const passed = join ? mix(mix(from,bend,way),mix(bend,to,way),way) : mix(from,to,passage)*(1+.05*middle);
      const tone = passed*shape*(1+redder[c]*red);
      tones[at+c] = mix(mix(left.painted[k],tone,pastLeft),right.painted[k],atRight);
    }
  }
  return {
    white(column, height, c) {
      const place = clamp(height*levels-.5,0,levels-1.001), level = Math.floor(place), at = 3*(column*levels+level)+c;
      return mix(tones[at],tones[at+3],place-level);
    },
    grain:grainOfWhite(read,left),
    depth:(x, height) => Math.min(x-atLevel(left.edge,height),atLevel(right.edge,height)-x),
  };
}

// New white needs the grain and the fine veins of the painted one, or it looks
// like a patch. They continue from the white on the left of the iris, folded
// back and forth over its width.
function grainOfWhite(read, { edge, clean }) {
  const level = Math.round(.65*levels), full = brightness(c => clean[3*level+c]), grain = read.grain(1.06*full);
  let width = 0;
  while (width<14 && brightness(c => read.value(edge[level]-width-1,read.atHeight(edge[level]-width-1,.65),c))>.72*full) width += .5;
  return (x, height) => {
    if (width<2) return 1;
    const start = atLevel(edge,height), folds = Math.max(0,x-start)/width, back = folds%2;
    const from = start-width*(back>1 ? 2-back : back), own = read.nearest(from,read.atHeight(from,height));
    return mix(1,clamp(grain[own],.965,1.035),smooth(.12,.25,height)*(1-smooth(.78,.88,height)));
  };
}

// The iris mirrors the lashes, so it is dark under the upper lid even where
// the white beside it is bright. Where the lid shades the white as well, that
// shade is enough. `open` is the light on the white below the shade.
const openHeight = .75;
function lightOnIris(white, open, height) {
  const mirrored = open*mix(.08,1,smooth(.1,.42,height));
  return Math.max(.05,softMin(white,mirrored,.25*Math.max(.01,open)));
}

const rings = 20, turns = 64, outerRing = .95;
const radiusOf = ring => outerRing*ring/(rings-1);

// One ring of the painted iris: the share of the light it gives back at every
// turn, and how far the painting can be trusted there. It shows the bare iris
// only below the reflections and above the lower lid.
function paintedRing(read, [centreX,centreY,radiusX,radiusY], white, radius) {
  return Array.from({ length:turns },(_,turn) => {
    const angle = 2*Math.PI*turn/turns, x = centreX+radiusX*radius*Math.cos(angle), y = centreY+radiusY*radius*Math.sin(angle);
    const column = read.columnAt(x), height = read.heightAt(column,y), whiteAt = level => brightness(c => white(column,level,c));
    const light = lightOnIris(whiteAt(height),whiteAt(openHeight),height);
    return { share:channels.map(c => read.value(x,y,c)/light), trust:smooth(.14,.3,radius*Math.sin(angle))*(1-smooth(.84,.93,height)) };
  });
}

// The same ring all the way round. The hidden part continues from the two ends
// of the visible one. Nothing if the painting shows no part of it.
function wholeRing(ring) {
  const seen = ring.filter(({ trust }) => trust>.5).map(({ share }) => share).sort((a,b) => brightness(c => a[c])-brightness(c => b[c]));
  if (!seen.length) return;
  const typical = seen[seen.length>>1], whole = new Float32Array(3*turns);
  for (let turn = 0; turn<turns; turn++) {
    const sum = [0,0,0];
    let weight = 0;
    for (let other = 0; other<turns; other++) {
      const { share, trust } = ring[other];
      if (!trust) continue;
      const apart = Math.min(Math.abs(other-turn),turns-Math.abs(other-turn)), pull = trust/(apart*apart+.6);
      weight += pull;
      for (const c of channels) sum[c] += pull*share[c];
    }
    // A speck of the white or of a lash must not run round the ring.
    for (const c of channels) whole[3*turn+c] = clamp(sum[c]/weight,.7*typical[c],1.35*typical[c]);
  }
  return whole;
}

// The whole iris as `iris(radius, turn, c)`, with a turn from 0 to 1, and how
// much `livelier` than the painting it is drawn at each radius. Very dark
// irises get a little more light, and every pupil stays clearly darker than
// its iris.
function wholeIris(read, rim, white) {
  const drawn = Array.from({ length:rings },(_,ring) => wholeRing(paintedRing(read,rim,white,radiusOf(ring))));
  // No ring shows in the very middle. It is as dark as the first that does.
  const first = drawn.find(ring => ring) ?? new Float32Array(3*turns), whole = drawn.map(ring => ring ?? first);
  function iris(radius, turn, c) {
    const place = clamp(radius/outerRing*(rings-1),0,rings-1.001), ring = Math.floor(place), inner = whole[ring], outer = whole[ring+1];
    const way = (turn-Math.floor(turn))*turns, a = Math.floor(way)%turns, b = (a+1)%turns, t = way-Math.floor(way);
    return mix(mix(inner[3*a+c],inner[3*b+c],t),mix(outer[3*a+c],outer[3*b+c],t),place-ring);
  }
  const between = (from, to) => Math.max(.001,average(whole.filter((_,ring) => radiusOf(ring)>=from && radiusOf(ring)<=to)
    .map(ring => average(Array.from({ length:turns },(_,turn) => brightness(c => ring[3*turn+c]))))));
  const bare = between(.45,.8), pupil = between(0,.25), lifted = Math.max(1,mix(bare,.36,.5)/bare), deepened = Math.min(1,.34*bare/pupil);
  return { iris, livelier:radius => mix(deepened,lifted,smooth(.2,.36,radius)) };
}

// How far the painted iris still shows below the measured edge of the lower
// lid. When the eye looks away, that dark sliver must not stay on the lid.
function overLowerLid(read, [centreX,,radiusX]) {
  const found = [];
  for (let part = -.8; part<.85; part += .08) {
    const x = centreX+part*radiusX, edge = read.atHeight(x,1), light = below => brightness(c => read.value(x,edge+below,c));
    const iris = average([-2.5,-2,-1.5].map(light)), skin = average([3,3.5,4].map(light));
    if (skin-iris<.07) continue;
    let below = 0;
    while (below<3 && light(below)<(iris+skin)/2) below += .25;
    found.push(below);
  }
  const typical = found.sort((a,b) => a-b)[Math.floor(.6*found.length)] ?? 0;
  return typical>.3 ? typical+.5 : 0;
}
// The sliver ends with the iris.
export const sliverEnds = [.7,1.5];

function lightLayer(read, { white, grain, depth }, overLid) {
  return read.layer((column, px) => {
    const x = read.xOf(column), low = read.lower[column], whiteAt = height => brightness(c => white(column,height,c));
    const sliver = overLid*(1-smooth(...sliverEnds,Math.abs(px))), skin = channels.map(c => read.value(x,low+sliver+.4,c));
    const open = whiteAt(openHeight);
    let brightest = 0;
    for (let height = .4; height<.9; height += .03) brightest = Math.max(brightest,brightness(c => read.value(x,read.atHeight(x,height),c)));
    return (at, y) => {
      const height = clamp(read.heightAt(column,y),0,1), inside = depth(x,height), shown = 1-smooth(-.3,.3,inside);
      const fine = shown<1 ? grain(x,height) : 1;
      // The glints on the white must not light up an iris that covers them.
      const onWhite = shown===1 ? Math.min(brightness(c => read.texel(at,c)),1.1*whiteAt(height)) : whiteAt(height);
      const onIris = lightOnIris(onWhite,shown===1 ? Math.min(brightest,1.1*open) : open,height);
      const onLid = smooth(0,4,inside)*smooth(-1.5,.3,y-low);
      return [...channels.map(c => mix(mix(white(column,height,c)*fine,read.texel(at,c),shown),skin[c],onLid)),onIris];
    };
  });
}

function ballLayer(read, { iris, livelier }) {
  return read.layer((column, px) => (at, y, py) => {
    const radius = Math.hypot(px,py), outside = smooth(...softRim,radius), turn = Math.atan2(py,px)/(2*Math.PI);
    const share = c => outside===1 ? 1 : mix(iris(radius,turn,c)*livelier(radius),1,outside);
    return [...channels.map(c => share(c)/ballRange),1];
  });
}

// What the painting shows beyond the light on the iris, up to its rim.
const lastGlint = 1.05;
function glassLayer(read, { iris }, light) {
  const nothing = [0,0,0,1];
  const glass = read.layer((column, px) => (at, y, py) => {
    const radius = Math.hypot(px,py), height = read.heightAt(column,y);
    if (radius>lastGlint || height<=0 || height>=1) return nothing;
    const outside = smooth(...softRim,radius), turn = Math.atan2(py,px)/(2*Math.PI);
    const excess = channels.map(c => Math.max(0,read.texel(at,c)
      -mix(iris(radius,turn,c),1,outside)*mix(light[at+3],light[at+c],outside)/255));
    // Below the reflections only specks of the white are left at the rim, and
    // what is brown right under the upper lid is skin between the lashes.
    const clear = smooth(.02,.08,brightness(c => excess[c]))*(1-smooth(.93,lastGlint,radius))
      *(1-smooth(.2,.4,py)*smooth(.75,.85,radius))*(1-smooth(.84,.92,height))
      *Math.max(smooth(.1,.24,height),smooth(.75,.95,excess[2]/Math.max(.001,excess[0])));
    return [...excess.map(value => value*clear),1];
  });
  brightenLamp(glass);
  return glass;
}

// The brightest reflection is almost white. The others stay as painted.
function brightenLamp(glass) {
  const light = at => brightness(c => glass[at+c])/255;
  let peak = .2;
  for (let at = 0; at<glass.length; at += 4) peak = Math.max(peak,light(at));
  const more = clamp(.88/peak,1,1.6)-1;
  for (let at = 0; at<glass.length; at += 4) {
    const gain = 1+more*smooth(.35,.9,light(at)/peak);
    for (const c of channels) glass[at+c] *= gain;
  }
}

// Takes one painted eye apart. `painting` holds RGBA `pixels` in `columns` and
// `rows` that cover `frame`. `lids` are the measured lids of both eyes, and
// `rim` is the painted rim of this iris: its centre and its two radii. `join`
// is where new white meets the painted white on its right, 0 for the crest. Returns
// the layers and `overLid`, how far the iris reaches over the lower lid.
export function takeApart(painting, lids, rim, join = 0) {
  const read = reader(painting,lids,rim), noseSide = lids[0].at(-1)[0]<rim[0] ? -1 : 1;
  const bare = plainWhite(read,rim,noseSide,join), whole = wholeIris(read,rim,bare.white), overLid = overLowerLid(read,rim);
  const light = lightLayer(read,bare,overLid);
  return { light, ball:ballLayer(read,whole), glass:glassLayer(read,whole,light), overLid };
}

// Reads both eyes of a person from the sheet of portraits. The layers of the
// first eye come before those of the second. `frames` holds the origin and the
// inverse size of what the layers of each eye cover. It stops between the eyes,
// because each takes as long as two pictures of a film.
export function *eyeTexture(gl, sheet, { eyes,paintedRims,whiteJoins,column }, compact) {
  const columns = compact ? 128 : 256, rows = columns/2, scale = (sheet.naturalHeight ?? sheet.height)/724;
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext('2d',{ willReadFrequently:true });
  ctx.imageSmoothingQuality = 'high';
  const texture = gl.createTexture(), target = gl.TEXTURE_2D_ARRAY, frames = eyes.map(eyeFrame);
  gl.bindTexture(target,texture);
  gl.texStorage3D(target,Math.log2(rows),gl.RGBA8,columns,rows,2*eyeLayers.length);
  const overLid = [];
  for (const [eye,frame] of frames.entries()) {
    if (eye) yield;
    gl.bindTexture(target,texture);
    ctx.drawImage(sheet,(724*column+frame.x)*scale,frame.y*scale,frame.width*scale,frame.height*scale,0,0,columns,rows);
    const { data:pixels } = ctx.getImageData(0,0,columns,rows);
    const parts = takeApart({ pixels,columns,rows,frame },eyes,paintedRims[eye],whiteJoins[eye]);
    eyeLayers.forEach((name,layer) => {
      gl.texSubImage3D(target,0,0,0,eyeLayers.length*eye+layer,columns,rows,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(parts[name].buffer));
    });
    overLid.push(parts.overLid);
  }
  gl.generateMipmap(target);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindTexture(target,null);
  return { texture, overLid, frames:Float32Array.from(frames.flatMap(({ x,y,width,height }) => [x,y,1/width,1/height])) };
}

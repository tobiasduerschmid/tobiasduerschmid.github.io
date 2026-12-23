import { eyes, heightAt } from './young-sophia-eyes.mjs';

// The open eyes of young Sophia as two layers: the skin that covers them in a
// blink, and in front of it what the painter saw there, eyeball, lash line and
// lashes. One over the other gives the painting again, pixel by pixel. So an
// open eye is the painted one, and a lid that comes down finds the skin already
// lying there, in the light of its place.
//
// The painting never shows that skin. Around each eye it is known, and from
// there its colours close in on the gap like a soap film.
//   area     the tile, as x, y, width and height in the painting
//   outline  the gap, down to the edge of the lower lid. It takes in the glow
//            that the lash line casts on the skin, and all lashes that stand
//            close together
//   strokes  single lashes further out
//   strands  hair that hangs in front of the lid. It goes on over the film
//   hair     border of the hair, as [y, x]: no skin takes its colour from it
//   between  left of this x, light skin shows between the lashes
//   tones    [x, red, green, blue] of the lid where it meets the lower lid
//   sinks    [x, y]: so far below the edge of the lower lid the painting begins
//   cornea   what the eyeball pushes against the lid: x, y, radius
//   round    how strongly the light shows the ball under the lid
//   grain    where the borrowed grain begins, see below
const covers = [{
  area:[796,198,92,92],
  outline:[[875.5,266],[876,259],[874.6,250],[871,241],[866.4,233.6],[860.4,227],[853,223],[845,219.6],
    [836,216.6],[827,215.6],[819,222],[812,231],[807,243],[803,255],[800,266],[797,277],[798,284],[804,284.6],
    [809,281],[813.4,275],[817.4,269.6],[822,267],[838,267],[852,267],[865,268],[871,269]],
  strokes:[],
  strands:[],
  hair:[[214,823],[223,819.6],[231,815.6],[239,812.2],[248,809.6],[257,807.2],[266,805.2],[276,802.4],[290,796]],
  between:843,
  tones:[[816,164,172,202],[822,150,152,180],[832,130,120,140],[844,115,98,109],
    [858,106,88,94],[873,106,90,93]],
  sinks:[[816,30],[819,0],[861,0],[870,3]],
  cornea:[841,252,15],
  round:1.1,
  grain:[800,224],
},{
  area:[940,200,132,96],
  outline:[[955.6,274],[955.8,267],[958.6,257.4],[963.6,248.4],[969.6,241.4],[976.6,236],[983,231.6],[990,228.4],
    [1000,227],[1010,228],[1020,232.4],[1029,238.4],[1038,246],[1046,254],[1052,262.4],[1056,271],[1057.6,279],
    [1056,286],[1050,288],[1042,285],[1034,282],[1018,280],[1001.7,278],[985,277],[970,277],[960,277]],
  strokes:[[[993.6,241],[993.2,234],[993.4,227.6]],[[997.3,241],[997.3,234],[998,227.8]],
    [[1005,241],[1007.6,236],[1012,230]],[[1020.6,246.6],[1023.4,241.5],[1028.4,235.6]],
    [[1026.4,251],[1029.6,243],[1032.8,234.6]]],
  strands:[[[975.5,229],[976.5,231],[977.7,233],[979.5,235],[981.6,237],[983.2,239],[985.6,242]],
    [[979.9,229],[980.6,231],[981.6,233],[983.1,235],[984.5,237],[986.4,240]]],
  tones:[[959,108,93,103],[975,112,93,102],[992,111,89,95],[1010,106,83,85],[1028,97,74,70],[1051,86,62,53]],
  sinks:[[960,3],[968,0]],
  cornea:[990,260,17],
  round:1.7,
  grain:[955,238],
}];
// A piece of her cheek without a freckle lends its grain: x, y, width, height.
// Around her eyes the skin has a little more of it.
const cheek = [942,306,86,48], strength = 1.3;

const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const bell = x => Math.exp(-x*x);

// Every pixel asks for these distances, so they work on flat lists of numbers
// and leave nothing for the garbage collector.
function distanceTo(line, x, y) {
  let nearest = Infinity;
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i-2], ay = line[i-1], dx = line[i]-ax, dy = line[i+1]-ay;
    const t = clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)), u = x-ax-t*dx, v = y-ay-t*dy;
    nearest = Math.min(nearest,u*u+v*v);
  }
  return Math.sqrt(nearest);
}
// How far a point lies inside a closed line, negative outside.
function depthIn(line, x, y) {
  let inside = false;
  for (let i = 2; i < line.length; i += 2) {
    const ay = line[i-1], by = line[i+1];
    if (ay > y !== by > y && x < line[i-2]+(line[i]-line[i-2])*(y-ay)/(by-ay)) inside = !inside;
  }
  return inside ? distanceTo(line,x,y) : -distanceTo(line,x,y);
}
const flat = line => Float64Array.from(line.flat());

// The pixels of a tile. `keep` says how much of each stays as painted. The
// film has to meet the colour `known` as far as `trust` says. -1 marks hair.
const brim = 3.5;       // width of the passage between painting and film
const hairBorder = 2.4; // width of the passage between skin and hair
function cut({ data,width:stride }, [left,top], cover, { fold,lower }) {
  const { area:[x0,y0,width,height],outline,strokes,strands,hair,between,tones,sinks } = cover, count = width*height;
  const painted = new Float32Array(3*count), luma = new Float32Array(count);
  const keep = new Float32Array(count).fill(1), trust = keep.slice(), hairy = new Float32Array(count);
  const shade = new Float32Array(count);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const p = 4*((y0+y-top)*stride+x0+x-left);
    for (let k = 0; k < 3; k++) painted[3*i+k] = data[p+k];
    luma[i] = .3*data[p]+.59*data[p+1]+.11*data[p+2];
  }
  // Bare skin between two lashes is as bright as the brightest skin nearby.
  const bare = (x,y) => {
    let brightest = 0;
    for (let v = Math.max(0,y-4); v <= Math.min(height-1,y+4); v++)
      for (let u = Math.max(0,x-4); u <= Math.min(width-1,x+4); u++) brightest = Math.max(brightest,luma[v*width+u]);
    return smooth(.8,.96,luma[y*width+x]/brightest);
  };
  const gap = flat([...outline,outline[0]]), lashes = strokes.map(flat), hairs = strands.map(flat);
  const known = painted.slice(), start = tones[0][0], end = tones.at(-1)[0];
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const px = x0+x+.5, py = y0+y+.5, across = hair && py > hair[0][0] ? px-heightAt(hair,py) : Infinity;
    hairy[i] = 1-smooth(0,hairBorder,across);
    if (across < 0) { trust[i] = -1; continue; }
    keep[i] = 1-smooth(0,brim,depthIn(gap,px,py));
    for (const line of lashes) keep[i] = Math.min(keep[i],smooth(1.1,2.6,distanceTo(line,px,py)));
    trust[i] = keep[i];
    for (const line of hairs) shade[i] = Math.max(shade[i],smooth(line.at(-1),line.at(-1)-5,py)*(1-smooth(.3,1.6,distanceTo(line,px,py))));
    if (px < between && keep[i] < 1 && py < heightAt(fold,px)) trust[i] = Math.max(trust[i],.2*bare(x,y));
    const below = py-heightAt(lower,px);
    keep[i] = Math.max(keep[i],smooth(-2,0,below-heightAt(sinks,px)));
    if (below > -2 && px > start && px < end) {
      // Where the lids meet, the film has the tones of the edge of the lid.
      const n = tones.findIndex(([at]) => at >= px), t = (px-tones[n-1][0])/(tones[n][0]-tones[n-1][0]);
      for (let k = 0; k < 3; k++) known[3*i+k] = tones[n-1][k+1]*(1-t)+tones[n][k+1]*t;
      trust[i] = 1;
    }
  }
  return { painted,keep,hairy,shade,known,trust,width,height };
}

// Relaxes the unknown pixels until each is the mean of its neighbours. The
// same film on a grid half as fine is a good place to start from.
const rounds = 14, eagerness = 1.6;
function film({ known,trust,width,height }) {
  const colour = known.slice();
  if (Math.min(width,height) > 6) {
    const w = Math.ceil(width/2), h = Math.ceil(height/2);
    const half = { known:new Float32Array(3*w*h), trust:new Float32Array(w*h), width:w, height:h };
    const skin = new Uint8Array(w*h);
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (trust[i] >= 0) {
      const c = (y>>1)*w+(x>>1);
      skin[c]++;
      half.trust[c] += trust[i];
      for (let k = 0; k < 3; k++) half.known[3*c+k] += trust[i]*known[3*i+k];
    }
    for (let c = 0; c < w*h; c++) {
      for (let k = 0; k < 3; k++) half.known[3*c+k] /= half.trust[c] || 1;
      half.trust[c] = skin[c] ? half.trust[c]/skin[c] : -1;
    }
    const start = film(half);
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (trust[i] >= 0 && trust[i] < 1)
      for (let k = 0; k < 3; k++) colour[3*i+k] = start[3*((y>>1)*w+(x>>1))+k];
  }
  // Hair and the edge of the tile give no colour. The pixel stands in for them.
  const open = [], around = [];
  const next = (inside,i,n) => 3*(inside && trust[n] >= 0 ? n : i);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (trust[i] >= 0 && trust[i] < 1) {
    open.push(i);
    around.push(next(x > 0,i,i-1),next(x < width-1,i,i+1),next(y > 0,i,i-width),next(y < height-1,i,i+width));
  }
  for (let round = 0; round < rounds; round++) for (let j = 0; j < open.length; j++) {
    const i = open[j], hold = trust[i];
    for (let k = 0; k < 3; k++) {
      const mean = .25*(colour[around[4*j]+k]+colour[around[4*j+1]+k]+colour[around[4*j+2]+k]+colour[around[4*j+3]+k]);
      colour[3*i+k] += eagerness*(hold*known[3*i+k]+(1-hold)*mean-colour[3*i+k]);
    }
  }
  return colour;
}

// How much lighter the closed lid is than a flat film. It is round and the sky
// stands above it, so light lies on its crest and falls off to the corners and
// the lash line. The cornea pushes from behind. Where the lid folds when the eye
// is open, a shallow trace stays, uneven like all skin. All of it fades out
// before the border of the lid, so that no edge appears there.
const skylight = [.8,1,1.35];
function relief({ cornea:[cx,cy,radius],round }, { fold,lower }, x, y) {
  const low = heightAt(lower,x)-1.5, v = (low-y)/Math.max(1,low-heightAt(fold,x));
  const along = (x-fold[0][0])/(fold.at(-1)[0]-fold[0][0]);
  if (v <= 0 || v >= 1 || along <= 0 || along >= 1) return 0;
  const middle = Math.sin(Math.PI*along)**2, inside = 16*v*v*(1-v)*(1-v);
  const slope = (-.45*(x-cx)-.75*(y-cy))/radius;
  const crest = .12*bell((v-.62)/.26)-.075*bell((v-.2)/.2);
  const wander = Math.sin(7.1*along+cx)+.6*Math.sin(17.3*along+2.1*cx), depth = .6+.4*Math.sin(11.7*along+.7*cx);
  const off = (v-.6-.035*wander)/.075, trace = .022*bell(off-1.3)-.04*bell(off);
  return round*middle*inside*(crest+.1*slope*bell((Math.hypot(x-cx,y-cy)/radius)**2)+depth*trace);
}

// Pores and blotches: what the skin of the cheek differs from its own mean
// over some pixels. The piece is a little too small, so it goes on mirrored.
const evenedOver = 5;
function grainOf({ data,width:stride }, [left,top]) {
  const [x0,y0,width,height] = cheek, side = 2*evenedOver+1, grain = new Float32Array(3*width*height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) for (let k = 0; k < 3; k++) {
    const at = 4*((y0+y-top)*stride+x0+x-left)+k;
    let sum = 0;
    for (let v = -evenedOver; v <= evenedOver; v++) for (let u = -evenedOver; u <= evenedOver; u++) sum += data[at+4*(v*stride+u)];
    grain[3*i+k] = strength*(data[at]-sum/(side*side));
  }
  const mirrored = (v,size) => { const w = Math.abs(v)%(2*size); return w < size ? w : 2*size-1-w; };
  return (x,y,k) => grain[3*(mirrored(y,height)*width+mirrored(x,width))+k];
}

// How much of a pixel lies in front of the skin, and in which colour. The
// layer is as thin as its colours allow, so it also fits on skin next to it.
const darkest = [30,18,15];
function inFront(painted, skin) {
  let veil = 0;
  for (let k = 0; k < 3; k++) {
    const change = painted[k]-skin[k];
    const purest = change > 0 ? 255 : skin[k] > darkest[k] ? darkest[k] : 0;
    if (change) veil = Math.max(veil,change/(purest-skin[k]));
  }
  return clamp(veil);
}

// Splits both eyes of the painting. `portrait` is a piece of it that begins at
// `origin` and holds the eyes and the cheek below. Gives for each eye
//   skin    the painting with that eye covered
//   front   what the open eye shows in front of that skin
//   grain   of the lid, eight times as strong, around a mean of 128
export const grainScale = 8;
export function splitEyes(portrait, origin) {
  const grainAt = grainOf(portrait,origin);
  return covers.map((cover,index) => {
    const eye = eyes[index], [x0,y0] = cover.area, tile = cut(portrait,origin,cover,eye);
    const { painted,keep,hairy,shade,trust,width,height } = tile, colour = film(tile);
    const [skin,front,grain] = Array.from({ length:3 },() => new Uint8ClampedArray(4*width*height));
    const [from,to] = [eye.roots[0][0],eye.roots.at(-1)[0]].sort((a,b) => a-b), edge = cover.tones[0][0];
    const seen = [0,0,0], covered = [0,0,0];
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
      const px = x0+x+.5, py = y0+y+.5, stays = trust[i] < 0 ? 1 : Math.max(keep[i],hairy[i]);
      const light = stays < 1 ? relief(cover,eye,px,py) : 0;
      for (let k = 0; k < 3; k++) {
        const pore = grainAt(x0+x-cover.grain[0],y0+y-cover.grain[1],k);
        const film = colour[3*i+k]*(1+light*skylight[k])*(1-.22*shade[i])+pore;
        seen[k] = painted[3*i+k];
        covered[k] = Math.max(0,Math.min(255,Math.round(film+stays*(seen[k]-film))));
        skin[4*i+k] = covered[k];
        grain[4*i+k] = 128+grainScale*pore;
      }
      // From the lash line down to the lower lid the eye itself is in front, and
      // a little way on under the soft edge of that lid. In the outer corner of
      // the far eye only its dark is, or the lid would take light skin along.
      const above = heightAt(eye.roots,px)-py, below = py-heightAt(eye.lower,px);
      const dark = 1-smooth(.5,.75,(seen[0]+seen[1]+seen[2])/(covered[0]+covered[1]+covered[2]));
      const whole = Math.max(.25,dark,smooth(edge+3,edge+9,px));
      const opening = px > from && px < to ? whole*(1-smooth(0,1.2,above))*(1-smooth(2,3,below)) : 0;
      const veil = Math.max(inFront(seen,covered),opening);
      for (let k = 0; k < 3; k++) front[4*i+k] = veil && (seen[k]-(1-veil)*covered[k])/veil;
      front[4*i+3] = 255*veil;
      skin[4*i+3] = portrait.data[4*((y0+y-origin[1])*portrait.width+x0+x-origin[0])+3];
      grain[4*i+3] = 255;
    }
    return { x:x0, y:y0, width, height, skin, front, grain };
  });
}

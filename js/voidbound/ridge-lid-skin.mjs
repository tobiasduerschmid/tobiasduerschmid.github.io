import { eyes, heightAt } from './young-sophia-eyes.mjs';

// The skin that covers young Sophia's eyes in a blink. The painting never
// shows it. It grows out of what the painting does show: the skin above the
// fold and the tones of the lower lid close in on the gap like a soap film.
// The painted lashes go as well, because hers turn with the lid.
//   area     the tile, as x, y, width and height in the painting
//   lashes   strokes that the painter laid over bare skin
//   hair     border of the hair, as [y, x]: no skin takes its colour from it
//   fringe   lashes that stand too close for single strokes, left of `from`
//   tones    [x, red, green, blue] of the lid where it meets the lower lid
//   cornea   what the eyeball pushes against the lid: x, y, radius
const covers = [{
  area:[796,198,92,92],
  hair:[[214,823],[223,819.6],[231,815.6],[239,812.2],[248,809.6],[257,807.2],[266,805.2],[276,802.4]],
  fringe:{ from:843, reach:15 },
  lashes:[],
  tones:[[806,176,190,220],[814,166,176,206],[822,150,152,180],[832,130,120,140],[844,115,98,109],
    [858,106,88,94],[873,106,90,93]],
  cornea:[841,252,15],
},{
  area:[940,200,132,96],
  lashes:[[[993.6,241],[993.2,234],[993.4,228.2]],[[997.3,241],[997.3,234],[998,228.4]],
    [[1005,241],[1007.6,236],[1012,230.6]],[[1020.6,246.6],[1023.4,241.5],[1028.4,235.6]],
    [[1026.4,251],[1029.6,243],[1032.8,234.6]]],
  tones:[[959,108,93,103],[975,112,93,102],[992,111,89,95],[1010,106,83,85],[1028,97,74,70],[1051,86,62,53]],
  cornea:[990,260,17],
}];
export const coveredAreas = covers.map(({ area }) => area);
// A piece of her cheek without a freckle lends its pores: x, y, width, height.
const pores = [962,298,74,52];
// The lid rounds towards the night sky, so its light is bluer than its shade.
const skylight = [.8,1,1.35];

const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const bell = x => Math.exp(-x*x);

function distanceTo(line, x, y) {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax,ay] = line[i-1], dx = line[i][0]-ax, dy = line[i][1]-ay;
    const t = clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy));
    nearest = Math.min(nearest,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return nearest;
}

// A tile of the painting: its colours, and how much of each pixel stays as
// painted. -1 marks hair. Next to it skin and hair mix over a few pixels.
const hairBorder = 2.4;
function cut({ data,width:stride }, [left,top], { area:[x0,y0,width,height],hair,fringe,lashes,tones }, { fold,lower }) {
  const colour = new Float32Array(width*height*3), keep = new Float32Array(width*height);
  const luma = new Float32Array(width*height), hairy = new Float32Array(width*height);
  const start = tones[0][0], end = tones.at(-1)[0];
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const p = 4*((y0+y-top)*stride+x0+x-left);
    for (let k = 0; k < 3; k++) colour[3*i+k] = data[p+k];
    luma[i] = .3*data[p]+.59*data[p+1]+.11*data[p+2];
  }
  // Bare skin between two lashes is as bright as the brightest skin nearby.
  const bare = (x,y) => {
    let brightest = 0;
    for (let v = Math.max(0,y-4); v <= Math.min(height-1,y+4); v++)
      for (let u = Math.max(0,x-4); u <= Math.min(width-1,x+4); u++) brightest = Math.max(brightest,luma[v*width+u]);
    return smooth(.84,.96,luma[y*width+x]/brightest);
  };
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const px = x0+x+.5, py = y0+y+.5, within = px > start && px < end;
    if (within && py > heightAt(lower,px)-1.5) {
      // Below the line on which the lids meet lie the tones of the lower lid.
      const n = tones.findIndex(([at]) => at >= px), t = (px-tones[n-1][0])/(tones[n][0]-tones[n-1][0]);
      for (let k = 0; k < 3; k++) colour[3*i+k] = tones[n-1][k+1]*(1-t)+tones[n][k+1]*t;
      keep[i] = 1;
    } else if (hair && py > hair[0][0] && px < heightAt(hair,py)) keep[i] = -1;
    else if (within && py > heightAt(fold,px)) keep[i] = 0;
    else {
      const rim = distanceTo(fold,px,py);
      keep[i] = lashes.reduce((least,line) => Math.min(least,smooth(1.1,2.4,distanceTo(line,px,py))),smooth(1.5,3.8,rim));
      if (fringe && rim < fringe.reach && px < fringe.from) keep[i] *= bare(x,y);
      if (hair && py > hair[0][0]) hairy[i] = 1-smooth(0,hairBorder,px-heightAt(hair,py));
    }
  }
  return { colour,painted:colour.slice(),keep,hairy,width,height };
}

// Relax the unknown pixels until each is the mean of its neighbours.
const rounds = 140, eagerness = 1.88;
function closeIn({ colour,painted,keep,width,height }) {
  const open = [], around = [];
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    if (keep[i] < 0 || keep[i] === 1) continue;
    open.push(i);
    const next = (inside,n) => inside && keep[n] >= 0 ? n : i;
    around.push(next(x > 0,i-1),next(x < width-1,i+1),next(y > 0,i-width),next(y < height-1,i+width));
  }
  for (let round = 0; round < rounds; round++) for (let j = 0; j < open.length; j++) {
    const i = open[j], stay = keep[i];
    for (let k = 0; k < 3; k++) {
      const mean = .25*(colour[3*around[4*j]+k]+colour[3*around[4*j+1]+k]+colour[3*around[4*j+2]+k]+colour[3*around[4*j+3]+k]);
      colour[3*i+k] += eagerness*(stay*painted[3*i+k]+(1-stay)*mean-colour[3*i+k]);
    }
  }
}

// How much lighter the lid is than a flat film. It is round and the sky
// stands above it, the cornea pushes from behind, and a faint crease runs
// along the upper edge of its stiff plate.
function relief([cx,cy,radius], { fold,lower }, x, y) {
  const top = heightAt(fold,x), low = heightAt(lower,x)-1.5;
  const [left,right] = [fold[0][0],fold.at(-1)[0]].sort((a,b) => a-b);
  const dome = Math.sin(Math.PI*clamp((x-left)/(right-left)))**.7;
  const v = (low-y)/Math.max(1,low-top);
  const crease = low-(low-top)*(.47+.05*dome)-y;
  const slope = (-.45*(x-cx)-.75*(y-cy))/radius;
  return dome*(.085*bell((v-.62)/.3)-.06*bell((v-.02)/.13))
    +.06*slope*bell((Math.hypot(x-cx,y-cy)/radius)**2)
    +clamp(dome-.15)*(.03*bell((crease+2.6)/1.6)-.055*bell(crease/1.3));
}

// What one pixel of the donor differs from its surroundings.
function poreAt({ data,width }, [left,top], x, y, k) {
  const fold = (v,size) => { const w = v%(2*size); return w < size ? w : 2*size-1-w; };
  const u = pores[0]-left+fold(x,pores[2]), v = pores[1]-top+fold(y,pores[3]);
  const at = (a,b) => data[4*(b*width+a)+k], reach = 3;
  return .8*(at(u,v)-.25*(at(u-reach,v)+at(u+reach,v)+at(u,v-reach)+at(u,v+reach)));
}

// `portrait` is a piece of the painting that begins at `origin` and holds
// both eyes and the cheek below. Gives one opaque tile per eye.
export function coveredEyes(portrait, origin) {
  return covers.map((cover,index) => {
    const tile = cut(portrait,origin,cover,eyes[index]);
    closeIn(tile);
    const { colour,painted,keep,hairy,width,height } = tile, [x0,y0] = cover.area;
    const pixels = new Uint8ClampedArray(width*height*4);
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
      const fresh = keep[i] < 0 ? 0 : 1-keep[i];
      const light = fresh && relief(cover.cornea,eyes[index],x0+x+.5,y0+y+.5);
      for (let k = 0; k < 3; k++) {
        const skin = colour[3*i+k]*(1+fresh*light*skylight[k])+(fresh && fresh*poreAt(portrait,origin,x,y,k));
        pixels[4*i+k] = skin+hairy[i]*(painted[3*i+k]-skin);
      }
      pixels[4*i+3] = 255;
    }
    return { x:x0, y:y0, width, height, pixels };
  });
}

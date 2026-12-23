import { mouth } from './young-sophia.mjs';

// The upper teeth of young Sophia without the shadow that her lip throws on
// them. Where the painting shows a tooth in full light, this is the painting.
// In the shadow of the lip and behind it each tooth goes on in the colour that
// it has further down. The lines between the teeth grow pale towards the gum,
// and in the corners the row sinks softly into the dark of the cheek.
//   depth   how far below the lip a tooth lies in full light, as [x, pixels].
//           Between two teeth it is where they still touch
const depth = [[817,.4],[827,.6],[832,2],[836,5],[839,7.5],[844,8.5],[849,7],[858,7.5],[866,9],[872,8],[884,8.5],[890,6.5],
  [894,6],[901,6],[907,3.4],[911,5.2],[916,3.6],[921,1.4],[926,.6],[937,.3]];
const area = [800,390,156,60];
// Her head leans, and so do the crowns: pixels to the right for one up.
const lean = .16;
const gum = [.05,.12,.17];   // light that a crown loses ten pixels further up
const highest = 20;          // pixels: the lip never uncovers more
// Where the row starts to sink into the cheeks, and where nothing is left.
const cheeks = [[838,824],[924,944]];
// The corner of her mouth also shades the two teeth beside it. A smile pulls it
// away, so their crowns get that light back, as [x, factor].
const freed = [[912,1],[916,1.2],[920,1.45],[922.5,1],[926,1.35],[930,1.3],[937,1]];

const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
function between(table, x) {
  let i = 1;
  while (i < table.length-1 && table[i][0] < x) i++;
  const [a,b] = [table[i-1],table[i]], t = clamp((x-a[0])/(b[0]-a[0]));
  return a.slice(1).map((v,k) => v+(b[k+1]-v)*t);
}

export function bareTeeth({ data,width:stride }, [left,top]) {
  const [x0,y0,width,height] = area, pixels = new Uint8ClampedArray(width*height*4);
  const painted = (x,y,k) => {
    const u = x-.5-left, v = y-.5-top, i = Math.floor(u), j = Math.floor(v), s = u-i, t = v-j;
    const at = (a,b) => data[4*(b*stride+a)+k];
    return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;
  };
  // One row across all teeth in full light. The corners end it on both sides.
  const [from,to] = [mouth[0][0],mouth.at(-1)[0]], [first,last] = [from+3,to-3];
  const row = Array.from({ length:width },(_,i) => {
    const x = Math.max(first,Math.min(last,x0+i+.5)), y = between(mouth,x)[0]+between(depth,x)[0];
    return [0,1,2].map(k => (painted(x,y,k)+painted(x,y+.7,k)+painted(x,y+1.4,k))/3);
  });
  const back = Array.from({ length:width },(_,i) => between(freed,x0+i+.5)[0]-1);
  const sunk = cheeks.map(([from,to]) => Array.from({ length:width },(_,i) => smooth(from,to,x0+i+.5)))
    .reduce((a,b) => a.map((v,i) => Math.max(v,b[i])));
  // Around a place on that row, the wider the further up. Enamel counts for
  // more than the dark between two teeth, so the lines get thin and pale.
  const crown = [0,0,0];
  function growCrown(i, rise) {
    const wide = .35+.2*rise+3*sunk[i], reach = Math.ceil(2.5*wide), at = i-lean*rise, bright = 1+.12*rise;
    const free = smooth(0,5,rise);
    let weight = 0;
    crown.fill(0);
    for (let n = Math.floor(at)-reach; n <= Math.floor(at)+1+reach; n++) {
      const from = Math.max(0,Math.min(width-1,n)), colour = row[from], away = (n-at)/wide;
      const share = Math.exp(-away*away/2)*(20+colour[0]+colour[1]+colour[2])**bright;
      for (let k = 0; k < 3; k++) crown[k] += share*(1+free*back[from])*colour[k];
      weight += share;
    }
    const light = (1-.4*sunk[i]*smooth(0,9,rise))/weight;
    for (let k = 0; k < 3; k++) crown[k] *= (1-gum[k]*rise/10)*light;
  }
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const px = x0+x+.5, py = y0+y+.5, inside = Math.max(from,Math.min(to,px));
    const below = py-between(mouth,inside)[0], rise = Math.max(0,Math.min(highest,between(depth,inside)[0]-below));
    const within = smooth(0,7,Math.min(px-from,to-px)), stays = within*smooth(1.2,0,rise);
    if (stays < 1) growCrown(x,rise);
    for (let k = 0; k < 3; k++) {
      const seen = painted(px,py,k);
      // A shadow only takes light away. So the tooth in it is never darker.
      const bare = below > -2 ? Math.max(crown[k],within*seen*smooth(-2,-1,below)) : crown[k];
      pixels[4*i+k] = bare+stays*(seen-bare);
    }
    pixels[4*i+3] = 255;
  }
  return { x:x0, y:y0, width, height, pixels };
}

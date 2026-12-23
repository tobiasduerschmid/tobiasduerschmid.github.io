import { mouth } from './young-sophia.mjs';

// The upper teeth of young Sophia, as far as her lips can bare them. The
// painting shows their lower halves. Each crown goes on from there in its own
// colour under the painted lip. The shadow of that lip is left out, because
// the lip moves and takes its shadow along.
//   from, to   sides of the crown along the painted edge of the lip
//   tone       a clean spot of its enamel, as [x, y], or how bright a tooth
//              is that hides in the corner, against the one before it
const crowns = [
  { from:833.6,to:838.7,tone:[836.6,421.5] },{ from:838.7,to:846.4,tone:[842.4,416.5] },
  { from:846.6,to:865.4,tone:[857.5,416.4] },{ from:865.6,to:889.8,tone:[879,416.8] },
  { from:890,to:907.8,tone:[898.6,420.6] },{ from:908,to:922.4,tone:[914.6,428] },
  { from:922.6,to:932.4,tone:.66 },{ from:932.6,to:941,tone:.6 },
];
const area = [800,390,156,60];
const gum = [.94,.82,.74];   // the red that shines through near the root
const dark = [26,13,15];

const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const lipsAt = x => {
  let i = 1;
  while (i < mouth.length-1 && mouth[i][0] < x) i++;
  const [a,b] = [mouth[i-1],mouth[i]], t = clamp((x-a[0])/(b[0]-a[0]));
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
};

export function bareTeeth({ data,width:stride }, [left,top]) {
  const [x0,y0,width,height] = area, pixels = new Uint8ClampedArray(width*height*4);
  const painted = (x,y,k) => data[4*((Math.floor(y)-top)*stride+Math.floor(x)-left)+k];
  const mean = ([x,y],k) => [-1,0,1].flatMap(v => [-1,0,1].map(u => painted(x+u,y+v,k))).reduce((a,b) => a+b)/9;
  const tones = [];
  for (const { tone } of crowns) tones.push([0,1,2].map(k => typeof tone === 'number' ? tones.at(-1)[k]*tone : mean(tone,k)));
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const px = x0+x+.5, py = y0+y+.5, [lip,sill] = lipsAt(px), above = lip-py;
    // The roots stand closer together than the edges.
    const at = px+.1*(px-877)*clamp(above/16);
    const n = crowns.findIndex(({ to }) => at <= to), crown = crowns[n];
    let fresh = dark;
    if (crown && at >= crowns[0].from) {
      // Neighbours touch. A crown only rounds off towards them.
      const side = Math.min(1,Math.abs(2*(at-crown.from)/(crown.to-crown.from)-1));
      const round = 1-.4*smooth(.74,1.02,side), rise = clamp((above+4)/16);
      fresh = tones[n].map((v,k) => v*round*(1-.16*rise)*(1+(gum[k]-1)*Math.max(rise,.8*smooth(.8,1,side))));
    }
    const keep = smooth(3.4,7.6,-above)*(1-smooth(sill-lip-3.4,sill-lip-1.6,-above));
    for (let k = 0; k < 3; k++) {
      const below = -above > (sill-lip)*.6 ? dark[k] : fresh[k];
      pixels[4*i+k] = below+keep*(painted(px,py,k)-below);
    }
    pixels[4*i+3] = 255;
  }
  return { x:x0, y:y0, width, height, pixels };
}

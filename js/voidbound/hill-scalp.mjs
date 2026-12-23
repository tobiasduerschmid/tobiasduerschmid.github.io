import { chance } from './hill-wind.mjs';
import { joints } from './hill-ponytail.mjs';
import { placed } from './hill-stance.mjs';

// The hair on her head, combed back into the tie. All places are pixels of
// the painting, from which the lines were traced.

const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (from,to,x) => { const u = clamp((x-from)/(to-from)); return u*u*(3-2*u); };

// How far the hair reaches from the middle of the head, all around it.
export const headMiddle = [1021,271];
const headDepth = 43;
const rim = [
  [1060.6,271],[1058.8,280],[1054.6,289.5],[1048,300],[1039,311],[1024,315],[1006,311],[996,298],[990,282],
  [986.5,270],[988.5,258],[991,252],[996,246],[1002,239.7],[1010,234.4],[1021,231.8],[1031,232.8],[1039.4,237.4],[1048.4,245.4],[1055,254.2],[1059.4,263],
].map(([x,y]) => [Math.atan2(y-headMiddle[1],x-headMiddle[0]),Math.hypot(x-headMiddle[0],y-headMiddle[1])]).sort((a,b) => a[0]-b[0]);

export function rimAt(angle) {
  const turn = 2*Math.PI, n = rim.length;
  let i = rim.findIndex(([a]) => a > angle);
  if (i < 0) i = n;
  const at = k => { const [a,r] = rim[(k%n+n)%n]; return [a+turn*Math.floor(k/n),r]; };
  const [a0] = at(i-1), [a1] = at(i), t = (angle-a0)/(a1-a0);
  const [r0,r1,r2,r3] = [i-2,i-1,i,i+1].map(k => at(k)[1]);
  return r1+.5*t*(r2-r0+t*(2*r0-5*r1+4*r2-r3+t*(3*(r1-r2)+r3-r0)));
}

// Her head bulges towards the viewer. OUT lifts hair off the skull.
export function onSkull([x,y], out) {
  const [u,v] = [x-headMiddle[0],y-headMiddle[1]], far = Math.hypot(u,v);
  const share = Math.min(1,far/rimAt(Math.atan2(v,u)));
  return placed([x+out*u/Math.max(1,far)*share,y+out*v/Math.max(1,far)*share],(headDepth+out)*Math.sqrt(1-share*share));
}

// The way of the hair to the tie: over the top of her head, one line beside
// the other from the right outline to the temple, and up from the nape.
const overTop = [
  [[1046,243.4],[1053,252],[1057.4,263],[1057.2,276],[1054.8,284.6],[1051.4,289.2]],
  [[1039,238.6],[1047,249],[1052.4,261],[1053.8,273],[1052.6,282.6],[1050.4,289.4]],
  [[1032,235.4],[1040.4,247],[1047,260],[1050.4,272.4],[1050.6,282.6],[1049.4,289.8]],
  [[1025.5,233.8],[1032,248],[1039.4,262],[1045,274],[1047.8,283.4],[1048.4,290.4]],
  [[1019,233.6],[1022.4,249],[1029.6,264.4],[1038,277],[1044,285.6],[1047.4,291]],
  [[1012.6,235.2],[1011.4,250],[1017.6,266],[1029,279],[1039.6,287.2],[1046.6,291.8]],
  [[1006,238.2],[1002.4,251],[1006.6,266.4],[1019,280.4],[1033.6,288.8],[1045.8,292.6]],
  [[1000,242.8],[997,254],[1000,266.4],[1010.6,279.6],[1027,289.6],[1045.2,293.4]],
  [[995.4,249],[995.2,259],[998.6,268.6],[1006.6,278],[1022,289.4],[1044.8,294]],
];
const fromNape = [
  [[1000.4,274],[1006.6,282],[1015.4,288.8],[1028,293.4],[1039,294.4],[1046,293.4]],
  [[1003.6,284],[1011.6,292],[1022,296.8],[1032,298],[1040.6,296.4],[1046.4,294.2]],
  [[1007.6,297],[1017,302.4],[1028,303.4],[1036,301],[1042.4,298],[1046.8,294.8]],
  [[1009,309],[1020,310],[1030,309],[1038,305.4],[1044,300.2],[1047.2,295.4]],
  [[1026,313],[1035,312],[1040.4,309],[1044.6,304.4],[1047,300],[1048.6,295.8]],
];

const cubic = (p,q,r,s,t) => q+.5*t*(r-p+t*(2*p-5*q+4*r-s+t*(3*(q-r)+s-p)));
function along(line, t) {
  const at = clamp(t)*(line.length-1), i = Math.min(line.length-2,at|0), u = at-i;
  const p = k => line[Math.max(0,Math.min(line.length-1,k))];
  return [0,1].map(k => cubic(p(i-1)[k],p(i)[k],p(i+1)[k],p(i+2)[k],u));
}
function between(lines, across, t) {
  const at = clamp(across)*(lines.length-1), i = Math.min(lines.length-2,at|0), u = at-i;
  const p = k => along(lines[Math.max(0,Math.min(lines.length-1,k))],t);
  const [a,b,c,d] = [p(i-1),p(i),p(i+1),p(i+2)];
  return [0,1].map(k => cubic(a[k],b[k],c[k],d[k],u));
}

const line = points => Array.from({ length:joints },(_,j) => points(j/(joints-1)));

// Combed hair lies in soft clumps, a few broad ones and many narrow ones,
// over and under each other. Now and then one runs across its neighbours.
// SHINE is how well a clump throws back the light of the sky.
function clumps(lines, count, seed) {
  const widths = Array.from({ length:count },(_,n) => .22+2.6*chance(n,seed+1)**3.2), whole = widths.reduce((a,b) => a+b);
  let from = 0;
  return widths.map((share,n) => {
    const vary = k => chance(n,seed+k);
    const middle = (from+=share/whole)-.5*share/whole, width = share/whole;
    const start = .6*vary(2)**2.8, astray = vary(3) < .16 ? .34*(vary(4)-.5) : .07*(vary(4)-.5), lift = mix(.2,2.3,vary(5));
    const points = line(s => {
      const t = mix(start,1,s), gather = smooth(.72,1,t);
      const place = between(lines,clamp(middle+astray*Math.sin(2.9*s+6*vary(6))*(1-s*s)),t);
      const p = onSkull(place,lift*smooth(0,.3,s)*(1-.5*gather));
      p[2] += 8*gather*gather;
      return p;
    });
    // Half its width in pixels, where the lines are widest apart.
    return { points, lift, width:.5*width*72, shine:mix(.35,1.5,vary(7)**1.5), roots:.3 };
  });
}

// At the temple, the ear and the nape the hair begins one by one in the
// skin, far from its neighbours at first. There is no line where it starts.
const hairline = [[993.4,254],[995,261],[995.6,268],[997,272.4],[1000.6,273.4],[1003.6,276.6],[1004.6,283],[1004.8,288.5],[1007,293],[1010,297.5],[1011,302],[1010.4,306],[1012,311]];
function hairlineHairs(count) {
  return Array.from({ length:count },(_,n) => {
    const vary = k => chance(n,600+k), root = along(hairline,(n+vary(0))/count), nape = root[1] > 274;
    // Fewer and fewer the further out.
    // None grows on the ear, which lies between them.
    const ear = Math.exp(-(((root[1]-280)/9)**2));
    const from = [root[0]-6.4*(1-.85*ear)*vary(1)**2.1+1.5,root[1]+2.4*(vary(2)-.5)];
    const across = nape ? clamp((root[1]-274)/38+.12*(vary(6)-.5)) : 1-.14*clamp((272-root[1])/18)-.05*vary(6);
    const lines = nape ? fromNape : overTop, start = nape ? .03 : mix(.18,.52,clamp((root[1]-252)/20)), reach = mix(.25,.75,vary(3));
    const first = between(lines,across,start), sag = nape ? 1.6*vary(7) : 0;
    const points = line(u => {
      const s = reach*u, place = between(lines,across,mix(start,1,s)), join = smooth(0,.5,s);
      return onSkull([0,1].map(k => mix(from[k]+(place[k]-first[k]),place[k],join)+(k ? sag*Math.sin(3.1*u) : 0)),.7+1.4*join);
    });
    return { points, lift:.4+vary(4), width:mix(.1,.7,vary(5)), shine:mix(.5,1.2,vary(8)), roots:.5, fine:.52, count:mix(2,5,vary(9))|0 };
  });
}

// Down and short hair along the whole outline, so that the head does not end
// like something cut out.
function outlineDown(count) {
  return Array.from({ length:count },(_,n) => {
    const vary = k => chance(n,1300+k), angle = mix(-2.86,1.02,(n+vary(0))/count);
    const out = [Math.cos(angle),Math.sin(angle)], far = rimAt(angle)-2.6*vary(1);
    // It follows the hair below it, over the top and down to the tie.
    const stands = mix(.04,.42,vary(2)**2), turn = vary(3) < .1 ? -1 : 1, curl = .8*(vary(4)-.3), length = mix(2,7.5,vary(5)**2);
    const points = [];
    let [x,y] = [headMiddle[0]+out[0]*far,headMiddle[1]+out[1]*far], way = Math.atan2(out[1],out[0])+turn*(Math.PI/2-stands);
    for (let j = 0; j < joints; j++) {
      points.push(placed([x,y],2));
      x += Math.cos(way)*length/joints;
      y += Math.sin(way)*length/joints;
      way += turn*curl/joints;
    }
    return { points, lift:3.2, width:0, shine:mix(.5,1.3,vary(6)), roots:.2, fine:mix(.18,.42,vary(7)), count:1 };
  });
}

// The strands of all that, the lowest first: [lock, across, height, phase],
// [grain, width of the lock, width of the strand, shine], [thin roots].
export function growScalp(compact) {
  const share = compact ? .4 : 1;
  const locks = [...clumps(overTop,Math.round(120*share),1500),...clumps(fromNape,Math.round(46*share),1520),
    ...hairlineHairs(Math.round(230*share)),...outlineDown(Math.round(420*share))];
  const strands = [];
  locks.forEach(({ lift,width,shine,roots,fine = 1,count = Math.ceil(share*(8+22*width)) },n) => {
    for (let i = 0; i < count; i++) {
      const vary = k => chance(i+n*512,700+k), height = vary(0);
      strands.push({ height:lift+.6*height, values:[n,2*vary(1)-1,height,vary(2), vary(3),width,fine*mix(.26,.54,vary(4)),shine, roots,0,0,0, 0,0,0,0] });
    }
  });
  strands.sort((a,b) => a.height-b.height);
  return { joints:locks.map(({ points }) => points), strands:strands.map(({ values }) => values) };
}

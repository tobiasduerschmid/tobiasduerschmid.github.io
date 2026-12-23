import { partedHair } from './parted-hair.mjs';
import { hairlineStrands } from './strands.mjs';
import { scalpRadius } from './scalp.mjs';
import { bundle } from './locks.mjs';
import { meshBuilder } from './features.mjs';

const tau=2*Math.PI;
const bell=x=>Math.exp(-x*x);
const clamp=x=>Math.max(0,Math.min(1,x));

// One camera-independent groom. Shape the roots around the temples,
// sideburns and helix, then comb tapered locks along the skull. Irregular
// root lengths break the hard boundary where the hair meets the forehead.
export function groom(positions,style,compact) {
  const {volume,locks,sweep,curl,part=0,knot,length=1,recession=0}=style;
  const {patch,mesh}=meshBuilder();
  const {breadth=0,quiff=0,short=false}=style;
  const radius=scalpRadius(positions);
  function surface(a,t,lift) {
    const front=Math.cos(a), side=Math.sin(a);
    const parting=bell((side-part)/.12)*Math.max(0,front);
    const temple=bell((front-.435)/.148);
    const hairline=1.71-.70*front+.50*temple+.082*bell((front-.76)/.2)-.10*bell((front+.04)/.21)
      -.43*bell((front+.85)/.37)-recession*bell((front-.82)/.16)
      +.014*Math.sin(11*a)+.011*Math.sin(23*a+.3);
    const polar=(hairline-(short?.23:0)*Math.max(0,-front)-(style.combs?.105:0)*Math.max(0,front))*t;
    const s=Math.sin(polar), c=Math.cos(polar);
    const wave=a*locks+4*Math.sin(3*t+2*side);
    const tuft=short
      ? .32*Math.sin(38*a+3*Math.sin(33*t))*Math.cos(27*t+Math.sin(31*a))
      : .049*Math.sin(wave)+.027*Math.sin(2.3*wave+side*4);
    const ripple=curl*s*Math.sin(17*a+14*t)*Math.sin(23*t-12*side);
    const crownLift=quiff*bell((side+.25)/.74)*bell((front-.89)/.35)*bell((t-.65)/.35)+volume*(1+s*(tuft+.16*front+.17*Math.sin(3*a)-.58*parting));
    const taper=clamp((t-.58)/.42)**1.32;
    const fill=radius(a,polar)+(crownLift+ripple+breadth*Math.abs(side)*s)*(1-taper)-taper*2+lift;
    return [fill*s*side,-35-fill*c,-19+fill*s*front];
  }
  // Follow the part and sweep back towards the crown. The closed mass
  // and each lock share this flow so no combed fibre crosses the part.
  function comb(a,t) {
    const sweepAngle=sweep*Math.sin(a-part)*Math.sin((1-t)*2.46)*length;
    return a+sweepAngle+.016*curl*Math.sin(a*9+8*t)*Math.sin(Math.PI*t);
  }
  patch(compact?90:180,compact?25:52,(u,t)=>surface(comb(tau*u,t),t,0));
  const count=style.combs?0:compact?120:locks*16;
  for (let i=0;i<count;i++) {
    const seed=i*2.39996, phase=Math.sin(seed*7);
    const start=tau*(i+.35*phase)/count;
    const arc=.05+.29*Math.abs(phase);
    const end=.94+.045*Math.sin(i*57)+.02*phase;
    const tuft=i%4===0 ? .18 : 1;
    patch(compact?2:4,compact?12:25,(u,v)=>{
      const t=arc+(end-arc)*v;
      const angle=comb(start,t)+.018*Math.sin(t*13+seed)+.006*curl*Math.sin(seed+t*27);
      const width=(u-.5)*11/count*tuft*(1-v**6);
      const ridge=Math.sin(Math.PI*u)*Math.sin(Math.PI*v);
      const root=clamp((t-.7)*4)*(1-v**10);
      return surface(angle+width,t,1.4*ridge+1.3*phase+.57+root*(3+2*phase));
    },false);
  }
  // Principal masses survive on the compact model. Only the fine
  // strands are decimated. Loose ends can bend, roots cannot translate.
  for (const {guide,bend} of style.bundles??[]) bundle(patch,guide,compact || guide.length>10,bend);
  if (style.combs) partedHair(patch,style,compact);
  else hairlineStrands(patch,surface,comb,style,compact);
  if (knot) {
    const [cx,cy,cz,r]=knot;
    patch(compact?42:120,compact?24:64,(u,v)=>{
      const angle=u*tau, arc=.001+v*(Math.PI-.002), s=Math.sin(arc);
      const radius=r+s*(2*Math.sin(angle*13+arc*6)+.54*curl*Math.cos(arc*15+angle*8));
      return [cx+radius*s*Math.sin(angle),cy-radius*Math.cos(arc),cz+radius*s*Math.cos(angle)];
    });
  }
  return mesh();
}

// A close-fitting undercoat between the skull and the longer guide
// bundles. Offset the subject's own cranium in skull space. Keep the
// temple and sideburn roots on the temporal bone, clear of the ears.
// Both boundaries and the connecting wall have real thickness.
export function roots({positions,indices},thickness) {
  const vertices=[],triangles=[],mapped=new Map(),boundary=new Map();
  function root(i) {
    if (mapped.has(i)) return mapped.get(i);
    const [x,y,z]=positions.subarray(3*i,3*i+3);
    const side=Math.abs(x);
    const temple=clamp((side-41)/22);
    const behind=clamp((-z-23)/26);
    // Hold the sideburn behind the cheekbone as the temple widens.
    const line=-98+temple*56*clamp((64-z)/40)+behind*66;
    if (side>66 && z<11 && z>-52 && y>-34) return;
    if (y>line || y>22) return;
    const id=vertices.length/3;
    const dy=y+32, dz=z+15, length=Math.hypot(x,dy,dz);
    for (const offset of [thickness,-1.4]) {
      const f=offset/length;
      vertices.push(x+f*x,y+f*dy,z+f*dz);
    }
    mapped.set(i,id);
    return id;
  }
  function edge(a,b) {
    if (!boundary.delete(b*65536+a)) boundary.set(a*65536+b,[a,b]);
  }
  for (let i=0;i<indices.length;i+=3) {
    const a=root(indices[i]),b=root(indices[i+1]),c=root(indices[i+2]);
    if (a===undefined||b===undefined||c===undefined) continue;
    triangles.push(a,b,c,a+1,c+1,b+1);
    edge(a,b);edge(b,c);edge(c,a);
  }
  for (const [a,b] of boundary.values()) triangles.push(a,b+1,b,a,a+1,b+1);
  return {positions:new Float32Array(vertices),indices:new Uint16Array(triangles)};
}

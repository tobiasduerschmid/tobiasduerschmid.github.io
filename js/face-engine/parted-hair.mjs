import { station } from './locks.mjs';
import { fibre } from './strands.mjs';

// A series of comb paths from the part, over the ear, towards the tie.
// Interpolate along and between guides in skull space. A lock consists
// of a swept closed section, its outer fibres and occasional free ends.
function interpolate(guides,u) {
  return guides[0].map((_,i)=>station(guides.map(path=>path[i]),u));
}

function offset(point,mm) {
  const [x,y,z]=point;
  const r=mm/Math.hypot(x,y+35,z+19);
  return [x+x*r,y+(y+35)*r,z+(z+19)*r];
}

export function partedHair(patch,{combs,fringe,partMM=3,crest=0},compact) {
  for (const sign of [-1,1]) {
    const guides=combs.map(path=>path.map(([x,y,z],j)=>{
      const part=partMM*Math.max(0,1-j/4);
      const wave=crest*Math.sin(Math.PI*j/3)*Math.exp(-j*j/10)*(sign===1?.48:1);
      return [sign*(x-(j===0?1.7:0))+part, y+sign*Math.sin(j*1.7)*2-wave, z+sign*.7+wave*.42];
    }));
    // Overlap the smaller groups with the denser interior of the sweep.
    // The edges of the section turn back in towards the scalp.
    const locks=compact?29:57;
    for (let i=0;i<locks;i++) {
      const u=(i+.5)/locks;
      const phase=i*2.39996*sign;
      const half=(.93+.14*Math.cos(phase))/locks;
      const center=interpolate(guides,u);
      const width=interpolate(guides,Math.min(1,u+half));
      const rows=compact?24:41;
      let p,q;
      patch(compact?6:10,rows,(around,t)=>{
        if (!around) {
          p=station(center,t);
          q=station(width,t);
        }
        const arc=Math.PI*2*around;
        const w=Math.sin(arc);
        const lift=2.4*Math.cos(arc)+1.89*Math.sin(phase+8*t)+1.13*Math.sin(17*t-3*phase)
          +(.8+.24*crest)*Math.sin(phase*.42+21*t);
        const taper=Math.min(1,32*t,12*(1-t));
        return offset(p.map((v,k)=>v+(q[k]-v)*w*taper),lift*taper);
      });
    }
    const count=compact?135:525;
    for (let i=0;i<count;i++) {
      const phase=i*5.134+sign;
      // The fine transition along the hairline continues beyond the
      // first dense bundle. Keep most of the length close to the guide.
      const u=i%3===0 ? 0 : (i*.618033989)%1;
      const path=interpolate(guides,u);
      const steps=compact?17:31;
      const strand=[];
      const stray=i%11===0;
      for (let k=0;k<=steps;k++) {
        const t=k/steps;
        const p=station(path,t);
        const wave=1.9*Math.sin(phase+9*t)+.75*Math.sin(phase*3+18*t);
        const lift=(stray?8.7:4.6)+wave+1.5*Math.sin(3.2*phase);
        p[0]+=Math.sin(phase-9*t)*(stray?5:1.25);
        p[1]+=Math.cos(phase+6*t)*(stray?5:1.25);
        p[1]+=crest*.36*Math.sin(phase+21*t)*Math.sin(Math.PI*t);
        p[2]+=crest*.29*Math.cos(phase+17*t)*Math.sin(Math.PI*t);
        if (u===0) {
          const scatter=Math.sin(phase*2.7);
          p[1]+=(5.1+7.1*scatter+2*Math.cos(10*t+phase))*(1-t)*Math.min(1,t*11);
          p[2]+=(1.5+1.7*scatter)*(1-t);
        }
        strand.push(offset(p,lift*Math.min(1,t*12,(1-t)*9)));
      }
      fibre(patch,strand,(compact?.28:.15)+.065*Math.cos(phase),0);
    }
  }

  hairline(patch,combs[0],partMM,crest,compact);

  // These individual wisps have explicit start, bend and tip positions.
  // Spread is strongest between the root and tip. Only the tips are free.
  for (const [count,width,path] of fringe) {
    for(let i=0;i<count;i+=compact?3:1) {
      const f=i/count-.5, phase=i*2.4+path[1][0];
      const strand=[];
      const steps=compact?12:21;
      for(let k=0;k<=steps;k++) {
        const t=k/steps;
        const p=station(path,t*(.92+.08*Math.sin(phase*6)));
        const flow=f*width*(.48+Math.sin(t*Math.PI)) + 1.9*Math.sin(phase+8*t)*t;
        p[0]+=flow+1.7*Math.sin(phase+5*t)+f*6*t;
        p[1]+=flow*.37+2*Math.cos(phase+3*t);
        p[2]+=3*Math.sin(phase)+1.3*Math.sin(i*1.3+6*t);
        strand.push(p);
      }
      fibre(patch,strand,(compact?.19:.078)+.037*Math.sin(phase),.48);
    }
  }
}

// The front rows grow out of the forehead, across the parting and
// up into the wave. Stagger the follicles along the anterior guide so
// the scalp remains visible between groups of fine, emerging hairs.
function hairline(patch,front,part,crest,compact) {
  const steps=compact?10:18;
  for (const side of [-1,1]) {
    for (let i=0;i<380;i+=compact?4:1) {
      const phase=i*2.39996;
      const f=(i+.5)/380;
      const arc=3.9*f;
      const path=[];
      const sway=Math.sin(phase), length=.86+.4*Math.sin(5*phase);
      for (let j=0;j<=steps;j++) {
        const t=j/steps;
        const u=arc+length*t*t;
        const [x,y,z]=station(front,u/(front.length-1));
        const lift=(7+3*sway)*Math.sin(t*Math.PI);
        const start=(1-t)**2;
        const edge=(5+6*Math.sin(2*phase)+2*Math.sin(44*f))*start;
        const spread=t*(4*sway+2*Math.sin(13*t+phase));
        const wave=crest*(side===1?.48:1)*Math.sin(Math.PI*u/3)*Math.exp(-u*u/10);
        path.push([side*(x+spread+lift*.7-4*start)+part*Math.max(0,1-u/4),
          y-wave+edge-lift+2*Math.sin(phase+6*t),z+lift+wave*.42-6*start+3*sway]);
      }
      fibre(patch,path,(compact?.22:.111)+.052*sway,0);
    }
  }
}

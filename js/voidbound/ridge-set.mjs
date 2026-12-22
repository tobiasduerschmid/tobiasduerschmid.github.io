import { fieldPack } from './ridge-pack.mjs';
import { outcrop } from './ridge-ground.mjs';
import { heightAt } from '../face-engine/geometry.mjs';
import { meshBuilder, refractor, lamp, lantern } from './optical-instruments.mjs';

// A repeatable landscape, anchored in world coordinates. The camera
// starts 1740 units out on Z, facing down the valley.
function stream() {
  let seed=814;
  return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
}
const up=[0,-1,0];
const mountain=10, lake=11, forest=12, fir=13, soil=14, grass=15, seed=16;

// Survey stations along each crest in the terrain texture atlas. Each
// range has its own depth, including the wooded slope on the near shore.
const skyline=[0,514,130,511,260,514,430,518,614,502,795,505,982,495,1130,486,
  1260,454,1412,442,1531,402,1672,408];
const farBank=[0,626,202,607,404,604,531,620,665,604,881,563,1028,560,1292,503,1672,449];
const waterline=[0,654,281,673,404,692,540,709,691,729,990,620,1440,549,1672,507];
const nearBank=[0,674,172,675,305,710,393,739,532,759,741,728,967,680,1110,671,
  1275,618,1450,591,1672,560];
const treeLine=[0,861,232,845,492,812,680,788,916,767,1144,681,1340,666,1430,724,1672,758];

function valley({point,quad},compact) {
  // Adjacent ranges use exactly the same position and UV on their
  // common contour. The horizontal water ends before the steep east
  // shore, where an extrapolated water plane would cross the mountains.
  const waterDepth=y=>Math.min(24,3410/(y-470.5));
  function slope(top,bottom,far,near,kind) {
    const across=compact ? 92 : 184;
    let last;
    for (let j=0;j<=10;j++) {
      const row=[];
      const u=j/10;
      for (let i=0;i<=across;i++) {
        const x=(i/across-.5)*1900+836;
        const start=heightAt(top,x,true);
        const end=heightAt(bottom,x,true);
        const y=start+(end-start)*u;
        const ripple=.083*Math.sin(x*.012)*Math.sin(Math.PI*u);
        const back=far ?? waterDepth(start), front=near ?? waterDepth(end);
        const d=kind===lake ? waterDepth(y) : back+(front-back)*(u+ripple);
        // At the lower boundary, continue the forest down behind the
        // ridge. Turn the texture coordinates back into the forest so
        // the baked lamp and pack can never enter the moving valley.
        const under=top===treeLine;
        const offset=under ? (y-start)+u*46 : 0;
        const id=point([(x-836)*d,(y-470.5)*d,1740*(1-d)],up,kind,offset*d,under ? 1+u : u);
        row.push(id);
        if (i && last) quad(last[i-1],last[i],id,row[i-1]);
      }
      last=row;
    }
  }
  slope(skyline,farBank,83,35,mountain);
  slope(farBank,waterline,35,null,mountain);
  slope(waterline,nearBank,null,null,lake);
  slope(nearBank,treeLine,null,6,forest);
  slope(treeLine,[0,960,1672,960],6,2.4,forest);
}

function equipment(mesh) {
  fieldPack(mesh);
  const [x,y,z]=lantern;
  outcrop(mesh,[x,y+63,z],101,128,93,2);
  outcrop(mesh,[x+79,y+104,z+45],69,73,53,4);
  outcrop(mesh,[x-88,y+119,z-36],59,57,54,7);
}

// Taper each trunk and grow the boughs in a spiral. The sprays emerge
// at intervals along a branch, leaving sky between the outer needles.
function pine({point,indices,quad},random,x,y,z,h,branches=80) {
  const sway=(random()-.5)*.095;
  const bark=(u,offset)=>point([x+h*(sway*u+offset),y-u*h,z],up,fir,u,.12);
  const peak=bark(1,0);
  indices.push(peak,bark(0,-.016),bark(0,.016));
  const turn=6*random(), spread=.145+.076*random();
  for (let i=0;i<branches;i++) {
    const u=.04+.95*i/branches;
    const angle=turn+i*2.4;
    const length=spread*(1.035-u)*(.56+.44*random());
    const dx=Math.sin(angle), dz=Math.cos(angle);
    const light=.35+.48*random();
    const needle=(t,w,rise,shine)=>{
      const a=length*t;
      return point([
        x+h*(sway*u+dx*a-dz*w),
        y-h*(u+rise-a*(.58-.46*t)),
        z+h*(dz*a+dx*w),
      ],up,fir,u,light*shine);
    };
    const thick=.013+.098*length;
    const tip=needle(1,0,thick*.14,1.1);
    const root=needle(0,0,-thick,.5);
    quad(root,needle(0,0,thick,1),tip,needle(.73,0,-thick*.7,.63));
    for (let j=0;j<5;j++) {
      const t=.1+.16*j;
      const v=1.-.66*t;
      const side=(j%2?-1:1)*.23*length*v;
      const fan=needle(t+.27,side,(.93+random())*thick*v,1.32);
      indices.push(needle(t,0,0,.72),fan,needle(t+.19,side*.37,-thick*v,.61));
    }
  }
}

// The ridge falls off behind the tripod. Keep the footing flat between
// the actor, lamp and telescope. Grass attaches at root vertices only.
function surface(x,z) {
  const edge=Math.max(0,Math.abs(x)-375);
  const bank=1/(1+((x-479)/217)**4+((z+12)/252)**4);
  return 375-58*bank+.028*Math.min(0,z+180)+.16*Math.max(0,-z-524)
    +edge*(.05*Math.cos(.008*x)-.06)+3*Math.sin(.016*z+.005*x);
}

// Between the ridge and the near shore the slope descends into a
// stand of trees. Their tips break up the bank as it moves in parallax.
function treeline(mesh,random,compact) {
  const count=compact ? 22 : 40;
  for (let i=0;i<count;i++) {
    const x=507+(i+random())*890/count;
    const z=-1500-random()*670;
    const tip=-(z+1500)*.044-61*Math.sin(.0047*x);
    pine(mesh,random,x,620,z,200+tip+random()*139,54);
  }
}

// All the leaves and grains on a stalk use the same wind at the root.
// A quadratic bend leaves the base planted even at the edge of a gust.
function tuft({point,quad,indices},random,x,z,h) {
  const y=surface(x,z)+2;
  const colour=random(), lean=.36*(random()-.35);
  const wind=[x*.013-z*.024,x*.049,Math.min(1,h/48)];
  const leaves=colour>.72 ? 4 : 3;
  for (let j=0;j<leaves;j++) {
    const side=j%2 ? -1 : 1;
    const reed=j===0 && h>42 && colour>.42;
    const length=h*(reed ? 1.17 : .48+.55*random());
    const slope=lean+side*(reed ? .18 : .14+.93*random());
    const curl=reed ? 0 : Math.abs(slope)*.46;
    const width=reed ? .64 : .75+.8*random();
    const offset=random()*7-3.5, tilt=.68+.3*random();
    const blade=(t,w,kind=grass)=>point([
      x+offset+slope*length*t*(.45+.55*t)+w,
      y-length*t*(1.-curl*t*t),
      z+3*j+4*t,
    ],wind,kind,t,colour*tilt);
    const a=blade(0,-width), b=blade(0,width);
    const c=blade(.48,.88*width), d=blade(.48,-.88*width);
    const e=blade(.81,.48*width), f=blade(.81,-.48*width);
    quad(a,b,c,d);
    quad(d,c,e,f);
    indices.push(f,e,blade(1,0));
    if (reed) {
      for (let k=0;k<4;k++) {
        const t=.79+.054*k, s=k%2 ? 1 : -1;
        const reach=2.75-.46*k;
        quad(blade(t,0,seed),blade(t+.04,s*.48,seed),
          blade(t+.105,s*reach,seed),blade(t+.048,s*reach,seed));
      }
    }
  }
}

function grasses(mesh,random,compact) {
  const count=compact ? 2040 : 5250;
  for (let i=0;i<count;i++) {
    const x=random()*2020-1010, z=random()*1120-561;
    const patch=.5+.5*Math.sin(x*.025+.018*z)*Math.cos(z*.033);
    // The turf underfoot is trampled. Taller windblown heads grow
    // in clumps on the lip above the valley and around the lamp.
    const lane=Math.max(0,Math.min(1,(Math.abs(x)-259)/190));
    const trampled=Math.min(1,.1+Math.hypot(x-lantern[0],z-lantern[2])/125);
    const h=(17+random()**2*(24+22*patch)+lane*(8+22*patch))*(.71+.29*lane)*trampled;
    tuft(mesh,random,x,z,h);
  }
}

function meadow(mesh,random,compact) {
  const {point,quad}=mesh;
  let last;
  for (let j=0;j<=45;j++) {
    const row=[];
    for (let i=0;i<=80;i++) {
      const x=i*35-1400, z=j*32-828;
      const id=point([x,surface(x,z),z],up,soil,x*.003,z*.003);
      row.push(id);
      if (last && i) quad(last[i-1],last[i],id,row[i-1]);
    }
    last=row;
  }
  grasses(mesh,random,compact);
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) {
      const x=side*(1240+random()*760);
      const z=-560-random()*1380;
      pine(mesh,random,x,540,z,160+random()*268);
    }
  }
}

export function ridgeSet(compact) {
  const mesh=meshBuilder(), random=stream();
  valley(mesh,compact);
  // The tight reverse angle sees the hills and the instrument. Its
  // field of view never reaches the foreground under Sophia's boots.
  refractor(mesh);
  const closeCount=mesh.indices.length;
  equipment(mesh);
  meadow(mesh,random,compact);
  treeline(mesh,random,compact);
  lamp(mesh);
  return {...mesh.finish(),closeCount};
}

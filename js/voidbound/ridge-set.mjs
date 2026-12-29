import { fieldPack } from './ridge-pack.mjs';
import { growFir } from './ridge-firs.mjs';
import { outcrop } from './ridge-ground.mjs';
import { heightAt } from '../face-engine/geometry.mjs';
import { meshBuilder, refractor, lamp, lantern } from './optical-instruments.mjs';

// A repeatable landscape, anchored in world coordinates. The camera
// starts 1740 units out on Z, facing down the valley.
function stream(seed=814) {
  return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
}
const up=[0,-1,0];
const mountain=10, lake=11, forest=12, soil=14, grass=15, seed=16, ember=19;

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

// The ridge falls off behind the tripod. Keep the footing flat between
// the actor, lamp and telescope. Grass attaches at root vertices only.
function surface(x,z) {
  const edge=Math.max(0,Math.abs(x)-375);
  const bank=1/(1+((x-479)/217)**4+((z+12)/252)**4);
  return 375-58*bank+.028*Math.min(0,z+180)+.16*Math.max(0,-z-524)
    +edge*(.05*Math.cos(.008*x)-.06)+3*Math.sin(.016*z+.005*x);
}

// Tall firs at both sides frame the view: where each tip stands in the
// picture, how many times farther away it is than the lantern, how broad
// it is for its height and how green. The first one stands alone before the
// evening glow, as broad and even as in the painting.
const framing=[[62,464,6.6,.2,.2],[128,615,7.4,.24,.3],[227,652,7.1,.25,.3],[325,724,7.7,.24,.2],[362,718,8,.22,.2],
  [-52,540,6.4,.27,.4],[8,600,6.3,.27,.4],[-14,520,6.9,.26,.35],
  [1660,352,5.9,.24,.55],[1589,407,6.4,.23,.5],[1514,482,7,.26,.4],[1550,556,6.7,.27,.5],[1626,520,6.2,.27,.6],
  [1476,574,7.4,.25,.35],[1424,562,7.8,.23,.3],[1401,588,8.2,.24,.25],[1374,579,8,.23,.25],[1341,640,8.4,.24,.2],
  [1720,440,5.8,.27,.6],[1690,560,6.1,.29,.7],[1560,612,5.6,.34,.9],[1622,590,5.3,.33,1],[1500,640,5.9,.34,.7],[1668,618,5,.34,1]];

function framingFirs(mesh,random,compact) {
  // The brow of the hill hides everything below the line at 745.
  const foot=830, brow=745;
  for (const [i,[x,top,far,breadth,green]] of framing.entries()) {
    const size=Math.min(1,.42+(foot-top)/680);
    growFir(mesh,random,[(x-836)*far,(foot-470.5)*far,1740*(1-far)],(foot-top)*far,
      { boughs:Math.round((compact ? 80 : 115)*size), twigs:Math.round((compact ? 8 : 12)*size),
        breadth:1.42*breadth, green, bare:(foot-brow)/(foot-top), even:i===0 });
  }
}

// Between the ridge and the near shore the slope descends into a
// stand of trees. Their tips break up the bank as it moves in parallax.
function treeline(mesh,random,compact) {
  const count=compact ? 20 : 32;
  for (let i=0;i<count;i++) {
    const x=507+(i+random())*890/count;
    const z=-1500-random()*670;
    const tip=-(z+1500)*.044-61*Math.sin(.0047*x);
    const odd=random();
    growFir(mesh,random,[x,620,z],200+tip+random()*139,{ boughs:compact ? 36 : 46, twigs:compact ? 5 : 6,
      breadth:.2+.12*random(), bare:.22, green:.3, crooked:odd>.7 ? 1 : .2, top:odd<.13 ? .8+.8*odd : 1 });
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

// A few dry stems behind the rucksack catch the last of the lantern.
function embers({point,quad,indices},random) {
  for (const [x,z,h,slope] of [[985,-718,88,.5],[1003,-696,72,.75],[1016,-731,97,.62],[1031,-704,78,.85],[868,-690,72,-.12],[851,-672,60,.22],[972,-688,57,.4],[1048,-720,68,.95],[995,-680,49,.68]]) {
    const y=surface(x,z)+3, wind=[x*.013-z*.024,x*.049,.8];
    const stem=(t,w=0,drop=0)=>point([x+slope*h*t*(.6+.4*t)+w,y-h*t*(1-.22*Math.abs(slope)*t)+drop,z+3*t],wind,ember,t,.4+.6*t);
    quad(stem(0,-.8),stem(0,.8),stem(.95,.4),stem(.95,-.4));
    for (let k=0;k<14;k++) {
      const t=.4+.042*k, side=k%2 ? -1 : 1, size=(5.6-2.7*t)*(.7+.7*random());
      const root=stem(t);
      quad(root,stem(t+.03,side*size*.5,-size*.55),stem(t+.05,side*size*1.25,-size*(.3+.7*random())),stem(t,side*size*.7,size*.2));
    }
    indices.push(stem(.93,-1.3),stem(1.06),stem(.93,1.3));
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

// Fine, bent blades between the tall tufts. Keep their random stream
// separate so neither a low-detail view nor a recording moves the firs.
// Every root is on the same ground as the larger stems and takes the
// same gust. A tuft changes colour across its leaves as they turn.
function shortGrass({point,quad,indices}) {
  const random=stream(72813);
  for (let i=0;i<6200;i++) {
    const x=1840*random()-920, z=980*random()-515;
    const edge=Math.min(1,Math.max(0,Math.abs(x)/245-1));
    const bend=Math.sin(.027*x-.012*z)+.7*Math.cos(.03*z+.004*x);
    const height=(10+random()**2*21)*(1+.28*bend+.52*edge);
    const wind=[x*.013-z*.024,x*.049,Math.min(1,height/53)];
    const gold=.14+.52*random()+.075*bend;
    const leaves=3+Math.floor(random()*3);
    for (let j=0;j<leaves;j++) {
      const a=random()*Math.PI*2, side=Math.cos(a), back=Math.sin(a);
      const root=x+side*6, depth=z+back*8, y=surface(root,depth)+2;
      const h=height*(.46+.48*random()), fall=.2+random();
      const width=.37+.51*random(), tone=gold+.12*random();
      function along(t,w) {
        const out=h*t*(.21+t*fall);
        return point([root+side*out+w*width+.21*h*t*t,y-h*t*(1.-.55*fall*t*t),depth+back*out],
          wind,grass,t,tone+.1*side*w);
      }
      const left=along(.59,-.64), right=along(.59,.64);
      quad(along(0,-1),along(0,1),right,left);
      indices.push(left,right,along(1,0));
    }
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
}

// Beyond the frame at first. The camera reaches them as it moves.
function outerFirs(mesh,random,compact) {
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) {
      const x=side*(1690+random()*760);
      const z=-560-random()*1380;
      growFir(mesh,random,[x,540,z],160+random()*268,{ boughs:compact ? 36 : 44, twigs:5, breadth:.25 });
    }
  }
}

export function ridgeSet(compact,fine=false) {
  const mesh=meshBuilder(), random=stream();
  valley(mesh,compact);
  // The tight reverse angle sees the hills and the instrument. Its
  // field of view never reaches the foreground under Sophia's boots.
  refractor(mesh);
  const closeCount=mesh.indices.length;
  equipment(mesh);
  meadow(mesh,random,compact);
  const meadowEnd=mesh.indices.length;
  if (fine && !compact) shortGrass(mesh);
  const firStart=mesh.indices.length;
  outerFirs(mesh,random,compact);
  treeline(mesh,random,compact);
  framingFirs(mesh,random,compact);
  embers(mesh,random);
  const lampStart=mesh.indices.length;
  lamp(mesh);
  return {...mesh.finish(),closeCount,meadowEnd,firStart,lampStart};
}

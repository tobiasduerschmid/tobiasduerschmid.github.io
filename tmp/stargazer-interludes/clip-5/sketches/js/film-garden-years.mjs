// The row of seven and the sieve of thirteen are two camera positions on the same sand.
import * as T from '/three/three.module.js';
import { put } from './film-forms.mjs';
import { bed, ease, mix, travel, world, local } from './film-garden-camera.mjs';
import { shoal, scraps } from './film-garden-shoals.mjs';
import { openFlower, understory } from './film-garden-bloom.mjs';
import { gardenBed } from './film-garden-roots.mjs';
import { yearMarks } from './film-garden-count.mjs';

// Pick a folded lip on each near side once, in the bitten pose. Keeping the
// same vertex as the flower closes avoids a jaw jumping to the next petal.
function bittenPetals({mesh,tip},opened){
  const {uv,tissue}=mesh.geometry.attributes;
  const probe=new T.Vector3();
  const lips=[-1,1].map(()=>({index:-1,score:-Infinity,point:new T.Vector3()}));
  openFlower(mesh.morphTargetInfluences,opened);
  for(let i=0;i<uv.count;i++){
    if(tissue.getX(i)<.95||uv.getX(i)<.63||Math.abs(uv.getY(i)-.5)>.45)continue;
    mesh.getVertexPosition(i,probe).applyMatrix4(mesh.matrixWorld).sub(tip);
    const {x,y,z}=probe;
    const edge=lips[x<0?0:1];
    const score=.91*Math.abs(x)+.71*y+.74*z;
    if(score>edge.score){edge.score=score;edge.index=i;}
  }
  openFlower(mesh.morphTargetInfluences,1);
  return lips;
}

function fixedRows(root,library){
  const seven=put(root,new T.Group()), thirteen=put(root,new T.Group());
  seven.name='Garden | Six and seven';
  thirteen.name='Garden | Sieve';
  const sixth=library.specimen(seven,36,'Early six');
  const preserved=library.specimen(seven,36,'White seven');
  root.getObjectByName('Garden | Year 7 • safe').visible=false;
  const stalks=root.children.filter(m=>m.name.startsWith('Garden | Year ')&&!m.name.endsWith('safe'));
  const eaten=root.getObjectByName('Garden | Year 6 • eaten');
  const early={at:0,lips:bittenPetals(sixth,.5)};
  const broken=scraps(seven,[early]);
  const sites=[];
  for(let n=1;n<=13;n++){
    const flower=library.specimen(thirteen,38,n===1?'First year':'Sieve '+n);
    const empty=[4,6,8,9,10,12].includes(n) ? library.specimen(thirteen,38,'Empty '+n) : null;
    const [x,y,z]=local(flower.start.position.toArray());
    sites.push({n,x,y:y+.49,z,flower,empty,lips:empty?bittenPetals(flower,.43):null});
  }
  const meals=sites.filter(p=>p.empty);
  const fallen=scraps(thirteen,meals);
  return {stalks,eaten,seven,thirteen,sixth,preserved,early,broken,sites,meals,fallen};
}

// The stem end is a Blender landmark. Use its bent position both for the
// approaching jaws and the detached petals as they enter the current.
function followCrown(meal,flower){
  const {mesh,tip}=flower;
  const {x,y,z}=tip;
  meal.x=x-bed[0];
  meal.y=y-bed[1];
  meal.z=z-bed[2];
  for(const {index,point} of meal.lips){
    if(index<0)point.copy(tip);
    else mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
  }
}

function calendar(rows,passes,camera,frame){
  const {time,seconds:t,cues}=frame;
  for(const stalk of rows.stalks)stalk.visible=true;
  rows.eaten.visible=time>=cues.eat+.025;
  rows.sixth.mesh.visible=!rows.eaten.visible;
  rows.sixth.pose(t,T.MathUtils.smoothstep(t,.57,2.82)*(1.-.56*ease(cues.eat-.19,cues.eat+.07,time)));
  const seventh=T.MathUtils.smoothstep(time,cues.seventh-.17,cues.seventh+1.81);
  rows.preserved.pose(t,seventh,seventh*.22);
  rows.early.at=cues.eat;
  followCrown(rows.early,rows.sixth);
  rows.broken(time);
  for(const [period,pass] of passes){
    const start=period===2 ? cues.two : cues.three;
    const sites=[];
    for(let n=period;n<=6;n+=period){
      const x=(n-4)*.695;
      const isMeal=n===6;
      sites.push({x:isMeal?rows.early.x:x,y:isMeal?rows.early.y:.64,z:isMeal?rows.early.z:-.08-.28*(n%3),
        lips:isMeal?rows.early.lips:null,
        at:isMeal?cues.eat:-100,comes:start-.22+.126*(n/period-1),leaves:cues.eat+(isMeal?.16:-.56-.037*n)});
    }
    pass({time,sites});
  }
  travel(camera,t,[
    [0,[-1.02,1.66,5.72],[-.18,.85,.035],35.1,.43,.005],
    [3.3,[-.19,1.17,5.34],[.135,.76,-.013],34.86,.49,-.005],
    [5.4,[.26,.996,5.11],[.29,.88,-.036],34.45,.54,-.008],
    [7.75,[.772,.94,4.62],[.55,.76,-.014],34.9,.52,-.007],
    [9.77,[1.74,.98,3.59],[1.49,.69,.039],35.5,.43,-.005,3.47],
    [frame.duration,[2.22,1.05,2.85],[1.94,.736,.126],34.5,.421,.004,2.626]
  ]);
  return {x:mix(-2.32,2.08,ease(-.29,8.53,t)),power:102+163*seventh,width:.158};
}

function sieve(rows,passes,camera,frame){
  const {time,seconds:t,cues}=frame;
  for(const stalk of rows.stalks)stalk.visible=false;
  rows.meals.forEach((p,i)=>{
    p.at=cues.left-2.86+.426*i;
    p.comes=p.at-.32;
    p.leaves=p.at+.058;
  });
  for(const site of rows.sites){
    const {n,flower,empty,at}=site;
    const safe=ease(cues.left-.41,cues.left+.34,time);
    const light=empty||n===1 ? 0 : safe*(1.+.14*Math.sin(n+t));
    // A small ripple along the bed, fully open before the first fish arrives.
    const delay=.033*(n-2)+.11*Math.sin(n*2.4);
    const opening=T.MathUtils.smoothstep(t-delay,-.48,1.39);
    flower.pose(t,opening*(empty ? 1.-.63*ease(at-.19,at+.06,time) : 1),light);
    if(!empty)continue;
    followCrown(site,flower);
    empty.pose(t);
    empty.mesh.visible=time>=at+.019;
    flower.mesh.visible=!empty.mesh.visible;
  }
  for(const [period,pass] of passes)pass({time,crowded:true,sites:rows.meals.filter(p=>p.n%period===0)});
  rows.fallen(time);
  travel(camera,t,[
    [0,[-1.02,1.93,7.86],[-.093,.74,.13],37.3,.63,.005],
    [2.2,[-.44,1.57,7.58],[.003,.72,.174],37.6,.69,-.005],
    [5.25,[.111,1.18,7.53],[.08,.62,.18],37.7,.67,-.007],
    [frame.duration,[.606,1.32,7.48],[.047,.58,.23],38.7,.63,.001]
  ],[-.44,.68,.54]);
  return {x:mix(-2.4,2.04,ease(0,frame.duration,t)),power:44,width:.52};
}

export function years(set,library){
  const rows=fixedRows(set.root,library);
  const marks=yearMarks(set.root,rows);
  const ground=gardenBed(set.root);
  for(const stalk of rows.stalks)ground.plant(stalk,{moving:true});
  const tide=understory(set.root,rows.stalks);
  const passes=[[2,shoal(set.root,'Cold flank',2)],[3,shoal(set.root,'Honey flank',3)]];
  const slit=set.lamps.find(l=>l.name.includes('Gap in the canopy'));
  return (frame,camera)=>{
    tide(frame.seconds);
    const long=frame.number===38;
    rows.seven.visible=!long;
    rows.thirteen.visible=long;
    const {x,power,width}=(long?sieve:calendar)(rows,passes,camera,frame);
    marks(frame,camera);
    ground.show(frame.number);
    slit.position.fromArray(world([x+1.92,5.56,-2.75]));
    slit.target.position.fromArray(world([x,.34,.03]));
    slit.intensity=power;
    slit.angle=width;
    slit.shadow.needsUpdate=true;
    return x;
  };
}

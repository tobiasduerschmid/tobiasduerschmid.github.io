// The row of seven and the sieve of thirteen are two camera positions on the same sand.
import * as T from '/three/three.module.js';
import { put } from './film-forms.mjs';
import { bed, ease, mix, travel, world, local } from './film-garden-camera.mjs';
import { shoal, scraps } from './film-garden-shoals.mjs';
import { openFlower, understory } from './film-garden-bloom.mjs';
import { gardenBed } from './film-garden-roots.mjs';
import { opening } from './film-garden-season.mjs';
import { sculptForebank } from './film-garden-furrows.mjs';
import { yearMarks } from './film-garden-count.mjs';

// Split by connected piece so the two leaders tear away whole petals,
// including the filaments, without a straight cut down the middle.
function crownPieces({mesh,tip,crownIndex},periods){
  const {geometry}=mesh,{index,attributes:{position}}=geometry;
  const parent=Int32Array.from({length:position.count},(_,i)=>i);
  function find(i){
    while(parent[i]!==i)i=parent[i]=parent[parent[i]];
    return i;
  }
  const triangles=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    if(a<crownIndex)continue;
    parent[find(b)]=find(a);
    parent[find(c)]=find(a);
    triangles.push(a,b,c);
  }
  const centres=new Map(),probe=new T.Vector3();
  for(let i=crownIndex;i<position.count;i++){
    const key=find(i);
    probe.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    centres.set(key,(centres.get(key)??0)+probe.x-tip.x);
  }
  return periods.map(period=>triangles.filter(i=>periods.length===1||
    (centres.get(find(i))<0)===(period===2)));
}

function grip(flower,indices,period){
  const {mesh,tip}=flower,{geometry}=mesh;
  const piece=new T.BufferGeometry().setIndex(indices);
  for(const [name,attribute] of Object.entries(geometry.attributes))piece.setAttribute(name,attribute);
  piece.morphAttributes=geometry.morphAttributes;
  const silk=put(mesh.parent,new T.Mesh(piece,mesh.material));
  silk.name=mesh.name+' • bite '+period;
  silk.visible=false;
  silk.castShadow=silk.receiveShadow=true;
  const {uv,tissue}=geometry.attributes,probe=new T.Vector3();
  const sign=period===2?1:-1;
  let index=-1,best=-Infinity;
  for(const i of indices){
    if(tissue.getX(i)<.95||uv.getX(i)<.65||Math.abs(uv.getY(i)-.5)>.41)continue;
    mesh.getVertexPosition(i,probe).applyMatrix4(mesh.matrixWorld).sub(tip);
    const score=-sign*probe.x+.58*probe.y+.42*probe.z;
    if(score>best){best=score;index=i;}
  }
  if(index<0)throw new Error('Missing petal grip on '+silk.name);
  return {index,point:new T.Vector3(),silk};
}

function bites(flower,n){
  const periods=[2,3].filter(period=>n%period===0);
  const pieces=crownPieces(flower,periods);
  openFlower(flower.mesh.morphTargetInfluences,.54);
  const lips={};
  periods.forEach((period,i)=>{lips[period]=grip(flower,pieces[i],period);});
  openFlower(flower.mesh.morphTargetInfluences,1);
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
  const early={n:6,at:0,lips:bites(sixth,6)};
  const broken=scraps(seven,[early]);
  const sites=[];
  for(let n=1;n<=13;n++){
    const flower=library.specimen(thirteen,38,n===1?'First year':'Sieve '+n);
    const empty=[4,6,8,9,10,12].includes(n) ? library.specimen(thirteen,38,'Empty '+n) : null;
    const [x,y,z]=local(flower.start.position.toArray());
    sites.push({n,x,y:y+.49,z,flower,empty,lips:empty?bites(flower,n):null});
  }
  const meals=sites.filter(p=>p.empty);
  const fallen=scraps(thirteen,meals);
  return {stalks,eaten,seven,thirteen,sixth,preserved,early,broken,sites,meals,fallen};
}

// The stem end is a Blender landmark. Use its bent position both for the
// approaching jaws and the detached petals as they enter the current.
function followCrown(meal,flower,time){
  const {mesh,tip}=flower;
  const age=time-meal.at;
  const tug=ease(-.15,0,age);
  mesh.rotateZ((meal.n%2===1?-1:1)*.037*tug);
  mesh.localToWorld(tip.fromArray(flower.localTip));
  const {x,y,z}=tip;
  meal.x=x-bed[0];
  meal.y=y-bed[1];
  meal.z=z-bed[2];
  for(const lip of Object.values(meal.lips)){
    const {index,point,silk}=lip;
    silk.visible=false;
    [silk.morphTargetInfluences[0],silk.morphTargetInfluences[1]]=mesh.morphTargetInfluences;
    silk.quaternion.copy(mesh.quaternion);
    silk.scale.copy(mesh.scale);
    mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
  }
}

// The pose pass restores the stem on every seek before this impulse.
function recoil(stem,age,sign){
  if(age>=0)stem.rotateZ(sign*.037*Math.exp(-5*age)*Math.cos(14*age));
}

function calendar(rows,passes,camera,frame){
  const {time,seconds:t,cues}=frame;
  for(const stalk of rows.stalks)stalk.visible=true;
  rows.eaten.visible=time>=cues.eat;
  rows.sixth.mesh.visible=!rows.eaten.visible;
  rows.sixth.pose(t,opening(t-.57,2.25,T.MathUtils.smoothstep),0,1.-.46*ease(cues.eat-.115,cues.eat,time));
  const seventh=opening(time-cues.seventh+.17,1.98,T.MathUtils.smoothstep);
  rows.preserved.pose(t,seventh,seventh.amount*.22);
  rows.early.at=cues.eat;
  followCrown(rows.early,rows.sixth,time);
  recoil(rows.eaten,time-cues.eat,1);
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
    [0,[-1.02,1.66,5.72],[-.18,0.18,.035],35.1,.43,.005],
    [3.3,[-.19,1.17,5.34],[.135,0.136,-.013],34.86,.49,-.005],
    [5.4,[.26,.996,5.11],[.29,0.148,-.036],34.45,.54,-.008,5.12],
    [7.75,[.772,.94,4.62],[.55,0.115,-.014],34.9,.52,-.007,4.34],
    [9.77,[1.74,.98,3.59],[1.49,0.227,.039],35.5,.43,-.005,3.35],
    [frame.duration,[2.22,1.05,2.85],[1.94,0.342,.126],34.5,.421,.004,2.626]
  ]);
  return {x:mix(-2.32,2.08,ease(-.29,8.53,t)),power:128+161*seventh.amount,width:.158};
}

function sieve(rows,passes,camera,frame){
  const {time,seconds:t,cues}=frame;
  const safe=ease(cues.left-.41,cues.left+.34,time);
  for(const stalk of rows.stalks)stalk.visible=false;
  rows.meals.forEach((p,i)=>{
    p.at=cues.left-2.86+.426*i;
    p.comes=p.at-.32;
    p.leaves=p.at+.058;
  });
  for(const site of rows.sites){
    const {n,flower,empty,at}=site;
    const light=empty||n===1 ? 0 : safe*(1.+.14*Math.sin(n+t));
    // A small ripple along the bed, fully open before the first fish arrives.
    const delay=.033*(n-2)+.11*Math.sin(n*2.4);
    const bloom=opening(t-delay+.48,1.87,T.MathUtils.smoothstep);
    flower.pose(t,bloom,light,empty ? 1.-.46*ease(at-.115,at,time) : 1);
    // Echo the gold underlines without washing the white petals in cyan.
    if(light>0)flower.mesh.material.emissive.setRGB(.092*light,.068*light,.031*light);
    if(!empty)continue;
    followCrown(site,flower,time);
    empty.pose(t);
    empty.mesh.visible=time>=at;
    recoil(empty.mesh,time-at,n%2===1?-1:1);
    flower.mesh.visible=!empty.mesh.visible;
  }
  for(const [period,pass] of passes)pass({time,crowded:true,sites:rows.meals.filter(p=>p.n%period===0)});
  rows.fallen(time);
  travel(camera,t,[
    [0,[-1.02,1.93,7.86],[-.093,0.204,.13],37.3,.63,.005],
    [2.2,[-.44,1.57,7.58],[.003,0.204,.174],37.6,.69,-.005],
    [5.25,[.111,1.18,7.53],[.08,0.205,.18],37.7,.67,-.007],
    [frame.duration,[.606,1.32,7.48],[.047,0.204,.23],38.7,.63,.001]
  ],[-.44,.68,.54]);
  // Follow the feeding pass, then settle the canopy shaft on eleven.
  const copper=rows.sites.find(site=>site.n===11);
  const x=mix(-2.4,copper.x-.14,ease(frame.from,cues.left+1.12,time));
  return {x,power:145+54*safe,width:.33};
}

export function years(set,library){
  sculptForebank(set.root.getObjectByName('Garden | Sand'));
  const rows=fixedRows(set.root,library);
  const marks=yearMarks(set.root,rows);
  const ground=gardenBed(set.root);
  for(const stalk of rows.stalks)ground.plant(stalk,{moving:true});
  const tide=understory(set.root,rows.stalks);
  const passes=[[2,shoal(set.root,'Cold flank',2)],[3,shoal(set.root,'Honey flank',3)]];
  const slit=set.lamps.find(l=>l.name.includes('Gap in the canopy'));
  const fill=set.lamps.find(l=>l.name.includes('Bounce off sand'));
  // Both rows share the same low reflection behind the petals.
  slit.color.setRGB(1,.565,.205);
  fill.position.fromArray(world([-3.3,1.86,-3.22]));
  fill.target.position.fromArray(world([-.49,.76,0]));
  fill.color.setRGB(1,.62,.275);
  fill.intensity=60;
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

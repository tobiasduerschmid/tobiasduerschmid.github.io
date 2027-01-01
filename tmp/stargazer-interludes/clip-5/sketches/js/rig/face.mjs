import {cheeks} from './sophia-cheeks.mjs';
// The personal MetaHuman rig. Sophia uses it by default and keeps her calibrated marks.
// It gives back what face() gives back, so everything that reads the posed skin (lids, lashes, hair roots, shadows) goes on as before.
import * as T from '/three/three.module.js';
import {defaultLibrary} from '../crew/library.mjs';
import {vertexNormals} from '../crew/normals.mjs';
import {Rig} from './rig.mjs';
import {blinkContact} from './sophia-contact.mjs';
import {corners} from './sophia-corners.mjs';
import {lipPressure} from './sophia-pressure.mjs';
import {expression} from './sophia-expression.mjs';
import {actingDelta} from './sophia-retarget.mjs';
import {translated} from './marks.mjs';
export {wrinkled} from './wrinkles.mjs';

const address=()=>new URLSearchParams(globalThis.location?.search??'');
// The lab also uses rig={...} for the lights. It can accompany either face.
export function wantsOwnRig(key,options=address()){
  const choice=options.getAll('rig').find(value=>value==='own'||value==='shared');
  return choice?choice==='own':key==='sophia';
}
const ROUND=4;
const deg=180/Math.PI,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));

let people;
/** The rig of one person, or null where none was compiled yet (that person stays on the shared rig). */
export async function ownRig(key,assets=defaultLibrary){
  if(!wantsOwnRig(key))return null;
  people??=fetch(assets.face('rig/people.json')).then(answer=>answer.json());
  if(!(await people).includes(key))return null;
  const [meta,buffer]=await Promise.all([fetch(assets.face('rig/'+key+'.json')).then(answer=>answer.json()),fetch(assets.face('rig/'+key+'.bin')).then(answer=>answer.arrayBuffer())]);
  return new Rig(meta,buffer);
}

/** The lines as controls beside the lines as shapes (tools/sets/rig/speech.py): what a take holds is what its reader interpolates. */
export async function spoken(takes,assets=defaultLibrary){
  const options=address();
  const selected=takes.filter(take=>wantsOwnRig(take.speaker?.toLowerCase(),options));
  if(!selected.length)return takes;
  const lines=await (await fetch(assets.face('rig/speech.json'))).json();
  for(const take of selected)Object.assign(take.channels,lines[take.n]);
  return takes;
}

// `&c.browRaiseInL=.6`: single controls from the address, for the lab.
const asked=()=>Object.fromEntries([...address()].filter(([name])=>name.startsWith('c.')).map(([name,v])=>[name.slice(2),Number(v)]));

export function drive(head,meta,buf,rig){
  const geo=head.mesh.geometry,{position,rest}=geo.attributes,count=rest.count;
  const sophia=meta.name==='SophiaKo'&&meta.sinceHair;
  const pressing=sophia?lipPressure(meta,buf,geo.attributes):null;
  const closure=sophia?blinkContact(meta,buf,geo.attributes):null;
  const smileRise=sophia?cheeks(meta,geo.attributes):null;
  const muscle=sophia?corners(meta,geo.attributes):null;
  const motion=sophia?actingDelta(meta,head,rig):null;
  const from=100,b=rig.block,names=rig.meta.joints,index=name=>names.indexOf(name);
  if(count!==rig.points)throw Error('The rig of '+rig.meta.key+' has other points than her head');
  // The film's own shape stands on the rig: whatever the shape layer changed since the DNA was made goes along as an offset in the bind pose.
  const home=Float32Array.from(rest.array,x=>from*x);
  // The small parts (tear line, shell, corner of the eye, lash cards, saliva) have no place in the film's head. They go where the skin round them went.
  const drawn=meta.teeth[1],small=[];
  for(const [name,[first,n]] of Object.entries(rig.meta.meshes))if(first>=drawn&&!/^eye(Left|Right)_/.test(name))for(let i=first;i<first+n;i++)small.push(i);
  const near=[];
  for(let i=0;i<meta.teeth[0];i++)if(b.position[3*i+2]>4)near.push(i);
  for(const i of small){
    const at=[0,1,2].map(e=>b.position[3*i+e]),move=[0,0,0];let sum=1e-6;
    for(const k of near){
      const d=(b.position[3*k]-at[0])**2+(b.position[3*k+1]-at[1])**2+(b.position[3*k+2]-at[2])**2;
      if(d>.36)continue;
      const w=(1-d/.36)**2/(d+.0025);sum+=w;
      for(let e=0;e<3;e++)move[e]+=w*(home[3*k+e]-b.position[3*k+e]);
    }
    for(let e=0;e<3;e++)home[3*i+e]=at[e]+move[e]/sum;
  }
  rig.seat(home);
  // Shut lids are Epic's own: as they close, the lids and the fold over them give back what the shape layer changed since the DNA was made
  // (nothing, once the DNA is made from the shape as it is). Full within 17 mm of the globe's centre, none beyond 25 mm.
  const seam=[];
  for(const i of [...Array(meta.teeth[0]).keys(),...small]){
    const far=Math.min(...meta.eyes.map(c=>Math.hypot(...c.map((v,e)=>home[3*i+e]/from-v)))),share=1-T.MathUtils.smoothstep(far,.017,.025);
    const move=[0,1,2].map(e=>share*(b.position[3*i+e]-home[3*i+e]));
    if(Math.hypot(...move)>1e-4)seam.push([3*i,...move]);
  }
  // Which of the film's four frames (trunk, two necks, skull) carries each joint.
  const part={neck_01:1,neck_02:2,head:3},parent=b['joint.parent'],owner=new Uint8Array(names.length);
  names.forEach((name,j)=>{owner[j]=part[name]??(parent[j]===j?0:owner[parent[j]]);});
  const axes=['neck_01','neck_02','head'].map(name=>{const j=index(name);return new T.Quaternion(...rig.bind.q.slice(4*j,4*j+4)).normalize();});
  // Each globe: its joint, and the degrees that one full look control turns it by.
  const eyes=['R','L'].map(side=>({side,joint:index(`FACIAL_${side}_EyeParallel`)}));   // meta.eyes[0] is the person's right eye
  const raw=new Float64Array(rig.meta.controls.length),number=name=>rig.number.get(name);
  const control=name=>raw[number(name)]??0;
  const aim=eye=>{const o=12*eye.joint,m=rig.matrices;return [Math.atan2(m[o+2],m[o+10])*deg,-Math.asin(clamp(m[o+6],-1,1))*deg];};
  for(const eye of eyes){
    eye.reach={};
    for(const way of ['Left','Right','Up','Down']){
      rig.evaluate(rig.read({['eyeLook'+way+eye.side]:1},raw)).pose(null);
      eye.reach[way]=Math.abs(aim(eye)[way==='Left'||way==='Right'?0:1]);
      eye[way]=number('eyeLook'+way+eye.side);
    }
  }
  const look=(eye,yaw,nod)=>{
    raw[eye.Left]=Math.max(0,yaw)/eye.reach.Left;raw[eye.Right]=Math.max(0,-yaw)/eye.reach.Right;
    raw[eye.Down]=Math.max(0,nod)/eye.reach.Down;raw[eye.Up]=Math.max(0,-nod)/eye.reach.Up;
  };

  // Sophia's wet margin is on the posed eyelid and globe. The separate
  // tear strip from the original head would add a second, detached line.
  const parts=Object.fromEntries(((sophia||address().get('eyeparts')==='0')?[]:rig.meta.parts??[]).map(name=>{
    const point=b[`part.${name}.point`],own=new T.BufferGeometry(),place=new T.BufferAttribute(new Float32Array(3*point.length),3).setUsage(T.DynamicDrawUsage);
    own.setAttribute('position',place);own.setAttribute('uv',new T.BufferAttribute(b[`part.${name}.uv`].slice(),2));
    own.setAttribute('normal',new T.BufferAttribute(new Float32Array(3*point.length),3).setUsage(T.DynamicDrawUsage));
    own.setAttribute('rest',new T.BufferAttribute(Float32Array.from({length:3*point.length},(_,k)=>home[3*point[k/3|0]+k%3]/from),3));
    own.setIndex([...b[`part.${name}.index`]]);
    const mesh=new T.Mesh(own);
    mesh.name=meta.name+' • '+name;mesh.frustumCulled=false;
    return [name,{mesh,point,pose(){
      for(let k=0;k<point.length;k++)for(let e=0;e<3;e++)place.array[3*k+e]=posed[3*point[k]+e]/from;
      place.needsUpdate=true;vertexNormals(own);
    }}];
  }));
  // How the lashes at a point of the lid's rim have turned from rest, in the skull's axes: the turn of the line from root to tip of Epic's own
  // lash card there. Cards bend a little with the lid, so the line is posed at both ends instead of reading one joint.
  const [lashFirst,lashes]=rig.meta.meshes.eyelashes_lod0_mesh,cards=new Map(),cardOf=new Map(),spin=new T.Quaternion(),basis=new T.Matrix4();
  const lineAtRest=new T.Vector3(),line=new T.Vector3(),end=new T.Vector3();
  let still=null;
  const apart=(i,k)=>Math.hypot(home[3*i]-home[3*k],home[3*i+1]-home[3*k+1],home[3*i+2]-home[3*k+2]);
  function findCards(){
    const link=Array.from({length:lashes},(_,i)=>i),top=i=>link[i]===i?i:link[i]=top(link[i]),index=b['part.eyelashes.index'],point=b['part.eyelashes.point'];
    for(let k=0;k<index.length;k+=3)for(let e=1;e<3;e++)link[top(point[index[k+e]]-lashFirst)]=top(point[index[k]]-lashFirst);
    for(let i=0;i<lashes;i++){const t=top(i);if(!cards.has(t))cards.set(t,[]);cards.get(t).push(lashFirst+i);}
  }
  const carriedPoint=(i,out,transforms=still)=>{
    const first=b['skin.start'],x=home[3*i],y=home[3*i+1],z=home[3*i+2];
    out.set(0,0,0);
    for(let k=first[i];k<first[i+1];k++){const o=12*b['skin.joint'][k],w=b['skin.weight'][k];
      out.x+=w*(transforms[o]*x+transforms[o+1]*y+transforms[o+2]*z+transforms[o+3]);out.y+=w*(transforms[o+4]*x+transforms[o+5]*y+transforms[o+6]*z+transforms[o+7]);out.z+=w*(transforms[o+8]*x+transforms[o+9]*y+transforms[o+10]*z+transforms[o+11]);}
    return out;
  };
  function turnOf(point,target){
    if(!cards.size)findCards();
    if(!cardOf.has(point)){
      let best=Infinity,found=null;
      for(const card of cards.values()){
        let near=card[0],tip=card[0];
        for(const i of card)if(apart(i,point)<apart(near,point))near=i;
        for(const i of card)if(apart(i,near)>apart(tip,near))tip=i;
        const d=apart(near,point);
        if(d<best){best=d;found=[near,tip];}
      }
      cardOf.set(point,found);
    }
    const [near,tip]=cardOf.get(point);
    for(let e=0;e<3;e++)lineAtRest.setComponent(e,home[3*tip+e]-home[3*near+e]);
    if(motion)carriedPoint(tip,lineAtRest,motion.baseCards).sub(carriedPoint(near,end,motion.baseCards));
    carriedPoint(tip,line).sub(carriedPoint(near,end));
    spin.setFromUnitVectors(lineAtRest.normalize(),line.normalize());
    return target.setFromMatrix4(basis.makeRotationFromQuaternion(spin));
  }
  const lab=asked(),steps=[new T.Matrix4(),new T.Matrix4(),new T.Matrix4()],turn=new T.Quaternion(),local=new T.Quaternion();
  const posed=new Float32Array(3*count),frame=new T.Matrix4(),together=['mouthLipsTogetherU','mouthLipsTogetherD'].flatMap(n=>[number(n+'L'),number(n+'R')]);
  const rested=new Float32Array(3*count),values={};
  function read(pose,frames,base){
    for(const name in values)delete values[name];
    translated(pose,values);
    if(sophia)expression(pose,values);
    if(!base)for(const [name,v] of Object.entries(lab))values[name]=(values[name]??0)+v;
    rig.read(values,raw);
    for(let i=0;i<rig.neckControl;i++)raw[i]=clamp(raw[i]);
    const seal=clamp(pose.lipSeal??0);
    if(seal)for(const i of together)raw[i]=Math.max(raw[i],seal);
    // Preserve Sophia's own funnel on W, UW, OW. The shared opening
    // needs the full additional pull, which would close hers entirely.
    const round=(sophia?.32:1)*clamp(pose.lipRound??0)*clamp(ROUND*raw[number('jawOpen')]);
    if(round)for(const i of together)raw[i]=Math.max(raw[i],round);
    const bite=clamp(pose.lipBite??0);
    if(bite)for(const [name,goal] of [['mouthLowerLipBite',.41],['mouthUpperLipRaise',.2]])for(const side of 'LR'){const i=number(name+side);raw[i]=Math.max(raw[i],goal*bite);}
    const blink=clamp(pose.blink??0);
    for(const side of 'LR'){
      const i=number('eyeBlink'+side);
      const closed=Math.max(raw[i],blink);
      raw[i]=closed;
      if(!sophia||!closed)continue;
      // A blink releases the muscles opening the eye, including any
      // contribution from the spoken phrase or the held expression.
      const release=T.MathUtils.smoothstep(closed,.05,0.86);
      for(const name of ['eyeWiden','eyeUpperLidUp','eyeLowerLidDown']){
        raw[number(name+side)]*=1.-release;
      }
      const lower=number('eyeLowerLidUp'+side);
      const settle=T.MathUtils.smoothstep(closed,.48,1.);
      const effort=Math.max(0.,1.-8.*raw[number('eyeRelax'+side)]);
      // The right lower lid reaches its opposing margin later on
      // this fit. Keep the lift small where relaxation has done it.
      const rise=side==='R'?0.117:0.023;
      raw[lower]=Math.max(raw[lower],rise*settle*effort);
    }
    // The neck turns as the film turns it; its correctives read the turn of each bone in the bone's own axes.
    for(let k=0;k<3;k++){
      turn.setFromRotationMatrix(steps[k].copy(frames[k]).invert().multiply(frames[k+1]));
      local.copy(axes[k]).invert().multiply(turn).multiply(axes[k]);
      raw[rig.neckControl+4*k]=local.x;raw[rig.neckControl+4*k+1]=local.y;raw[rig.neckControl+4*k+2]=local.z;raw[rig.neckControl+4*k+3]=local.w;
    }
  }
  function gaze(pose){
    const goals=eyes.map((_,k)=>{const sign=k?-1:1;return [(pose.eyeYaw??0)+sign*(pose.convergence??1.32),(pose.eyeNod??0)+sign*(pose.slant??0)];});
    const now=goals.map(g=>[...g]);
    // The tables are nearly straight; two corrections bring the globe within a hundredth of a degree.
    for(let round=0;round<3;round++){
      eyes.forEach((eye,k)=>look(eye,...now[k]));
      rig.evaluate(raw).pose(null);
      if(round<2)eyes.forEach((eye,k)=>{const [yaw,nod]=aim(eye);now[k][0]+=goals[k][0]-yaw;now[k][1]+=goals[k][1]-nod;});
    }
  }
  function solve(pose,frames,target,base=false){
    read(pose,frames,base);
    gaze(pose);
    rig.rest.set(home);
    const shut=Math.max(raw[number('eyeBlinkL')],raw[number('eyeBlinkR')]);
    if(shut)for(const [i,x,y,z] of seam){rig.rest[i]+=shut*x;rig.rest[i+1]+=shut*y;rig.rest[i+2]+=shut*z;}
    // The film's eye frames are where the rig's globes are now: the eye's shading and the lids' shadow on it read them.
    if(!motion)eyes.forEach((eye,k)=>{
      const o=12*eye.joint,m=rig.matrices;
      frame.set(m[o],m[o+1],m[o+2],m[o+3]/from,m[o+4],m[o+5],m[o+6],m[o+7]/from,m[o+8],m[o+9],m[o+10],m[o+11]/from,0,0,0,1);
      frames[4+k].multiplyMatrices(frames[3],frame);
    });
    // The neck and the trunk over the face's own joints, each joint with the bone it hangs on.
    const m=rig.matrices;
    (still??=new Float32Array(m.length)).set(m);
    for(let j=0;j<names.length;j++){
      const f=frames[owner[j]].elements,o=12*j;
      for(let c=0;c<4;c++){
        const x=m[o+c],y=m[o+4+c],z=m[o+8+c],w=c===3?from:0;
        m[o+c]=f[0]*x+f[4]*y+f[8]*z+f[12]*w;m[o+4+c]=f[1]*x+f[5]*y+f[9]*z+f[13]*w;m[o+8+c]=f[2]*x+f[6]*y+f[10]*z+f[14]*w;
      }
    }
    rig.surface(target);
    return still;
  }
  head.update=(pose,frames)=>{
    motion?.prepare(pose,frames,solve);
    solve(pose,frames,posed);
    const out=position.array;
    const action=motion?.transfer(pose,posed);
    if(!motion){
      for(let i=0;i<out.length;i++)out[i]=posed[i]/from;
    }else if(action.activity){
      smileRise(frames[3].elements,control,action.activity);
      pressing(pose,frames[3],action.activity);
      action.corners=muscle(frames[3].elements,control,action.activity);
    }
    closure?.(frames[3].elements,pose.blink);
    position.needsUpdate=true;
    if(!sophia&&pose.shoulders){
      for(let i=0;i<out.length;i++)rested[i]=rig.shaped[i]/from;
      pose.shoulders(position,rested);
    }
    for(const name in parts)if(parts[name].mesh.parent)parts[name].pose();
    head.finish(pose,frames,action);
    return action;
  };
  Object.assign(head,{rig,turnOf},Object.keys(parts).length?{parts}:{});
  return head;
}

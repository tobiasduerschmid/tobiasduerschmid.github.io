// Two evaluations at identical fitted marks, gaze, neck and shoulder pose.
// Carry only the change due to the personal performance onto the fitted
// head. The eye globe remains in the camera-independent anatomical frame.
import {ease} from '../crew/acting.mjs';

function referencePose(pose){
  const base={...pose,controls:undefined,blink:0,lipRound:0,lipSeal:0,lipBite:0};
  for(const name in base)if(name.startsWith('voice')||name.startsWith('answer:'))delete base[name];
  return base;
}

function aroundEyes(meta,rest){
  const crease=new Float32Array(meta.teeth[1]);
  for(let i=0;i<crease.length;i++){
    const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i);
    const c=meta.eyes[x>0?1:0];
    const radius=1000*Math.hypot(x-c[0],y-c[1],z-c[2]);
    crease[i]=1.-ease(17,26,radius);
  }
  return crease;
}

function pressure(pose){
  const c=pose.controls??{};
  let total=0;
  for(const name in pose)if(name.startsWith('voice:'))total+=Math.abs(pose[name]);
  for(const name in c)total+=Math.abs(c[name]);
  const contact=Math.max(pose.lipSeal??0,pose.lipRound??0,pose.lipBite??0);
  const open=1.-ease(0,.97,pose.blink??0);
  const side=s=>open*ease(.01,.40,.91*(c['mouthCornerPull'+s]??0)+
    .81*(c['eyeCheekRaise'+s]??0)+.18*(c['eyeWiden'+s]??0));
  return {activity:ease(0,.28,total+contact),lids:[side('R'),side('L')]};
}

export function actingDelta(meta,head,rig){
  const {position,rest}=head.mesh.geometry.attributes;
  const crease=aroundEyes(meta,rest);
  const baseSurface=new Float32Array(position.array.length);
  const baseMaps=new Float32Array(rig.maps.length);
  const baseCards=new Float32Array(rig.matrices.length);

  function prepare(pose,frames,solve){
    const base=referencePose(pose);
    head.sculpt(base,frames);
    baseCards.set(solve(base,frames,baseSurface,true));
    baseMaps.set(rig.maps);
  }

  function transfer(pose,posed){
    // Return the tight skin immediately around each eye to the native
    // solve as the lids close. The rig already seals against its cornea.
    const out=position.array;
    const blink=ease(.02,.88,pose.blink??0);
    const c=pose.controls??{};
    const eyes=s=>ease(0,.39,(c['eyeCheekRaise'+s]??0)+(c['eyeWiden'+s]??0)+.4*(c['browRaiseIn'+s]??0));
    const gather=blink+(1.-blink)*.43*(eyes('L')+eyes('R'));
    for(let i=0;i<crease.length;i++){
      const carry=1.-gather*crease[i];
      for(let k=3*i;k<3*i+3;k++){
        out[k]=posed[k]/100+carry*(out[k]-baseSurface[k]/100);
      }
    }
    // Subtract motion-map weights before looking up the paired changes
    // in colour and relief. The rest skin is already in the portrait.
    for(let i=0;i<rig.maps.length;i++)rig.maps[i]=Math.max(0,rig.maps[i]-baseMaps[i]);
    return pressure(pose);
  }
  return {prepare,transfer,baseCards};
}

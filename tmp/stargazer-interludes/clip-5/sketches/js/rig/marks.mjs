// The film's own marks (crew/acting.mjs) in the words of a MetaHuman: which raw controls one mark at 1 stands for.
// The eight muscles are the sums the old shapes were made from (tools/sets/faces/performance_bank.py, ACTIONS). The lids and the few old
// mouth shapes were fitted to the old shapes' own movement on Sophia (notes/rig.md, "Marks").
export const muscles={
  lift:{mouthCornerPull:.58,mouthSharpCornerPull:.14,mouthDimple:.12,eyeCheekRaise:.28,noseNasolabialDeepen:.21},
  sink:{mouthCornerDepress:.69,jawChinRaiseD:.17},
  worry:{browRaiseIn:.76,browDown:.13},
  question:{browRaiseOuter:.83,browLateral:.11},
  knit:{browDown:.69,eyeSquintInner:.25},
  breathe:{noseNostrilDilate:.47,noseNasolabialDeepen:.06},
  resolve:{mouthLipsPress:.43,mouthDimple:.12,jawChinRaiseD:.36},
  cheek:{eyeCheekRaise:.76,noseNasolabialDeepen:.46,noseWrinkle:.10}
};
const even={
  wide:{eyeWiden:.30},
  squint:{eyeLowerLidUp:.62,eyeRelax:.15},
  chinRaise:{jawChinCompress:.5,jawChinRaiseD:.08},
  openTop:{mouthUpperLipRaise:.35},
  openBase:{mouthLowerLipDepress:.37}
};
const single={jaw:{jawOpen:.55}};

/** POSE as the film acts it, OUT the raw controls by name (added up, not clipped). */
export function translated(pose,out={}){
  const add=(name,v)=>{out[name]=(out[name]??0)+v;};
  for(const side of ['L','R']){
    for(const [mark,controls] of Object.entries(muscles)){
      const v=pose[mark+side]??0;
      if(v)for(const [name,share] of Object.entries(controls))add(name+side,v*share);
    }
    for(const [mark,controls] of Object.entries(even)){
      const v=pose[mark]??0;
      if(v)for(const [name,share] of Object.entries(controls))add(name+side,v*share);
    }
  }
  for(const [mark,controls] of Object.entries(single)){
    const v=pose[mark]??0;
    if(v)for(const [name,share] of Object.entries(controls))add(name,v*share);
  }
  for(const name in pose)if(name.startsWith('voice:'))add(name.slice(6),pose[name]);
  if(pose.controls)for(const [name,v] of Object.entries(pose.controls))add(name,v);
  return out;
}

// Named combinations of a MetaHuman's raw controls: for proofs, for side-by-side pictures and as a start for a performance.
// A name without L or R at its end stands for both sides (both()).
const paired=new Set(['browDown','browLateral','browRaiseIn','browRaiseOuter','eyeBlink','eyeLidPress','eyeWiden','eyeSquintInner','eyeCheekRaise','eyeFaceScrunch','eyeUpperLidUp','eyeRelax','eyeLowerLidUp','eyeLowerLidDown',
  'noseWrinkle','noseWrinkleUpper','noseNostrilDepress','noseNostrilDilate','noseNostrilCompress','noseNasolabialDeepen','mouthCheekSuck','mouthCheekBlow','mouthLipsBlow','mouthUpperLipRaise','mouthLowerLipDepress','mouthCornerPull','mouthStretch',
  'mouthDimple','mouthCornerDepress','mouthPressU','mouthPressD','mouthLipsPurseU','mouthLipsPurseD','mouthLipsTowardsU','mouthLipsTowardsD','mouthFunnelU','mouthFunnelD','mouthLipsTogetherU','mouthLipsTogetherD','mouthLowerLipBite','mouthLipsTightenU','mouthLipsTightenD',
  'mouthLipsPress','mouthSharpCornerPull','mouthUpperLipRollIn','mouthLowerLipRollIn','jawChinRaiseD','jawChinRaiseU','jawClench','neckStretch','neckMastoidContract']);
export function both(values){
  const out={};
  for(const [name,v] of Object.entries(values))if(paired.has(name)){out[name+'L']=v;out[name+'R']=v;}else out[name]=v;
  return out;
}
export const expressions=Object.fromEntries(Object.entries({
  smile:{mouthCornerPull:.7,mouthSharpCornerPull:.25,mouthDimple:.2,eyeCheekRaise:.45,noseNasolabialDeepen:.25},
  laugh:{mouthCornerPull:.95,mouthSharpCornerPull:.35,mouthUpperLipRaise:.35,mouthStretch:.2,eyeCheekRaise:.8,eyeSquintInner:.4,noseNasolabialDeepen:.4,jawOpen:.4},
  frown:{browDown:.9,browLateral:.7,eyeSquintInner:.4},
  'raised brows':{browRaiseIn:.9,browRaiseOuter:.9,eyeWiden:.35},
  'shut lids':{eyeBlink:1},
  'open jaw':{jawOpen:.7},
  sadness:{browRaiseIn:.85,browLateral:.45,browDown:.15,mouthCornerDepress:.6,jawChinRaiseD:.45,eyeCheekRaise:.15},
  fear:{browRaiseIn:.9,browRaiseOuter:.6,browLateral:.7,eyeWiden:.8,mouthStretch:.6,jawOpen:.2},
  anger:{browDown:1,browLateral:.8,eyeSquintInner:.6,eyeWiden:.2,noseWrinkle:.25,mouthLipsPress:.7,mouthLipsTightenU:.4,mouthLipsTightenD:.4},
  disgust:{noseWrinkle:.9,noseWrinkleUpper:.5,mouthUpperLipRaise:.7,browDown:.4,eyeCheekRaise:.4,noseNasolabialDeepen:.5},
  surprise:{browRaiseIn:1,browRaiseOuter:1,eyeWiden:.8,eyeUpperLidUp:.4,jawOpen:.45},
  'wet eyes, tight chin':{browRaiseIn:.6,browLateral:.3,eyeSquintInner:.3,eyeCheekRaise:.2,mouthLipsPress:.4,jawChinRaiseD:.7,jawChinRaiseU:.4,mouthCornerDepress:.3},
  'pursed lips':{mouthLipsPurseU:.9,mouthLipsPurseD:.9,jawOpen:.1},
  'oh':{mouthFunnelU:.6,mouthFunnelD:.6,mouthLipsPurseU:.4,mouthLipsPurseD:.4,jawOpen:.4},
  'ee':{mouthStretch:.6,mouthCornerPull:.3,mouthUpperLipRaise:.2,mouthLowerLipDepress:.4,jawOpen:.12},
  'lips shut over an open jaw':{jawOpen:.35,mouthLipsTogetherU:1,mouthLipsTogetherD:1},
  'bitten lip':{mouthLowerLipBite:.7,mouthUpperLipRaise:.3,jawOpen:.1,browRaiseIn:.3},
  'laugh with shut eyes':{eyeBlink:1,mouthCornerPull:.9,eyeCheekRaise:.9,mouthUpperLipRaise:.3,jawOpen:.35,noseWrinkle:.2},
  'one side smiles':{mouthCornerPullL:.8,eyeCheekRaiseL:.4,noseNasolabialDeepenL:.3,browRaiseOuterR:.6},
  'looks up, afraid':{eyeLookUpL:.7,eyeLookUpR:.7,browRaiseIn:.8,eyeWiden:.5,mouthStretch:.3,jawOpen:.15},
  'looks down, tired':{eyeLookDownL:.8,eyeLookDownR:.8,eyeBlink:.35,browLateral:.3,mouthCornerDepress:.3},
  'jaw to one side, sneer':{jawLeft:.6,mouthUpperLipRaiseR:.7,noseWrinkleR:.6,browDownR:.6}
}).map(([name,values])=>[name,both(values)]));

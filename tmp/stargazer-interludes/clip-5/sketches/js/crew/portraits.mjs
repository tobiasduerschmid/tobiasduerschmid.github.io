// Rest aperture and line of sight for the two source portraits. Angle in
// degrees around the articulated globe, positive nod downward. The extra
// aperture is part of the neutral performance and fully releases on a blink.
const portraits={
  sophia: {wide:0.573,squint:0.051,front:[-4.506,-4.917,3.343,-.633],turn:[12.744,-10.288,2.163,1.341]},
  mara: {wide:0.468,squint:0.093,front:[-1.357,-5.71,6.046,.568],turn:[8.886,-8.212,2.262,-.923]},
  malik: {wide:0.466,squint:0.089,front:[-3.406,-.778,5.817,.175],turn:[-.401,-1.202,.277,-.858]},
  captain: {wide:0.395,squint:0.093,front:[-4.581,-4.041,6.097,-.486],turn:[6.901,-7.831,.321,-.893]}
};

const relaxed=Object.fromEntries(['lift','sink','knit','worry','question','resolve','breathe','cheek']
  .flatMap(name=>[[name+'L',0],[name+'R',0]]));

// Holding the smile for the frontal portrait recruits the mentalis.
// It relaxes when listening and remains independent of eye direction.
export function restingExpression(key,portrait=''){
  const {wide=0,squint=0}=portraits[key]??{};
  const chinRaise=key==='sophia'?({front:.86,turn:.046}[portrait]??.207):0;
  // At a portrait camera every directed muscle is present at rest, so the lab
  // can set one by name (&knitL=.3) and a face can be checked against its limits.
  return portrait?{...relaxed,wide,squint,chinRaise}:{wide,squint,chinRaise};
}

export function portraitGaze(key,view){
  const [eyeYaw,eyeNod,convergence,slant]=portraits[key][view];
  return {eyeYaw,eyeNod,convergence,slant};
}

// How far each face goes in a calm talk before a feeling turns into strain,
// judged on that face in the lounge's light (film/crew-check/notes/acting.md).
// A muscle follows its marks up to half its ceiling and then bends towards
// it. `brow` is shared by knit and worry on one side. `lids` gives how far
// the aperture may narrow and open from the rest of the portrait.
const limits={
  sophia: {muscles:{lift:.27,cheek:.3,question:.36,sink:.16,resolve:.24,breathe:.3},brow:.28,lids:{wide:[.15,.16],squint:[.05,.08]}},
  mara:   {muscles:{lift:.3,cheek:.28,question:.4,sink:.14,resolve:.24,breathe:.3},brow:.3,lids:{wide:[.15,.12],squint:[.06,.08]}},
  malik:  {muscles:{lift:.3,cheek:.26,question:.4,sink:.14,resolve:.22,breathe:.3},brow:.28,lids:{wide:[.12,.16],squint:[.06,.07]}},
  captain:{muscles:{lift:.24,cheek:.24,question:.32,sink:.12,resolve:.26,breathe:.3},brow:.18,lids:{wide:[.06,.12],squint:[.07,.03]}}
};
export const faceLimits=key=>limits[key];

// The turn paintings show some rotation between the head and torso.
// The lens and calibrated skull stay fixed while the shoulders settle.
const portraitTurns={
  captain:{yaw:-13.9,nod:2.1,lean:-5.7},
  malik:{yaw:-2.6,nod:-1,lean:-5.4},
  mara:{yaw:.2,nod:-2.4,lean:-7.2},
  sophia:{yaw:-4.2,nod:-2.5,lean:-3.7}
};

export function portraitStance(key,view){
  return view==='turn'?{...portraitTurns[key]}:{};
}

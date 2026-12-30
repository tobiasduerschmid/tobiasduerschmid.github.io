// Rest aperture and line of sight for the two source portraits. Angle in
// degrees around the articulated globe, positive nod downward. The extra
// aperture is part of the neutral performance and fully releases on a blink.
const portraits={
  sophia: {wide:0.573,squint:0.051,front:[-4.506,-4.917,3.343,-.633],turn:[12.744,-10.288,2.163,1.341]},
  mara: {wide:0.468,squint:0.093,front:[-1.357,-5.71,6.046,.568],turn:[8.886,-8.212,2.262,-.923]},
  malik: {wide:0.466,squint:0.089,front:[-3.406,-.778,5.817,.175],turn:[-.401,-1.202,.277,-.858]},
  captain: {wide:0.395,squint:0.093,front:[-4.581,-4.041,6.097,-.486],turn:[6.901,-7.831,.321,-.893]}
};

// Holding the smile for the frontal portrait recruits the mentalis.
// It relaxes when listening and remains independent of eye direction.
export function restingExpression(key,portrait=''){
  const {wide=0,squint=0}=portraits[key]??{};
  const chinRaise=key==='sophia'?({front:.86,turn:.046}[portrait]??.207):0;
  return {wide,squint,chinRaise};
}

export function portraitGaze(key,view){
  const [eyeYaw,eyeNod,convergence,slant]=portraits[key][view];
  return {eyeYaw,eyeNod,convergence,slant};
}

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

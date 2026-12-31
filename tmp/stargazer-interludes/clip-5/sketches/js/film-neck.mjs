// How a neck brings a face into the picture when we swim behind somebody. `toward` in js/pair-face.mjs keeps the crown up along +Y. In the
// ship +Y is the way to the lens and up in the picture is +Z, where the noses point, so that would show us upside-down faces.
// Here the head turns, lifts and leans until the nose points where it should and the crown is as far up in the picture as a neck allows.
import * as T from '/three/three.module.js';

/** As far as it goes to each side: turn, lift (down, up), tilt. The same as NECK in js/pair-face.mjs, with a little to spare. */
const most=[[-.95,.95],[-.72,.8],[-1.2,1.2]];
const {sin,cos,tanh}=Math;

/** A target behind the nape can pass from one side to the other. As it does, let the head come
 *  forward between those two looks. A plain atan2 would jump by an entire revolution there.
 *  Radius is the length of the sight line before projection onto the plane of the turn. */
export function reachableAngle(side,forward,radius=1) {
  const reach=Math.abs(side)/Math.max(.55*radius,1e-6), angle=Math.abs(Math.atan2(side,forward));
  // Round the change from following the target exactly to reaching only part of the way.
  const edge=Math.min(.16,angle,reach);
  if(!edge)return 0;
  const blend=Math.max(0,edge-Math.abs(angle-reach));
  return Math.sign(side)*(Math.min(angle,reach)-blend*blend/(4*edge));
}

/** Where nose and crown of a head point in the axes of the body, turned as breathe() in js/pair-stroke.mjs does it. */
export function pointing([turn,lift,tilt]) {
  const [s,c,p,q,b,a]=[sin(turn),cos(turn),sin(lift),cos(lift),sin(tilt),cos(tilt)];
  const y=p*c;
  return {nose:[a*s-b*y,b*s+a*y,-q*c],crown:[-b*q,a*q,p]};
}

/** The angles for a nose towards NOSE and a crown towards CROWN, both in the axes of the body. */
export function neckFor(nose,crown,upright=.8) {
  const angles=free=>free.map((x,i)=>{const [low,high]=most[i];return x<0?-low*tanh(x/-low):high*tanh(x/high);});
  const score=free=>{
    const now=pointing(angles(free));
    return now.nose.reduce((sum,v,i)=>sum+v*nose[i],0)+upright*now.crown.reduce((sum,v,i)=>sum+v*crown[i],0)
      -.03*free.reduce((sum,x)=>sum+x*x,0);
  };
  // Uphill from a head that looks ahead, always the same way, so that close wishes give close angles.
  let at=[0,0,0];
  for(let k=0;k<90;k++)at=at.map((x,i)=>{
    const [more,less]=[.01,-.01].map(d=>score(at.map((v,j)=>j===i?v+d:v)));
    return x+.12*(more-less)/.02;
  });
  return angles(at);
}

/** Turn, lift and tilt for face() of ONE: the nose along NOSE, a way in the world, and the crown up in the picture, SHARE of it.
 * OPEN: how far the nose comes towards the LENS, which shows both eyes and the mouth. */
export function upright(one,nose,lens,share,open=.4) {
  const inBody=new T.Matrix3().setFromMatrix4(one.root.matrixWorld).invert();
  const way=v=>v.clone().applyMatrix3(inBody).normalize().toArray();
  const place=new T.Vector3().setFromMatrixPosition(one.root.matrixWorld);
  const seen=nose.clone().normalize().addScaledVector(lens.clone().sub(place).normalize(),open);
  const [turn,lift,tilt]=neckFor(way(seen),way(new T.Vector3(0,0,1)));
  return {turn:share*turn,lift:share*lift,tilt:share*tilt};
}

// Two inspectors on the near gantry, watching the ship. One unit is about
// a centimetre, y points down and the deck is y = 0. Everything here is a
// function of the voice clock, so a seek shows the pose that playing shows.
export const deckRail = { y:-90, z:-52, radius:2.3 };

const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const length=a=>Math.hypot(...a);
const unit=a=>{ const n=length(a); return a.map(v=>v/n); };
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const ease=(from,to,t)=>{
  const x=Math.min(1,Math.max(0,(t-from)/(to-from)));
  return x*x*x*(10+x*(6*x-15));
};

// Rotations as three columns: right, down and back in the parent frame.
function turned(yaw,pitch=0,roll=0) {
  const [cy,sy,cp,sp,cr,sr]=[yaw,pitch,roll].flatMap(a=>[Math.cos(a),Math.sin(a)]);
  const right=[cy,0,-sy], back=[sy,0,cy], down=[0,1,0];
  const down1=add(down.map(v=>v*cp),back,sp), back1=add(back.map(v=>v*cp),down,-sp);
  return [add(right.map(v=>v*cr),down1,sr),add(down1.map(v=>v*cr),right,-sr),back1];
}
const place=(frame,origin,p)=>origin.map((v,i)=>v+frame[0][i]*p[0]+frame[1][i]*p[1]+frame[2][i]*p[2]);

// A joint bends towards its pole. An outstretched limb stops just short of
// straight, because a pressurised sleeve never locks.
function joint(from,to,upper,lower,pole) {
  const reach=add(to,from,-1), span=length(reach);
  const d=Math.min(span,(upper+lower)*.998);
  const axis=unit(reach);
  const along=(d*d+upper*upper-lower*lower)/(2*d);
  const out=Math.sqrt(Math.max(0,upper*upper-along*along));
  const side=unit(add(pole,axis,-dot(pole,axis)));
  return { bend:add(add(from,axis,along),side,out), end:add(from,axis,d) };
}

export const limbs = { thigh:41.6, shin:41.4, upperArm:29, forearm:27 };
const wristInHand=[0,-6.4,12];

// Knuckle, middle joint and tip of each digit in the frame of the hand,
// closed round the rail and stretched out flat. A pressure glove resists a
// single finger, so whoever wears one points with the whole hand. The first
// number counts from the middle of the hand towards the thumb.
const digits=[
  {curled:[[5.2,-4.2,3],[5.4,.6,5.4],[4.6,4.2,2.6]],flat:[[5.2,-4.2,3],[7,-4.9,-1.4],[6.6,-5.2,-6.2]]},
  ...[[4.6,-12.8],[1.55,-14.2],[-1.5,-13.3],[-4.5,-11]].map(([x,tip])=>({
    curled:[[x,-5.2,-1.5],[x,-1.5,-5.6],[x,3.8,-3.6]],
    flat:[[x,-5.4,-1.5],[x,-5.9,(tip-1.5)/2],[x,-5.7,tip]],
  })),
];
// Sleeves of one person: two arms, two legs, then the digits of both hands.
export const sleeveCount=4+2*digits.length;

// Yaw and rise of the line from the gantry to the tug on its way past.
const tugYaw=t=>mix(.82,-.04,Math.min(1,Math.max(0,(t-17.5)/9.5)));

const people=[
  {
    root:[-6,-29], size:1, lean:.09, stance:.2, seed:.4, breath:4.4,
    feet:[[-11.5,3,.16],[12,-5,-.3]],
    hands:[-33,21],
    // The left leg carries the first half. After pointing out the tug the
    // weight goes over to the right.
    weight:t=>mix(-1,.75,ease(24.3,26.5,t)),
    point:t=>ease(18.7,20.5,t)-ease(22.6,24.5,t),
    look:t=>{
      const tug=ease(18.2,19,t)-ease(23.6,24.8,t);
      const colleague=ease(26.5,27.7,t)-ease(28.6,29.9,t);
      return [mix(mix(.52,tugYaw(t),tug),-.42,colleague),mix(mix(-.05,-.25,tug),0,colleague)];
    },
  },
  {
    root:[104,-25.5], size:.95, lean:.13, stance:.3, seed:3.1, breath:3.8,
    feet:[[-12,-4,.3],[11.5,4,-.12]],
    hands:[-22,23],
    weight:t=>mix(mix(1,-.7,ease(20.9,23,t)),.35,ease(28,30.2,t)),
    point:()=>0,
    look:t=>{
      const tug=ease(20,21.1,t)-ease(25.3,26.6,t);
      return [mix(.6,tugYaw(t)+.05,tug),mix(-.03,-.23,tug)];
    },
  },
];

// Postural sway never settles and never repeats within the shot.
const sway=(t,seed)=>.5*Math.sin(.83*t+seed)+.31*Math.sin(1.37*t+2.3*seed)+.19*Math.sin(2.21*t+4.1*seed);
// In quicker than out, with a short rest before the next breath.
function breathing(t,{breath,seed}) {
  const phase=t/breath+.05*Math.sin(.41*t+seed)+seed;
  const x=phase-Math.floor(phase);
  return ease(0,.4,x)-ease(.42,.92,x);
}

function person(who,t) {
  const w=who.weight(t), air=breathing(t,who), drift=sway(t,who.seed);
  const [gazeYaw,gazePitch]=who.look(t-.1);
  const stance=turned(who.stance);
  // Hips slide over the loaded leg and drop on the free side.
  const pelvis=place(stance,[0,-94,0],[5.2*w+.7*drift,1.1*Math.abs(w),-1+.5*sway(t+7,who.seed)]);
  const hips=turned(who.stance+.05*w,0,-.075*w);
  const lean=who.lean+.012*sway(t+3,who.seed);
  const twist=mix(who.stance,gazeYaw,.32);
  const torso=turned(twist,lean-.016*air,.062*w+.008*drift);
  const waist=place(hips,pelvis,[0,-13,0]);
  const chest=add(waist,[0,-.9*air,0]);
  const neck=place(torso,chest,[0,-48.5,0]);
  const skull=turned(gazeYaw+.02*sway(t*.7+5,who.seed),gazePitch+.012*sway(t*.8,who.seed+1),.02*w);

  const feet=[],legs=[],arms=[],hands=[],fingers=[];
  [-1,1].forEach((side,i)=>{
    const [x,z,toe]=who.feet[i];
    const ankle=place(stance,[0,-11,0],[x,0,z]);
    const foot=turned(who.stance+toe);
    const hip=place(hips,pelvis,[side*9.4,1,0]);
    const knee=joint(hip,ankle,limbs.thigh,limbs.shin,add(foot[2].map(v=>-v),stance[0],side*.12));
    feet.push({frame:foot,origin:ankle});
    legs.push({a:hip,b:knee.bend,c:ankle,pole:unit(add(foot[2].map(v=>-v),stance[0],side*.12))});

    // Palms rest on the rail. The free hand leaves it to point.
    const shoulder=place(torso,chest,[side*20,-37.5-.9*air,-.5]);
    const point=side<0 ? who.point(t) : 0;
    const grip=[who.hands[i]/who.size,deckRail.y/who.size,(deckRail.z-who.root[1])/who.size];
    const holding=turned(side*-.12,.62);
    const aimYaw=tugYaw(t)+.03, rise=.17;
    const aim=[-Math.sin(aimYaw)*Math.cos(rise),-Math.sin(rise),-Math.cos(aimYaw)*Math.cos(rise)];
    // Halfway between palm down and thumb up, where the forearm rests.
    const pointing=turned(aimYaw,-rise-.06,side*.85);
    const back=unit(blend(holding[2],pointing[2],point));
    const right=unit(add(blend(holding[0],pointing[0],point),back,-dot(blend(holding[0],pointing[0],point),back)));
    const frame=[right,cross(back,right),back];
    const lifted=add(add(shoulder,aim,67.5),[0,2,0]);
    // Raise the arm in an arc away from the body.
    const path=4*point*(1-point);
    const origin=add(blend(grip,lifted,point),[-9,3,2],path);
    const elbowPole=unit(blend([side*.8,.34,.62],[-.35,.93,.1],point));
    const elbow=joint(shoulder,place(frame,origin,wristInHand),limbs.upperArm,limbs.forearm,elbowPole);
    // A sleeve at full stretch carries the hand with it.
    const hand=place(frame,elbow.end,wristInHand.map(v=>-v));
    hands.push({frame,origin:hand});
    arms.push({a:shoulder,b:elbow.bend,c:elbow.end,pole:elbowPole});
    const straight=ease(.35,.95,point);
    for(const {curled,flat} of digits) {
      const [a,b,c]=curled.map((p,j)=>{
        const [x,y,z]=blend(p,flat[j],straight);
        return place(frame,hand,[-side*x,y,z]);
      });
      fingers.push({a,b,c,pole:frame[1].map(v=>-v)});
    }
  });
  return {
    root:[who.root[0],0,who.root[1]], size:who.size,
    bones:[{frame:hips,origin:pelvis},{frame:torso,origin:chest},{frame:skull,origin:neck},...hands,...feet],
    sleeves:[...arms,...legs,...fingers],
  };
}

export function inspectors(time) { return people.map(who=>person(who,time)); }

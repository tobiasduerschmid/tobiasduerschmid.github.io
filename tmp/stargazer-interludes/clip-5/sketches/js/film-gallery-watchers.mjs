// The people on the galleries. They lean over the rail towards the ring: some
// far down, some upright behind the others, two with their heads together, a
// small one that looks out under the rail. No two stand equally far apart.
import * as T from '/three/three.module.js';
import {lots} from './draft-kit.mjs';
import {fade,clamp} from './film-architect-camera.mjs';
import {put,tau,vec} from './film-forms.mjs';
import {glance,handAt,standing} from './film-attitude.mjs';
import {people} from './film-people.mjs';

/** The floors of the galleries and the radius of their rails, as film-galleries.mjs builds them. */
export const floors=[4.9,10.7,16.5,22.3];
export const railAt=level=>level===3?21.4:23.6;

// The fingers lie over the rail in front of the breast, or the arms hang over it.
const onRail=handAt([.36,-.30,-.74],[-.12,-.18,-1],[0,1,-.1],[1,-.35,.2],.42);
const kinds={
  leans:{rest:{held:{left:onRail,right:onRail}},gesture:{left:.86,right:.80,spread:.9}},
  hangs:{rest:{left:.56,right:.50,spread:.4},gesture:{left:.60,right:1,point:.85}},
  folds:{rest:{left:.05,right:.10},gesture:{left:.62,right:.68,spread:.85}}
};
// How somebody stands at a rail: which arms, how far the nose is down, how far
// the breast is behind the rail and how high above the floor.
const stances=[
  {kind:'leans',climb:-1.06,behind:-.34,high:1.46,share:.27},
  {kind:'hangs',climb:-.80,behind:-.16,high:1.42,share:.21},
  // Upright with the breast at the rail, wings half open.
  {kind:'leans',climb:.80,behind:-.06,high:1.22,share:.20},
  {kind:'folds',climb:-.55,behind:.75,high:2.75,share:.12},
  // One that has come out over the rail and hangs in the open water.
  {kind:'hangs',climb:-.72,behind:-1.75,high:1.55,share:.20}
];

function audience({keepClear}) {
  const rnd=lots(5119), all=[];
  const stand=(level,a,stance,{size,yaw=0,roll=0})=>{
    // Leave a tail length before the balusters, including when the
    // upper tier looks up and tails swing down past the deck.
    const r=railAt(level)-size*(3.15-.35*stance.behind);
    const high=floors[level]+stance.high*(.55+.45*size)+(level===0?1.65:level===2?-.92:.22);
    const place=vec(r*Math.sin(a),high,r*Math.cos(a));
    const one={place,size,kind:stance.kind,yaw:a+yaw,climb:stance.climb,roll,number:3100+all.length*7,lot:rnd(),second:rnd()};
    all.push(one);
    return one;
  };
  const chosen=()=>{let at=rnd();return stances.find(({share})=>(at-=share)<0)??stances[0];};
  floors.forEach((_,level)=>{
    const round=tau*railAt(level);
    for(let along=2.4*rnd();along<round-1.4;){
      const a=tau*along/round, size=.92+.34*rnd(), stance=chosen();
      if(keepClear(a)){along+=2;continue;}
      const kind=rnd();
      if(kind<.24){
        // Two who came together, their noses turned to one another.
        const other=.84+.3*rnd(), wide=1.13*(size+other), b=a+tau*wide/round;
        const one=stand(level,a,stances[1],{size,yaw:-.40,roll:-.10}), two=stand(level,b,{...stances[1],climb:-.90},{size:other,yaw:.34,roll:.12});
        one.partner=two;two.partner=one;
        along+=wide;
      }else if(kind<.38){
        // A small one looks out below the rail, beside somebody big.
        stand(level,a,stance,{size,yaw:.16*(rnd()-.5)});
        stand(level,a+tau*2.16/round,{kind:'folds',climb:-.82,behind:-.50,high:.92},{size:.58+.08*rnd(),yaw:-.12});
        along+=2.16;
      }else stand(level,a,stance,{size,yaw:.44*(rnd()-.5),roll:.26*(rnd()-.5)});
      // Now and then nobody for a while.
      along+=2.82+1.12*rnd()+(rnd()<.17?3+4.5*rnd():0);
    }
  });
  return all;
}

/** FEEL(t): what they feel, in the words of face(). STRENGTH of their lamps. LIGHTS: [{at,dark}], when something shines up from the ring. LOOKAT(t): a point they follow. */
export function watchers(scene,{strength=.3,lights=[],lookAt,keepClear=()=>false,feel,departure}={}) {
  const root=put(scene,new T.Group());
  root.name='The people on the galleries';
  const all=audience({keepClear});
  if(departure)for(const one of all){
    const dive=departure(one);
    one.flight=t=>dive(t,pose(one,t));
  }
  const batches=Object.entries(kinds).map(([kind,arms],i)=>{
    const members=all.filter(one=>one.kind===kind);
    return {members,draw:people(root,'architects',members,{...arms,level:0,strength:strength*(.9+.1*i),seed:907+17*i})};
  });
  const place=vec(), turn=new T.Quaternion(), ring=vec(0,1.4,0), ahead=vec();
  function pose(one,t) {
    const {lot,second,size}=one, own=25*second+(.34+.16*lot)*t;
    let open=0;
    for(const {at,dark=Infinity} of lights){
      const age=t-at-.75-.55*lot;
      const dim=Number.isFinite(dark)?fade(dark+2,dark+6,t):0;
      if(age>0)open=Math.max(open,fade(0,.8,age)*(1-.7*dim));
    }
    // Every ten seconds or so somebody shifts its weight, each in its own time.
    const shifts=Math.sin(.21*t*(.8+.4*lot)+19*second), calm=Math.tanh(2.2*shifts);
    const yaw=one.yaw+.10*calm+.05*Math.sin(.43*own+7*lot);
    standing(yaw,one.climb+.05*Math.sin(.5*own)-.13*open*(1-second)+.05*calm,one.roll+.07*calm,turn);
    place.copy(one.place).add(ahead.set(-Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar(size*(.05*calm+.16*open)));
    place.y+=.035*Math.sin(.7*own)+.06*open;
    // On the second flash the front pair floats up together, leaving
    // room for a celebrating swimmer's tail below their open hands.
    if(lights.length>1&&(one.number===3121||one.number===3128)){
      place.y+=.68*fade(lights[1].at+.3,lights[1].at+2.5,t);
    }
    const beat=.09*Math.sin(.52*own+5*second);
    return {place,turn,own,energy:.16+.14*second,bend:.35*(lot-.5)+.08*calm,look:clamp(.25+.4*second+.3*open),
      wings:[-.20+.3*lot+beat+.40*open,-.20+.3*second-beat+.40*open],head:headOf(one,t),
      felt:feel?.7+.3*open:0,gesture:open*(second<.45?.9:.2)+.10*(1+calm)*(second>.7?1:0)};
  }
  // To the partner and back in a second, not between two pictures.
  function headOf(one,t) {
    const [aside,lift]=glance(place,turn,lookAt?.(t)??ring,one.size);
    if(!one.partner)return [aside,lift];
    const share=fade(.15,.55,Math.sin(.17*t+9*one.lot)), [a,b]=glance(place,turn,one.partner.place,one.size);
    return [aside+share*(a-aside),lift+share*(b-lift)];
  }
  function show(t,placed){
    for(const {members,draw} of batches){
      if(feel)draw.feel(feel(t));
      members.forEach((one,i)=>{
        const state=one.flight?placed(one,t):pose(one,t);
        draw.show(i,state);
      });
      draw.done();
    }
  }
  if(departure)show.divers=all;
  return show;
}

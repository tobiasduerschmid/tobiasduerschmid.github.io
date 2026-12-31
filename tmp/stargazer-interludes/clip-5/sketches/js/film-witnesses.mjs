// The Architects round the ring, and what the light does to them. Each one is
// moved by its own few numbers, so any second can be opened directly.
//
// A light from the other side runs outward through them, .2 to 1 s after it:
// most open their wings, some start back behind them, some drift nearer, a
// hand goes to a neighbour. When the hall is dark they hold still. Awe comes
// first. Then joy: they turn to each other, and some shoot upward.
import * as T from '/three/three.module.js';
import {fade,pulse,clamp} from './film-architect-camera.mjs';
import {put,vec} from './film-forms.mjs';
import {glance,handAt,standing,towards,wrapped} from './film-attitude.mjs';
import {people} from './film-people.mjs';
import {looks,witnessesAt} from './film-witness-places.mjs';
import {spring} from './film-pond-waves.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {audienceClearance} from './film-company-motion.mjs';
import {ROUND} from './pair-stroke.mjs';

const beside=handAt([.84,-.12,-.40],[1,.02,-.22],[.1,1,.1],[.3,-1,.3]);
// What the arms do before and after. Five kinds are enough, because everybody goes there in its own time.
const kinds={
  opens:{rest:{left:.10,right:.20},gesture:{left:.74,right:.66,spread:.95,palm:.35}},
  nears:{rest:{left:.34,right:.12},gesture:{left:.92,right:.80,spread:.8}},
  starts:{rest:{left:.22,right:.42},gesture:{left:.80,right:.90,spread:1,palm:1}},
  leftHand:{rest:{left:.30,right:.06},gesture:{right:.16,held:{left:beside}}},
  rightHand:{rest:{left:.08,right:.26},gesture:{left:.12,held:{right:beside}}}
};
const glancing=.4;
const sided=new T.Vector3();

function kindOf(one,all) {
  if(one.partner&&one.lot<.62){
    sided.copy(one.partner.place).sub(one.place).applyQuaternion(one.turn.clone().invert());
    return sided.x>0?'rightHand':'leftHand';
  }
  return one.lot<.24?'nears':one.lot<.42?'starts':'opens';
}

/** Seconds that somebody has spent without moving until T, if the stillness comes between A and B and goes between C and D. */
const stoodStill=(a,b,c,d,t)=>{
  const risen=(from,to)=>{const x=clamp((t-from)/(to-from));return (to-from)*(x**3-x**4/2)+Math.max(0,t-to);};
  return risen(a,b)-risen(c,d);
};

/** The lights of an evening: when each begins and when it is dark again. */
const evenings={
  light:{lights:[{at:129.63,dark:131.35,force:1},{at:137.56,dark:Infinity,force:.8}],still:[131.4,131.9,133.7,135.1]},
  green:{lights:[{at:223.87,dark:Infinity,force:1}],still:[217.2,218.6,223.9,224.3]}
};

/** What the hall feels, in the words of face() in pair-face.mjs. How much of it somebody feels by now is its own (felt). */
// How strong: FEELINGS.md. The returning light is a seven with awe still in it, the thanks for the green a six.
export const moods={
  light(t) {
    // Years of waiting; awe; joy, cut short by the dark; and then it is true, more and more with every number.
    const lit=fade(129.63,129.9,t), first=pulse(130.4,131.1,131.4,132.2,t), dark=pulse(131.4,132.1,137.5,137.7,t), sure=fade(138.4,140,t), counted=fade(140.4,144.4,t);
    return {wonder:.32+.42*lit*(1-.55*sure),worry:.35*(1-lit)+.28*dark,joy:Math.max(.48*first,.52*sure+.18*counted),excite:.35*counted};
  },
  green(t) {
    const hears=fade(206,208,t), waits=pulse(210,213,223.8,223.95,t), lit=fade(223.9,224.2,t), glad=fade(224.9,226.2,t);
    return {wonder:.32+.40*lit-.55*glad,doubt:.35*(1-hears),worry:.42*waits,joy:.60*glad,excite:.25*glad,love:.25*glad};
  }
};

export function witnesses(scene,occasion,{keep=[],guest}={}) {
  const root=put(scene,new T.Group()), evening=evenings[occasion], source=vec(...spring), ring=vec(.6,1.3,.8);
  root.name='The Architects round the ring';
  const all=witnessesAt(occasion,keep);
  // The open hand lines up with this patch of the far bank in the
  // question shot. Cast by position so changing the crowd seed is safe.
  const behindPalm=occasion==='green' ? vec(6,4.35,13) : null;
  const underHand=vec(-.38,-1.96,-.94);
  const batches=Object.entries(kinds).map(([kind,arms],i)=>{
    const members=all.filter(one=>kindOf(one,all)===kind);
    return members.length&&{kind,members,draw:people(root,'architects',members,{...arms,level:1,strength:.84+.05*i,seed:61+31*i})};
  }).filter(Boolean);
  for(const {kind,members} of batches)for(const one of members){
    const far=one.place.distanceTo(source);
    one.kind=kind;
    one.start=ROUND*one.second;
    one.duck=behindPalm ? fade(1.4,.3,one.place.distanceTo(behindPalm)) : 0;
    // The light needs no time to cross the hall. Those far away see less of it and take longer to understand.
    one.late=.2+.62*clamp((far-3)/20)+.22*one.lot;
    one.ahead=vec(0,0,-1).applyQuaternion(one.turn);
    // The light after which the joy begins: the second one, or the green.
    one.glad=evening.lights.at(-1).at+one.late+1.0+.9*one.second;
    if(kind==='opens'&&one.lot>.68){
      // Each leaps in its own second: joy goes through a hall like popping corn, not like a wave.
      const leap=one.glad+4.2*((7.3*one.second)%1);
      const up=one.place.clone().add(vec(.5*one.ahead.x,1.7*one.size,.5*one.ahead.z)), after=one.place.clone().add(vec(0,.5*one.size,0));
      const back=vec(0,1,0).applyQuaternion(one.turn).toArray(), high=one.ahead.clone().setY(.75).toArray();
      one.course=swimCourse({number:one.number,size:one.size,stations:[{at:evening.lights[0].at-14,place:one.place.toArray(),nose:one.ahead.toArray(),back},
        {leave:leap-.4,at:leap+1.6,place:up.toArray(),nose:high,back,strokes:1},{leave:leap+1.5,at:leap+3.6,place:after.toArray(),nose:one.ahead.toArray(),back,strokes:1}]});
      one.leaps=true;
    }
    if(kind!=='nears')continue;
    // It lets itself be drawn nearer with one stroke for each light.
    const nose=one.ahead.toArray(),back=vec(0,1,0).applyQuaternion(one.turn).toArray(),step=vec(one.ahead.x,-.05,one.ahead.z).normalize();
    const nearer=way=>one.place.clone().addScaledVector(step,way*one.size).toArray();
    one.course=swimCourse({number:one.number,size:one.size,stations:[{at:evening.lights[0].at-14,place:one.place.toArray(),nose,back},
      ...evening.lights.map(({at},i)=>({leave:at+one.late,at:at+one.late+3.3,place:nearer([1.15,1.75][i]),nose,back,strokes:1}))]});
  }
  // After the green, the nearest turn to the one who brought the seagrass, one after another.
  if(guest)[...all].sort((a,b)=>a.place.distanceTo(guest(226))-b.place.distanceTo(guest(226)))
    .forEach((one,rank)=>{one.turns=225.35+.17*rank;});

  const place=vec(), turn=new T.Quaternion(), swing=new T.Quaternion(), target=vec();
  function lit(one,t) {
    const {lights}=evening;
    let open=0, start=0, back=0, beat=0, facing=0;
    for(const {at,dark,force} of lights){
      const age=t-at-one.late;
      if(age<=0)continue;
      const rests=dark===Infinity?1:1-.62*fade(dark+2.4,dark+5.1,t);
      open=Math.max(open,force*fade(0,.42+.2*one.second,age)*rests);
      start=Math.max(start,force*fade(0,.30,age)*(1-fade(1.1,2.3+one.second,age)));
      back=Math.max(back,force*fade(0,.62,age)*(1-.7*fade(2,5.5,age)));
      beat=Math.max(beat,force*pulse(-.1,.35,.8,2.1,age));
      facing=Math.max(facing,force*fade(.05,1.1,age)*(dark===Infinity?1-.6*fade(2.6,5,age):rests));
    }
    return {open,start,back,beat,facing};
  }
  /** How strongly it is drawn to somebody who swims past, and to one who has just been right. */
  function drawn(one,t) {
    if(!guest)return 0;
    const seen=t-.25-.35*one.lot, close=one.place.distanceTo(guest(seen));
    const passing=(1-fade(3.2,8.2,close))*fade(202,204.2,seen)*(1-fade(212.5,217,t));
    return Math.max(passing,fade(one.turns,one.turns+1.3,t)*(1-fade(7,15,close)*.7));
  }
  /** Where its eyes go: its own share of the table of looks. */
  function headOf(one,t) {
    const head=[0,0], late=.5*one.late;
    for(const [from,until,what] of looks.crowd){
      const share=fade(from-glancing,from+glancing,t-late)*(1-fade(until-glancing,until+glancing,t-late));
      if(!share)continue;
      if(what==='skeptic')target.copy(guest(t-.1)).add(vec(0,.1,0));
      else target.copy(what==='source'?source:what==='neighbour'&&one.partner?one.partner.place:ring);
      glance(place,turn,target,one.size).forEach((angle,i)=>head[i]+=share*angle);
    }
    return head;
  }
  /** How much steeper than usual somebody stands that is shooting upward: the course knows it. */
  const rising=(one,t)=>one.course(t).pitch-Math.asin(one.ahead.y);
  function pose(one,t,camera) {
    const {kind,lot,second,size,start}=one;
    const quiet=pulse(...evening.still,t), rate=.42+.2*second, own=start+rate*(t-160-stoodStill(...evening.still,t));
    const {open,start:shy,back,beat,facing}=lit(one,t), care=drawn(one,t);
    const glad=fade(one.glad,one.glad+1.1,t), bounce=glad*Math.sin(3.1*t*(.85+.3*second)+11*lot);
    const breath=(1-.9*quiet)*Math.sin(.55*own+9*lot), sway=(1-.9*quiet)*Math.sin(.37*own+17*second);
    // It turns on the spot: a body to about sixty degrees, and the head does the rest.
    let yaw=one.yaw+.07*sway+.34*facing*Math.tanh(1.3*wrapped(towards(one.place,source)-one.yaw));
    if(care)yaw+=care*1.05*Math.tanh(.9*wrapped(towards(one.place,guest(t-.3))-yaw));
    // Whoever came with a friend turns to the friend, and back to the light, and to the friend again.
    const together=one.partner?glad*fade(-.2,.5,Math.sin(1.05*t+9*lot))*(1-.7*care):0;
    if(together)yaw+=together*1.0*Math.tanh(wrapped(towards(one.place,one.partner.place)-yaw));
    const turning=care*(1-care)*4;
    const starts=kind==='starts';
    const climb=one.climb+.035*breath+.15*open*(starts?.2:1)+.34*(starts?shy:0)+.12*care;
    standing(yaw,climb,one.roll+.05*Math.sin(.31*own+4*lot)+.16*turning*(lot<.5?1:-1)+.12*bounce,turn);
    if(one.leaps)turn.multiply(swing.setFromAxisAngle(vec(1,0,0),rising(one,t)));
    const stroke=one.course?.(t);
    place.set(...stroke?.place??one.place.toArray());
    place.y+=.07*size*breath+.10*size*open+.10*size*bounce;
    // The row over the recessed lamps must still clear the raised rim
    // after its neighbours move outwards to make space.
    if(occasion==='light')place.y+=.72;
    // At the strand a low pass over the sand needs room for an open hand.
    else place.y+=.14*fade(4.5,3,place.y)*fade(10,13,Math.hypot(place.x,place.z));
    if(starts)place.addScaledVector(one.ahead,-.82*size*back);
    place.x+=.05*size*sway;
    // Float back up with the palm as the visitor passes.
    if(one.duck)place.addScaledVector(underHand,one.duck*(1-fade(206.28,210.92,t)));
    const wings=starts?-.30-.46*shy+.52*open*(1-shy):-.34+.12*breath+(.62+.16*lot)*open*(1-.45*glad);
    const uneven=.10*Math.sin(.29*own+6*second);
    const hands=/Hand$/.test(kind)?fade(.25,1,open)*(.86+.14*second)+.5*care*(1-open):starts?shy+.35*open*(1-shy):.85*open+.35*care*(1-open);
    return {place,turn,own:stroke?.own??own,
      energy:(stroke?stroke.swim.energy:.20+.52*beat+.2*turning)*(1-.8*quiet)+.40*glad,
      bend:.30*(lot-.5)+.14*sway+.45*turning*(lot<.5?-1:1),
      look:clamp(.34+.12*second+.5*open*(starts?1-shy:1)+.18*care),
      wings:[wings+uneven,wings-uneven],head:headOf(one,t),gesture:clamp(hands+.12*bounce),
      felt:Math.max(.55,open)*(.84+.30*second),toward:camera,show:lot>.35?.12+.40*glad:0};
  }
  const space=occasion==='light'?audienceClearance(all,119,149,pose):audienceClearance(all,202,230,pose);
  return (t,camera)=>{
    for(const {members,draw} of batches){
      draw.feel(moods[occasion](t));
      members.forEach((one,i)=>draw.show(i,space(one,t,pose(one,t,camera))));
      draw.done();
    }
  };
}

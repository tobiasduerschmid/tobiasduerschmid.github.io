// The last evening, close to the lens: a child that cannot keep still and the
// one who has to catch it, two who whirl round one another, and one who pulls a
// friend along. They are few, so each has a face and hands of its own. Their
// ways stand in film-farewell-nearest-places.mjs.
import * as T from '/three/three.module.js';
import {bearing,blended,handAt} from './film-attitude.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {stands} from './draft-kit.mjs';
import {surface} from './film-shore.mjs';
import {hand,swimmer} from './film-swimmers.mjs';
import {crossing,dive,drum,joyAt,leavingWhirl,middleOf,outOf,parts,poised,ready,stationsOf,whirl} from './film-farewell-nearest-places.mjs';
import {vec} from './film-forms.mjs';

const laid=handAt([.17,-.085,.24],[-.06,.02,1],[-.35,-.93,0],[1,-.05,-.1],.35);
const open=handAt([.66,.12,-.58],[.8,.4,-.5],[-.2,1,.1],[1,-.7,.2],.10);
const round=handAt([.34,-.14,-.79],[-.55,.10,-1],[.5,.8,-.2],[1,-.4,.2],.28);
const ahead=handAt([.40,-.02,-.90],[.05,.05,-1],[.1,1,0],[1,-.5,.1],.12);
const behind=handAt([.72,-.10,-.02],[.62,-.02,.78],[.1,1,.1],[1,-.2,-.5],.05);
/** One or two flaps of the ears, now and then, and never all at once. */
const flaps=(t,own)=>.55*Math.max(0,Math.sin(1.15*t+own))**8;

export async function nearest(scene,seen) {
  const actors={}, lampAt=vec();
  for(const [name,part] of Object.entries(parts)){
    const {number,young,size,way}=part;
    const one=await swimmer(scene,{number,kind:'architects',child:young?1:0,at:[0,4,0],size,level:1,strength:young?1.5:1.2,transmission:.8,posture:{held:{left:laid,right:laid}}});
    actors[name]={...part,name,one,size};
    if(!way)continue;
    actors[name].course=dive({...part,swimmer:one},stationsOf(part,seen));
  }
  const pair=[];
  for(const [i,number] of whirl.numbers.entries()){
    const one=await swimmer(scene,{number,kind:'architects',at:[0,4,0],size:whirl.size,level:1,strength:1.25,transmission:.8,posture:{held:{left:round,right:round}}});
    const route=leavingWhirl(i,seen,one);
    const [x,z]=route.into;
    // Round the follower on the outside, then keep the inner partner
    // west of the parent carrying the small passenger below the surface.
    const course=t=>{
      const pose=route.course(t);
      pose.place[0]-=i?.67*pulse(245.65,246.93,248.06,249.7,t)
        :.92*fade(surface-.25,surface-3.4,pose.place[1]);
      return pose;
    };
    pair.push({...route,one,course,entry:vec(x,surface-.4,z)});
  }
  const middleAt=middleOf(seen);

  /** The friend lets go before they dive, and falls behind. */
  const behindBy=(t,late,goes)=>late*(1-ready(t))+1.1*fade(goes-2.7,goes-.95,t);
  /** The right hand of ONE, held out to the left hand of the OTHER: their fingertips touch. */
  function inHand(one,other) {
    one.root.updateMatrix();
    const there=hand(other,-1).applyMatrix4(one.root.matrix.clone().invert()), along=there.clone().sub(one.limbs.shoulder).normalize();
    // Between the two wrists lie two hands. Any nearer, and their spread fingers would go through each other.
    return handAt(there.addScaledVector(along,-.81).add(vec(0,-.05,0)).toArray(),along.toArray(),[0,-1,.1],[1,-.5,.1],.05);
  }
  function following(actor,t) {
    const {follows,late}=actor, leader=follows?actors[follows]:actor;
    const when=follows?t-behindBy(t,late,leader.goes):t, now=leader.course(when);
    const place=vec(...now.place), side=vec(1,0,0).applyQuaternion(now.turn);
    place.addScaledVector(side,-(actor.beside??0)*(1+.12*fade(leader.goes-2.9,leader.goes-1.6,t))).addScaledVector(vec(0,0,1).applyQuaternion(now.turn),(actor.behind??0)*(1-fade(leader.goes-.4,leader.goes+1.2,when)));
    // The two friends pass above the child peering at the lamp.
    if(leader.name==='puller')place.y+=.92*pulse(235.67,236.42,236.86,237.99,t);
    // Skirt the clasped family's wing, then fan apart below the brine.
    // Keep both entry marks fixed for the wakes and reserve the same
    // curved paths when the surrounding swimmers plan their approaches.
    if(actor.name==='child')place.x-=.34*pulse(242.08,242.59,242.78,243.12,t);
    const spread=fade(surface+.02,surface-3.2,place.y);
    if(actor.name==='child')place.x+=.91*spread;
    if(actor.name==='catcher')place.x-=.93*spread;
    return {leader,when,now,place,side};
  }
  function swims(actor,t) {
    const {one,size,name,follows}=actor;
    const {leader,when,now,place,side}=following(actor,t),{swim}=now;
    // Whoever is pulled along has let go before the other dives.
    const hold=poised(t), focus=ready(t,2.6);
    const going=follows?fade(drum(0)+.08,drum(0)+.97,t):fade(drum(0),drum(0)+.85,t), calm=1-going, own=actor.number;
    place.y+=.05*size*Math.sin(3.1*t+own)*(1-focus);
    // Give the trailing tip of the lamp bearer's tail room to undulate
    // as the child glides past and the catcher banks into the queue.
    if(name==='child')place.y-=.21*pulse(233.84,234.38,234.57,235.16,t);
    if(name==='catcher'){
      place.y-=.33*pulse(230.62,231.25,231.94,232.75,t);
      place.x-=.49*pulse(236.57,237.13,237.46,238.18,t);
    }
    if(name==='child')place.y+=1.02*pulse(236.8,237.55,238.1,238.91,t);
    // Brace the torso against the weight of the friend on the inside
    // of the turn. The loose end of the tail still follows the current.
    if(name==='puller')swim.bank*=1-.94*pulse(236.1,236.68,237.38,238.02,t);
    stands(one,place.toArray(),now.nose,now.back,size);
    one.root.rotateZ(.10*Math.sin(2.3*t+own)*(1-focus));
    one.root.visible=t>=(actor.from??0);
    const waves=.5+.5*(1-hold)*Math.sin(5.2*t+own), glad=joyAt(t)+(name==='child'?.04:0);
    // The child throws its arms open, the big one reaches for it, and two go hand in hand.
    const left=name==='puller'?[[behind,calm]]:name==='pulled'?[[laid,1]]:[[open,calm*(name==='child'?.5+.5*waves:.8)],[ahead,name==='catcher'?0:going]];
    const right=name==='pulled'?[[inHand(one,actors.puller.one),calm],[ahead,going]]:[[open,calm*(name==='child'?1-.5*waves:.8)],[ahead,going]];
    one.swim(swim.seconds,{...swim,look:.30,spread:.85,energy:(swim.energy+.22*calm)*(1-.83*hold),cradle:{left:swim.cradle.left+.08*calm,right:swim.cradle.right+.08*calm},
      held:{left:blended(laid,left),right:blended(laid,right)}});
    const atLamp=name==='child'?pulse(233.8,234.8,237.6,238.4,t):0;
    const [x,z]=leader.into;
    const aim=vec(x,surface-.42,z);
    // The pool is far behind the lamp. Blending their positions sends the
    // target through the child's neck. Let the eyes find the wick before
    // the head follows, turning between sight lines in the child's frame.
    const glance=atLamp ? {from:aim,eyes:pulse(233.96,234.25,237.68,237.92,t),follow:atLamp} : undefined;
    if(name==='catcher')aim.lerp(actors.child.one.root.position,1-focus);
    if(follows)aim.addScaledVector(side,-actor.beside).lerp(leader.one.root.position,1-focus);
    const ears=flaps(t,own)*(1-.8*hold);
    one.face({joy:glad-.25*atLamp,wonder:.12+.45*atLamp,love:name==='catcher'?.25:0,excite:.35+ears-.15*hold,ears,
      lookAt:glance ? lampAt : aim,glance,weight:.92*(1-fade(leader.goes-.65,leader.goes+.2,when)),lift:-.19*focus});
  }
  function whirls({one,goes:at,course,entry},i,t) {
    const hold=poised(t), focus=ready(t,2.1+.13*i);
    const off=fade(237.72,238.28,t), now=course(t), out=outOf(i,t), centre=middleAt(t);
    const room=.066*pulse(234.45,234.92,235.42,236.16,t);
    const place=centre.clone().addScaledVector(out,whirl.radius+room);
    // Carry both partners over the bearer's wrist on the first orbit.
    place.y+=1.22*pulse(229.35,230.15,236.35,237.67,t);
    // Round the inside of the open wing at the back of the first turn.
    // Both partners and their shared eyeline drift together.
    const drift=pulse(230.36,231.29,231.74,232.88,t);
    const inside=vec(.52,.31,-.28).multiplyScalar(drift);
    place.add(inside);
    centre.add(inside);
    // Nose to nose, leaning into the round. Then each swims for itself.
    const turn=bearing(out.clone().negate().setY(.10).toArray(),[-.45*out.z,1,.45*out.x+.55]);
    turn.slerp(bearing(entry.clone().sub(place).toArray(),[0,1,0]),focus).slerp(now.turn,off);
    place.lerp(vec(...now.place),off);
    one.root.position.copy(place);
    one.root.quaternion.copy(turn);
    one.root.scale.setScalar(whirl.size);
    const {swim}=now, energy=(.5+(swim.energy-.5)*off)*(1-.8*hold);
    // Release the embrace before they bank apart. Arms trail during the hold.
    const letGo=fade(235.48+.12*i,236.93+.12*i,t);
    one.swim(swim.seconds,{...swim,energy,bank:.55*(1-focus)+swim.bank*off,look:.28,spread:.8,
      held:{left:blended(round,[[laid,letGo]]),right:blended(round,[[laid,letGo],[ahead,fade(at-1.4,at-.5,t)]])}});
    one.face({joy:joyAt(t)+(i?-.06:.02),wonder:.10,love:.25*(1-off),excite:.35+flaps(t,one.self.body.w),ears:flaps(t,one.self.body.w),
      lookAt:centre.lerp(entry,focus),weight:.8*(1-off),lift:-.18*focus});
  }
  return {
    /** Those who have a name, each as createBuilder() returns it. */
    divers:[...pair,...Object.values(actors).map(actor=>({size:actor.size,from:actor.from,course(t){
      const {now,place}=following(actor,t);
      return {turn:now.turn,place:place.toArray()};
    }}))],
    actors:Object.fromEntries(Object.entries(actors).map(([name,{one}])=>[name,one])),
    /** Rings in the water, as film-goodbyes.mjs gives them. */
    dips:[...Object.values(actors),...pair].filter(({goes})=>goes).map(one=>crossing(one)),
    at(t,lamp) {
      lampAt.copy(lamp);
      for(const name of Object.keys(parts))swims(actors[name],t);
      pair.forEach((one,i)=>whirls(one,i,t));
    }
  };
}

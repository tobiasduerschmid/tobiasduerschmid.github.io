// Who stands where on the last evening, whom they look at, and when each of them
// goes into the ring. film-goodbyes.mjs draws them.
import {bearing,standing,towards} from './film-attitude.mjs';
import {ROUND} from './pair-stroke.mjs';
import {vec} from './film-optics.mjs';
import {surface} from './film-shore.mjs';
import {peopleAt} from './film-witness-places.mjs';
import {fade} from './film-architect-camera.mjs';
import {dive,drum,firstEntry,poised,ready} from './film-farewell-nearest-places.mjs';

// The groups at the ring. It is the best evening of their lives. A place [x,y,z]; faces: a point or
// the name of somebody; climb: how far the nose is up. goes: arrival at the brine. on: who carries it. meanwhile: what it does before, as [leave, at, x,y,z, faces]. Without
// FACES it looks where it swims.
/** Round CENTRE in strokes of an eighth of a circle or so, each after the other's tail. */
function round(centre,radius,phase,{from,until,stroke=1.7,turn=.85}) {
  const way=[];
  for(let at=from,i=1;at+stroke<=until;at+=stroke-.35,i++){
    const a=phase+i*turn, [x,y,z]=centre;
    way.push([at,at+stroke,x+radius*Math.cos(a),y+.22*Math.sin(1.7*a),z-.75*radius*Math.sin(a)]);
  }
  return way;
}
const start=(centre,radius,phase)=>[centre[0]+radius*Math.cos(phase),centre[1],centre[2]-.75*radius*Math.sin(phase)];
const dance=[-.72,5.0,-2.2];
// The child that is caught, the two who whirl and the one who pulls a friend along are close to the lens: film-farewell-nearest.mjs.
const groups={
  // Two that chase each other in a circle over the ring.
  dancer:{kind:'nears',at:start(dance,1.7,0),faces:[-.3,5,-9],climb:.05,size:.98,goes:244.9,into:[.1,-1.24],
    meanwhile:round(dance,1.7,0,{from:229.6,until:238.2})},
  partner:{kind:'cheers',at:start(dance,1.7,Math.PI),faces:[-.3,5,9],climb:.05,size:.92,goes:245.25,into:[-3.4,-2.02],
    meanwhile:round(dance,1.7,Math.PI,{from:229.6,until:238.2})},
  // A big one with a small one on its back, that throws its arms up.
  bearer:{kind:'nears',at:[4.0,4.0,-5.0],faces:[1.4,1.6,4.6],climb:-.50,size:1.22,goes:drum(10),into:[2.2,-1.2],
    meanwhile:[[235.45,237.9,3.5,3.9,-3.2,[2.2,1.4,-1.2]]]},
  rider:{kind:'clings',on:'bearer',offset:[0,.52,.02],size:.62,faces:[1.4,1.6,4.6]},
  // Three, hand in hand. They run in as a chain.
  firstOfThree:{kind:'leftHand',at:[5.8,3.46,-.24],faces:[2.4,1.4,3.6],climb:-.26,size:1.0,goes:drum(6),into:[3.5,.3]},
  secondOfThree:{kind:'rightHand',at:[8.8,4.65,-3.4],faces:[2.4,1.4,2.8],climb:-.20,size:.94,goes:drum(10),into:[4.6,-1.6]},
  thirdOfThree:{kind:'leftHand',at:[10.8,4.0,-5.9],faces:[2.4,1.4,2.0],climb:-.28,size:1.06,goes:drum(13),into:[5.2,-3.6]},
  // Arms round one another. They throw a last look up at the hall.
  leaning:{kind:'rightHand',at:[-2.6,5.0,-8.2],faces:[12,13,6],climb:.62,size:1.06,goes:246.18,into:[-2.2,-4.0],under:.34},
  leanedOn:{kind:'leftHand',at:[-.42,4.85,-8.42],faces:[12,13,6],climb:.50,size:.96,goes:245.82,into:[.4,-4.9]},
  // One that waves up to somebody on the galleries: come!
  waver:{kind:'waves',at:[8.75,4.7,-7.6],faces:[-6,11,2],climb:.60,size:1.0,goes:247.65,into:[3.89,-5.15]},
  // From the left bank, enter just beyond the child and catcher on the bass hit.
  first:{kind:'cheers',at:[-8.3,3.7,.6],faces:[-3.4,1.4,1.6],climb:-.16,size:1.0,goes:firstEntry,into:[-2.18,.62],
    meanwhile:[[230.8,232.8,-7.4,4.5,.8],[233.2,235.4,-8.3,3.8,.4,[-3.4,1.4,1.6]],[235.6,237.6,-7.6,4.7,.9,[-3.4,1.4,1.6]]]},
  // The elder sets out with the others and takes a longer glide.
  elder:{kind:'cheers',at:[-9.9,3.9,-2.4],faces:[-1,1.6,3.4],climb:-.30,size:1.18,slow:.55,goes:247.8,into:[-5.8,-2.4]}
};
// A slight roll toward the current under the landing.
export const landing=vec(-.4,7,16);
function lying(place,yaw,climb,lean=.85) {
  const nose=vec(0,0,-1).applyQuaternion(standing(yaw,climb)).toArray();
  return {nose,back:landing.clone().sub(place).normalize().multiplyScalar(lean).add(vec(0,1,0)).toArray()};
}
/** Everybody as a list. A group's names become places here. */
function cast() {
  const all=Object.entries(groups).map(([name,one],i)=>({...one,name,number:7001+37*i,lot:(i*.618)%1,second:(i*.381+.2)%1,
    place:one.at&&vec(...one.at)}));
  const called=name=>all.find(one=>one.name===name);
  for(const one of all){
    if(one.on){one.carrier=called(one.on);one.place=one.carrier.place.clone();}
    one.yaw=yawTo(one,one.faces)+(one.turned??0);
    Object.assign(one,lying(one.place,one.yaw,one.climb??0));
    one.turn=bearing(one.nose,one.back);
  }
  function yawTo(one,faces,from=one.place){return towards(from,typeof faces==='string'?called(faces).place:vec(...faces));}
  for(const one of all)one.friend=typeof one.faces==='string'?called(one.faces):one.carrier;
  return {all,yawTo};
}

// Fan out over the whole ellipse. The outside rows have farther to travel.
// No arrival slots or late entrances from the sides of the camera.
function route(one) {
  const {place,lot,second}=one;
  const r=Math.hypot(place.x,place.z);
  if(r>15.3){place.x*=15.3/r;place.z*=15.3/r;}
  const angle=Math.atan2(place.z/.89,place.x/1.12);
  // On the landing side leave the central channel clear for the family
  // and the lamp bearer. Keep the same angular order along each bank.
  const bank=place.x<0?Math.PI:0;
  const a=place.z>0?bank+(angle-bank)*.28:angle;
  const row=Math.min(1,Math.max(0,(r-10)/10));
  const reach=4.2+2.5*lot+1.46*row;
  const x=1.12*reach*Math.cos(a),z=.89*reach*Math.sin(a);
  // Near the lip they have a short, direct dive. The rows in deeper water
  // glide clear of each other's tails while the inner water empties.
  const speed=1.48+.24*second-.60*row;
  one.into=[x,z];
  one.goes=drum(0)+place.distanceTo(vec(x,surface,z))/speed;
}

// The high galleries are the back of the fleet. They push off on the same
// stroke and are still crossing the hall as the lens passes through the brine.
export function fromGallery(one) {
  const {place,size,number,lot}=one;
  const into=[.37*place.x,.37*place.z];
  const ray=vec(into[0],surface,into[1]).sub(place);
  const goes=drum(0)+ray.length()/(1.02+.11*lot);
  const course=dive({size,number,into,goes},[{at:229,place:place.toArray(),nose:ray.toArray()}]);
  // Wind the stroke clock to the nearest cycle as they leave the rail.
  const rest=25*one.second+(.34+.16*lot)*drum(0);
  const offset=ROUND*Math.round((rest-course(drum(0)).own)/ROUND);
  return (t,state)=>{
    const focus=ready(t,-3*lot);
    if(!focus)return state;
    const now=course(t);
    state.place.lerp(vec(...now.place),focus);
    state.turn.slerp(now.turn,focus);
    state.own+=focus*(now.own+offset-state.own);
    state.energy+=focus*(now.swim.energy*(1-.84*poised(t))-state.energy);
    state.head=state.head.map(a=>a*(1-focus));
    state.gesture=(1-focus)*state.gesture+fade(drum(0),drum(0)+.6,t);
    state.size=size*(1-fade(surface-.35,surface-1.25,state.place.y));
    return state;
  };
}

/** KEEP reserves the landing and the family's path through the hall. */
export function lastEvening(keep) {
  const {all:staged,yawTo}=cast();
  const others=peopleAt([...keep,...staged.map(({place,size})=>({at:place,radius:1.05*size+.55}))]);
  others.forEach((one,i)=>{
    const {lot,second,partner}=one;
    route(one);
    one.friend=partner;
    if(!partner)one.kind=lot<.34?'nears':lot<.8?'cheers':'waves';
    else {
      const way=partner.place.clone().sub(one.place).applyQuaternion(one.turn.clone().invert());
      one.kind=one.size<.68?'clings':Math.abs(way.x)>.8?(way.x>0?'rightHand':'leftHand'):lot<.45?'embraces':lot<.7?'cheers':'nears';
    }
    // Some rise upright and call up to the galleries.
    if(i%7===3){one.climb=.42+.3*lot;one.kind=lot<.6?'waves':'cheers';}
    Object.assign(one,lying(one.place,one.yaw,one.climb-.12,.35+.5*second));
    one.turn=bearing(one.nose,one.back).multiply(standing(0,0,one.roll));
  });
  const all=[...staged,...others];
  for(const one of all){
    if(one.carrier)continue;
    const stations=[{at:225,place:one.place.toArray(),nose:one.nose,back:one.back}];
    for(const [leave,at,x,y,z,faces] of one.meanwhile??[]){
      const from=vec(x,y,z);
      stations.push({leave,at,place:[x,y,z],...faces?lying(from,yawTo(one,faces,from),one.climb):{back:[0,1,.25]}});
    }
    one.course=dive(one,stations);
  }
  return {staged,all};
}

// Who stands where on the last evening, whom they look at, and when each of them
// goes into the ring. film-goodbyes.mjs draws them.
import {bearing,standing,towards} from './film-attitude.mjs';
import {vec} from './film-optics.mjs';
import {surface} from './film-shore.mjs';
import {peopleAt} from './film-witness-places.mjs';
import {drum} from './film-farewell-nearest-places.mjs';
import {swimCourse} from './film-swim-course.mjs';

// The groups at the ring. It is the best evening of their lives. A place [x,y,z]; faces: a point or
// the name of somebody; climb: how far the nose is up. goes: the dive mark,
// before the short glide through the surface. on: who carries it. meanwhile: what it does before, as [leave, at, x,y,z, faces]. Without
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
  dancer:{kind:'nears',at:start(dance,1.7,0),faces:[-.3,5,-9],climb:.05,size:.98,goes:249.0,into:[.26,-3.2],
    meanwhile:round(dance,1.7,0,{from:229.6,until:240.8})},
  partner:{kind:'cheers',at:start(dance,1.7,Math.PI),faces:[-.3,5,9],climb:.05,size:.92,goes:249.5,into:[-2.18,-1.26],
    meanwhile:round(dance,1.7,Math.PI,{from:229.6,until:240.8})},
  // A big one with a small one on its back, that throws its arms up.
  bearer:{kind:'nears',at:[4.0,4.0,-5.0],faces:[1.4,1.6,4.6],climb:-.50,size:1.22,goes:drum(14),into:[2.2,-1.2],
    meanwhile:[[238.35,240.8,3.5,3.9,-3.2,[2.2,1.4,-1.2]]]},
  rider:{kind:'clings',on:'bearer',offset:[0,.52,.02],size:.62,faces:[1.4,1.6,4.6]},
  // Three, hand in hand. They run in as a chain.
  firstOfThree:{kind:'leftHand',at:[5.8,3.46,-.24],faces:[2.4,1.4,3.6],climb:-.26,size:1.0,goes:drum(9)+.18,into:[3.5,.3]},
  secondOfThree:{kind:'rightHand',at:[8.8,4.65,-3.4],faces:[2.4,1.4,2.8],climb:-.20,size:.94,goes:drum(11)+.06,into:[4.6,-1.6]},
  thirdOfThree:{kind:'leftHand',at:[10.8,4.0,-5.9],faces:[2.4,1.4,2.0],climb:-.28,size:1.06,goes:drum(13)+.06,into:[5.2,-3.6]},
  // Arms round one another. They throw a last look up at the hall.
  leaning:{kind:'rightHand',at:[-2.6,5.0,-8.2],faces:[12,13,6],climb:.62,size:1.06,goes:250.6,into:[-2.2,-4.0],under:.34},
  leanedOn:{kind:'leftHand',at:[-.42,4.85,-8.42],faces:[12,13,6],climb:.50,size:.96,goes:251.4,into:[.4,-4.9]},
  // One that waves up to somebody on the galleries: come!
  waver:{kind:'waves',at:[8.75,4.7,-7.6],faces:[-6,11,2],climb:.60,size:1.0,goes:251.8,into:[4.9,-3.4]},
  // First on the left bank. Its stroke begins with the child on the drum.
  first:{kind:'cheers',at:[-8.3,3.7,.6],faces:[-3.4,1.4,1.6],climb:-.16,size:1.0,goes:drum(8)+.20,into:[-5.4,-.6],
    meanwhile:[[230.8,232.8,-7.4,4.5,.8],[233.2,235.4,-8.3,3.8,.4,[-3.4,1.4,1.6]],[235.6,237.6,-7.6,4.7,.9,[-3.4,1.4,1.6]]]},
  // The old one lets everybody pass and is glad for each of them.
  waits:{kind:'cheers',at:[-9.9,3.9,-2.4],faces:[-1,1.6,3.4],climb:-.30,size:1.18,slow:.55}
};
/** How far below the surface a way into the ring ends. Down there nobody is seen any more. */
const deep=1.55;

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

/** From HOME over the water and down through it at second GOES. */
function wayIn(one,home,leave,goes) {
  const [x,z]=one.into, dip=vec(x,surface-deep,z), over=vec(x,0,z).lerp(vec(home.x,0,home.z),.30).setY(Math.min(home.y,3.3));
  const yaw=towards(home,dip);
  return [{leave,at:goes-.9,place:over.toArray(),...lying(over,yaw,-.20,.4)},{leave:goes-1.1,at:goes+1.9,place:dip.toArray(),...lying(dip,yaw,-.72,.2)}];
}

// The two outer streams bank toward their own patch of water as they enter.
// From the right they come in high, so that the parent and the child stay in sight.
// [when it is in the middle of its way across, from which side, how far down it
// comes in and crosses, how far away, into the ring at x, z, optional bank offset].
export const rush=[
  [drum(5),1,.13,.19,9.9,6.25,2.4,.4],[drum(7),1,.17,.14,6.9,4.73,1.5,.30],[drum(6),-1,.53,.63,11.6,-7.6,2.6,.40],
  [drum(9),1,-.2,.05,9.5,7.48,.6,.53],[246.01,-1,.59,.81,5.33,.64,4.51],[246.95,1,.13,.29,6.1,.13,-.62,.09],[247.25,-1,.18,.45,4.8,-4.83,1.13],
  [248.85,1,.26,.37,4.66,2.4,.81],[249.65,-1,.44,.60,6.95,-5.25,-1.38],[250.23,1,.37,.53,6.07,.9,-1.6]
];
function stream(seen) {
  return rush.map(([middle,side,enters,crosses,distance,x,z,bank],i)=>{
    const lot=(i*.618)%1, small=i%4===1, size=small?.68:.94+.2*((i*.381)%1);
    // So far out that not even a wing tip is in the picture when it sets out.
    const outside=.5+side*1.0, inside=.5+side*(bank??.10+.10*lot), before=middle-1.5, goes=middle+2.9;
    const from=vec(...seen(before-.9,outside,enters,distance-.7)), over=vec(...seen(middle+.3,inside,crosses,distance));
    const way=over.clone().sub(from).normalize().toArray(), dive=vec(x,surface,z).sub(over).normalize();
    return {name:'rushes '+(i+1),from:before-.9,number:7401+53*i,lot,second:(i*.381+.2)%1,kind:small?'clings':['nears','cheers','nears','waves'][i%4],size,place:from,into:[x,z],goes,climb:0,yaw:0,
      nose:way,back:[0,1,.3],turn:bearing(way,[0,1,.3]),leaves:middle+.9,
      stations:[{at:before-1,place:from.toArray(),nose:way,back:[0,1,.3]},{leave:before-.5,at:middle+1.1,place:over.toArray(),nose:dive.toArray(),back:[0,1,.4]},
        {leave:middle+.6,at:goes-.3,place:over.clone().lerp(vec(x,2.9,z),.72).toArray(),back:[0,1,.3]},{leave:goes-.6,at:goes+1.9,place:[x,surface-deep,z],back:[0,1,.2]}]};
  });
}

/** Everybody with a place and, whoever goes, a course. KEEP: places that stay free, [{at,radius}]. SEEN: places as the lens sees them, for those who rush past it. */
export function lastEvening(keep,seen) {
  const {all:staged,yawTo}=cast();
  const others=peopleAt([...keep,...staged.map(({place,size})=>({at:place,radius:1.05*size+.55}))]);
  // Those nearest to the ring go first. Between two of them there is room for a breath.
  // Those on the near bank stay where they are: their way would lead through the picture.
  const leaving=others.filter(({place:{z}})=>z<2.4).map(one=>({one,out:Math.hypot(one.place.x/1.12,one.place.z/.89)})).sort((a,b)=>a.out-b.out);
  const taken=[...staged,...rush.map(([middle])=>({goes:middle+2.9}))].map(({goes})=>goes).filter(Boolean).sort((a,b)=>a-b);
  let next=drum(8);
  for(const [rank,{one}] of leaving.entries()){
    if(rank>26)break;
    const r=Math.hypot(one.place.x,one.place.z), at=5.2+2.1*one.lot;
    // Nobody pushes in where one of the groups is just going.
    for(const at of taken)if(Math.abs(next-at)<.29)next=at+.29;
    one.goes=next;
    one.into=[one.place.x*at/r,one.place.z*at/r];
    next+=.40+.05*(one.second-.5);
  }
  others.forEach((one,i)=>{
    const {lot,second,partner}=one;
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
  const rushing=seen?stream(seen):[];
  const all=[...staged,...others,...rushing];
  for(const one of all){
    if(one.stations)one.course=swimCourse({number:one.number,size:one.size,stations:one.stations});
    if(!one.goes||one.carrier||one.stations)continue;
    let from=one.place, stations=[{at:225,place:one.place.toArray(),nose:one.nose,back:one.back}];
    for(const [leave,at,x,y,z,faces] of one.meanwhile??[]){
      from=vec(x,y,z);
      stations.push({leave,at,place:[x,y,z],...faces?lying(from,yawTo(one,faces,from),one.climb):{back:[0,1,.25]}});
    }
    stations.push(...wayIn(one,from,Math.max(one.goes-3.5,stations.at(-1).at-.2),one.goes));
    one.course=swimCourse({number:one.number,size:one.size,stations});
    one.leaves=stations.at(-2).leave;
  }
  return {staged,all};
}

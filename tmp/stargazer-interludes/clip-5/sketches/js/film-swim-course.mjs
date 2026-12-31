// Swimming from place to place. A scene says where a builder is at which second
// and which way it faces. This module finds the strokes that take it there:
// the wings push, the body surges, glides and slows until the next stroke.
//
//   const course=swimCourse({swimmer:one,size:1.29,stations:[
//     {at:40, place:[-2,.4,8.6], nose:[1,.2,0], back:[0,.1,1]},
//     {leave:42, at:44.6, place:[.3,1.2,8.4], nose:[0,1,0], back:[0,.1,1]},
//     {leave:47, at:52, place:[4,1.5,7]}            // no nose: it faces the way it swims
//   ]});
//   // in the scene's update, for any second, in any order:
//   const now=course(seconds);
//   stands(one,now.place,now.nose,now.back,1.29);
//   one.swim(now.swim.seconds,{...now.swim,look:.3,held:{right:hold}});
//
// A STATION: the body has come to rest there at second AT. It sets out for it at
//   LEAVE (left out: as soon as it has reached the station before). BACK is where its
//   back looks (left out: UP). STROKES: how many it takes (left out: as many as the way
//   needs). The beginning of the course belongs to the first station: nobody moves before.
// SWIMMER: what createBuilder() returns. For a school drawn in instances give NUMBER
//   instead, and write now.own into the first place of its `swimOf`.
// SIZE: half a wing span in units of the scene, as for stands(). It says what is far.
// now.place, now.nose, now.back   for stands(). The bank is already in them.
// now.turn, now.bank, now.pitch   the same as a quaternion, the roll in radians, the climb in radians
// now.speed, now.push             units a second, and how hard the wings push just now (0 to 1)
// A glance and the movement of ears keep the scene clock, independent of the speed of each push.
// now.swim                        { seconds, faceSeconds, energy, bank, gaze, cradle } for swim(). Its `bank` is
//   the bend of the body to the side. A scene that has its own gaze or cradle adds it to these.
//
// Bodies that never arrive, such as a crew that circles for a minute, have no stations. Their scene says when they
// push and lays out the way itself, and strokePace() below gives it the same wings, the same surge and the same glide.
import * as T from '/three/three.module.js';
import {ROUND,strokeTable} from './pair-stroke.mjs';
import {clamp,fade,track} from './film-architect-camera.mjs';

const STEP=1/60;
// The hand of the wing follows its shoulder (`late` in pair-stroke.mjs). The
// middle of the wing, where most of the force arises, is this much behind the table.
const LATE=.25;
// Holding a place takes small slow beats, a way takes strong ones.
const RESTING=.2, STRONGEST=1.1;
// On a way the pushes come at least EASY seconds apart. Two short ways in a row
// may bring them closer. Closer than CLOSEST would be a flutter.
const EASY=2.1, CLOSEST=1.2;
const HEAD_LEADS=.42, TAIL_FOLLOWS=.33;
const BANK=.61, NECK=.28;

let beats;
/** The strokes as the table has them: when the wing comes down, from where to where the stroke lasts, how strong it is; and the push at any moment. */
function rhythm() {
  if(beats)return beats;
  const {data}=strokeTable().image, rows=data.length/4, dt=ROUND/rows;
  const angle=i=>data[4*((i%rows+rows)%rows)];
  const push=Float32Array.from({length:rows},(_,i)=>Math.max(0,angle(i)-angle(i+1))/dt);
  const strokes=[];
  for(let i=0;i<rows;i++){
    // One downstroke is one unbroken run of rows in which the wing falls fast.
    if(push[i]<.12||push[(i+rows-1)%rows]>=.12)continue;
    let end=i, impulse=0, moment=0;
    while(push[end%rows]>=.12){impulse+=push[end%rows]*dt;moment+=end*dt*push[end%rows]*dt;end++;}
    // A glide lowers the wing a little, too. That is no stroke.
    if(impulse>.4)strokes.push({middle:moment/impulse,strength:impulse,falls:(end-i)*dt});
  }
  const most=Math.max(...strokes.map(one=>one.strength));
  for(const one of strokes)one.strength/=most;
  const at=own=>{const row=((own/ROUND)%1+1)%1*rows,i=Math.floor(row);return push[i]+(push[(i+1)%rows]-push[i])*(row-i);};
  const strongest=Math.max(...push);
  return beats={strokes,push:own=>at(own-LATE)/strongest,
    middle:k=>{const n=strokes.length,turn=Math.floor(k/n);return strokes[k-n*turn].middle+LATE+ROUND*turn;},
    stroke:k=>strokes[(k%strokes.length+strokes.length)%strokes.length]};
}

/** The same number for the same swimmer, from 0 to 1. */
const lotOf=number=>n=>{const x=Math.sin(number*91.733+n*47.127)*15731.743;return x-Math.floor(x);};

const vector=xyz=>new T.Vector3(...xyz);
function attitude(nose,back) {
  const z=vector(nose).normalize().negate(), x=vector(back).cross(z).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z));
}
/** The turn from A to B by the shortest way, in the axes of the body: about x it lifts its nose, about y it turns to its left, about z it rolls. */
function turnBetween(a,b) {
  const q=a.clone().invert().multiply(b);
  if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
  const sine=Math.hypot(q.x,q.y,q.z), angle=2*Math.atan2(sine,q.w);
  return new T.Vector3(q.x,q.y,q.z).multiplyScalar(sine>1e-6?angle/sine:2);
}

/** What has to be done between two stations, and when the wings push for it. */
function legsOf(stations,{size,up,lot}) {
  const above=vector(up).normalize(), places=stations.map(({place})=>vector(place));
  const towards=(i,j)=>places[j].distanceTo(places[i])>1e-3?places[j].clone().sub(places[i]).toArray():undefined;
  const turns=[];
  stations.forEach(({nose,back=up},i)=>{
    const ahead=nose??(i?towards(i-1,i):stations[1]&&towards(0,1));
    turns.push(ahead?attitude(ahead,back):turns.at(-1)??attitude([0,0,-1],back));
  });
  let last=-Infinity;
  const legs=stations.slice(1).map((station,i)=>{
    const {at,leave=stations[i].at,strokes}=station;
    const lasts=at-leave, way=places[i+1].clone().sub(places[i]), turn=turnBetween(turns[i],turns[i+1]);
    if(!(lasts>0))throw Error(`A swimmer cannot reach its station at ${at} s: it leaves at ${leave} s.`);
    // To climb, the wings carry the weight as well. A turn on the spot is work, too.
    const effort=(way.length()+.7*Math.max(0,way.dot(above)))/size+.75*turn.length();
    if(effort<.02)return {way,turn,pushes:[],effort,drag:1};
    // Leave the last part of the way to the glide.
    const glide=Math.min(4.2,Math.max(.95,.46*lasts)), room=Math.max(0,lasts-glide-.5);
    // Everybody has its own stride, sets out in its own moment, and hurries and dawdles a little on the way.
    const count=Math.min(strokes??Math.max(1,Math.round(effort/(1.25+.55*lot(3)))),1+Math.floor(room/(strokes?CLOSEST:EASY)));
    const spacing=room/Math.max(1,count-1), later=lot(5+i)*(count>1?.7*spacing:Math.min(.25,room)), early=.6*lot(80+i)*spacing;
    const pushes=Array.from({length:count},(_,k)=>{
      const wanted=later+(count>1?(room-later-early)*k/(count-1)+.3*(lot(11*i+k)-.5)*spacing:0);
      last=Math.max(last+CLOSEST,leave+.5+Math.min(room,Math.max(0,wanted)));
      return last;
    });
    const settles=at-last;
    if(settles<.6)throw Error(`A swimmer has only ${settles.toFixed(2)} s left to glide to its station at ${at} s. Give it more time, or fewer strokes.`);
    return {way,turn,pushes,effort,drag:Math.max(.62,2.9/settles)};
  });
  return {places,turns,legs};
}

/** Chooses for every push a stroke of the table, so that the wings beat at nearly their own pace. Between two pushes whole small strokes may pass.
 * Returns the number of the stroke for each push. */
function chosen(pushes,lot) {
  const {strokes,middle,stroke}=rhythm(), n=strokes.length;
  const weak=k=>.25*(1-stroke(k).strength);
  let ends=strokes.map((_,k)=>({cost:.5*lot(200+k)+weak(k),row:[k]}));
  for(let i=1;i<pushes.length;i++){
    const gap=pushes[i]-pushes[i-1], next=Array(n);
    for(const {cost,row} of ends)for(let k=row.at(-1)+1;k<row.at(-1)+2+gap;k++){
      const rate=(middle(k)-middle(row.at(-1)))/gap, sum=cost+Math.log(rate)**2+9*Math.log(Math.max(1,rate/2))**2+weak(k);
      if(!next[k%n]||sum<next[k%n].cost)next[k%n]={cost:sum,row:[...row,k]};
    }
    ends=next.filter(Boolean);
  }
  return ends.reduce((a,b)=>b.cost<a.cost?b:a).row;
}

/** The course of the wings: their own time for every second, how strong they beat, and how hard they push for each leg. */
function wingsOf(legs,{from,rows,lot}) {
  const {middle,stroke,push}=rhythm(), pace=.86+.2*lot(1);
  const pushes=legs.flatMap(({pushes,effort},leg)=>pushes.map(at=>({at,leg,effort:effort/pushes.length})));
  if(pushes.length)chosen(pushes.map(one=>one.at),lot).forEach((k,i)=>Object.assign(pushes[i],{k,own:middle(k)}));
  const first=pushes[0]??{at:from,own:ROUND*lot(2)}, last=pushes.at(-1)??first, far=1e4;
  // Fast strokes for a hurry pass softly into the quiet beat of a rest.
  const clock=track([[first.at-far,first.own-pace*far],...pushes.map(({at,own})=>[at,own]),[last.at+far,last.own+pace*far]]);
  const own=new Float64Array(rows), energy=new Float32Array(rows).fill(RESTING);
  const force=legs.map(()=>new Float32Array(rows)), all=new Float32Array(rows);
  for(let i=0;i<rows;i++)own[i]=clock(from+i*STEP)[0];
  for(const {k,own:middleOf,leg,effort} of pushes){
    const {strength,falls}=stroke(k), wanted=Math.min(STRONGEST,(.30+.58*effort)/strength)-RESTING;
    // The wing goes up, down with force, and softly back: that is one stroke.
    const raise=middleOf-1.55*falls, over=middleOf+1.25*falls;
    for(let i=0;i<rows;i++){
      const w=own[i];
      if(w<raise-.4||w>over+.4)continue;
      energy[i]+=wanted*fade(raise-.3,raise+.5,w)*(1-fade(over-.5,over+.3,w));
      if(Math.abs(w-middleOf)<.8*falls){
        const rate=(own[Math.min(rows-1,i+1)]-own[Math.max(0,i-1)])/(2*STEP);
        const f=push(w)*rate*wanted;
        force[leg][i]+=f;
        all[i]+=f;
      }
    }
  }
  return {own,energy,force,all,pace};
}

/** How far a body has come that is pushed by FORCE and held by the water: from 0 to 1. */
function carried(force,drag) {
  const way=new Float32Array(force.length), impulse=force.reduce((a,b)=>a+b,0)*STEP;
  if(!impulse)return way.fill(0);
  let speed=0, at=0;
  for(let i=0;i<force.length;i++){
    // The water takes up the push within a tenth of a second or two, not at once.
    speed+=(force[i]*drag/impulse-drag*speed)*STEP;
    at+=speed*STEP;
    way[i]=at;
  }
  return way;
}
const slopeOf=row=>row.map((_,i)=>(row[Math.min(row.length-1,i+1)]-row[Math.max(0,i-1)])/(2*STEP));

/** The builder's own clock (pair-builder.mjs starts and paces each one differently): own = start + pace*seconds. */
function clockOf(one) {
  const read=seconds=>{one.swim(seconds,{});return one.skin.moving.swim.value.x;};
  const start=read(0);
  return {start,pace:read(1)-start};
}

/** A value of ROW, which begins at second FROM, between two of its steps. */
function readAt(row,from,t) {
  const at=(t-from)/STEP, i=Math.min(row.length-2,Math.max(0,Math.floor(at))), k=clamp(at-i);
  return row[i]+(row[i+1]-row[i])*k;
}
/** The time of the wings at any second. Before and after the course they beat on at their own pace. */
function wingTime({own,pace},from) {
  const end=from+(own.length-1)*STEP;
  return t=>t<from?own[0]+(t-from)*pace:t>end?own.at(-1)+(t-end)*pace:readAt(own,from,t);
}

/**
 * The strokes of somebody who swims on and on, for a scene that lays out the way itself.
 *   const pace=strokePace({swimmer, pushes:[{at:3.1}, {at:7.2, effort:1.6}], from:-12, until:60});
 *   const {shares, push, own, swim}=pace(seconds);
 * PUSHES: the seconds at which the wings push, in order and at least CLOSEST apart. EFFORT, about 1, is how hard.
 * SHARES: how much of its way each push has given by now, from 0 to 1: a quick surge, then a glide that slows. A place that
 * is the sum of share times step moves by its strokes alone. DRAG: which part of its speed the water takes in a second.
 * SWIM, OWN and PUSH are those of swimCourse().
 */
export function strokePace({swimmer,number=swimmer?.self.body.w??1,pushes,from,until,drag=.42}) {
  pushes.forEach(({at},i)=>{
    if(i&&at-pushes[i-1].at<CLOSEST-1e-6)throw Error(`The pushes at ${pushes[i-1].at.toFixed(2)} and ${at.toFixed(2)} s are too close for one pair of wings.`);
  });
  const clock=swimmer?clockOf(swimmer):{start:0,pace:1}, rows=Math.ceil((until-from)/STEP)+1;
  const wings=wingsOf(pushes.map(({at,effort=1})=>({pushes:[at],effort})),{from,rows,lot:lotOf(number)});
  const ownAt=wingTime(wings,from), moved=wings.force.map(force=>carried(force,drag)), strongest=Math.max(1e-6,...wings.all);
  return t=>{
    const own=ownAt(t);
    return {shares:moved.map(row=>readAt(row,from,t)), push:readAt(wings.all,from,t)/strongest, own,
      swim:{seconds:(own-clock.start)/clock.pace, faceSeconds:t, energy:readAt(wings.energy,from,t)}};
  };
}

export function swimCourse({swimmer,number=swimmer?.self.body.w??1,size=1.25,stations,up=[0,1,0]}) {
  const lot=lotOf(number), clock=swimmer?clockOf(swimmer):{start:0,pace:1};
  const {places,turns,legs}=legsOf(stations,{size,up,lot});
  const from=stations[0].at-4, rows=Math.ceil((stations.at(-1).at+9-from)/STEP);
  const wings=wingsOf(legs,{from,rows,lot}), {energy,force,all}=wings, ownAt=wingTime(wings,from);
  const moved=legs.map(({drag},i)=>carried(force[i],drag));
  // A body turns with its first stroke, and the water stops the turn sooner than the way.
  const turned=legs.map(({drag,pushes},i)=>{
    const end=pushes.length>1?(pushes[0]+pushes[1])/2:Infinity;
    return carried(force[i].map((f,row)=>from+row*STEP<end?f:0),Math.max(1.7,1.25*drag));
  });
  const leaning=turned.map(row=>{const rate=slopeOf(row), most=Math.max(1e-6,...rate);return rate.map(v=>v/most);});
  const strongest=Math.max(1e-6,...all);
  const read=(row,t)=>readAt(row,from,t);
  const summed=(axis,t)=>legs.reduce((sum,{turn},i)=>sum+turn[axis]*read(turned[i],t),0);
  const placeAt=t=>legs.reduce((sum,{way},i)=>sum.addScaledVector(way,read(moved[i],t)),places[0].clone());
  const above=vector(up).normalize(), step=new T.Vector3(), turning=new T.Quaternion();

  return t=>{
    const place=placeAt(t), turn=turns[0].clone();
    legs.forEach(({turn:about},i)=>{
      const angle=about.length()*read(turned[i],t);
      if(angle)turn.multiply(turning.setFromAxisAngle(step.copy(about).normalize(),angle));
    });
    // It leans into the curve like a bird, a little before the curve is at its tightest.
    const lean=legs.reduce((sum,{turn:about},i)=>sum+Math.sign(about.y)*Math.min(1,Math.abs(about.y)/.9)*read(leaning[i],t+.12),0);
    const bank=BANK*Math.max(-1.1,Math.min(1.1,lean));
    turn.multiply(turning.setFromAxisAngle(step.set(0,0,1),bank));
    const nose=new T.Vector3(0,0,-1).applyQuaternion(turn), back=new T.Vector3(0,1,0).applyQuaternion(turn);
    const neck=v=>NECK*Math.tanh(v/NECK), left=summed('y',t);
    // The inner wing brakes. A bent wing hardly beats, so that the stroke is that of the outer one.
    const brakes=-.23*Math.min(1,Math.abs(lean));
    const own=ownAt(t);
    return {
      place:place.toArray(), nose:nose.toArray(), back:back.toArray(), turn, bank,
      pitch:Math.asin(Math.max(-1,Math.min(1,nose.dot(above)))),
      speed:placeAt(t+.02).distanceTo(placeAt(t-.02))/.04, push:read(all,t)/strongest, own,
      swim:{
        seconds:(own-clock.start)/clock.pace, faceSeconds:t, energy:read(energy,t),
        bank:1.25*Math.tanh(2.2*(summed('y',t-TAIL_FOLLOWS)-left)),
        gaze:[neck(left-summed('y',t+HEAD_LEADS)),neck(summed('x',t+HEAD_LEADS)-summed('x',t))],
        cradle:{left:lean>0?brakes:0,right:lean<0?brakes:0}
      }
    };
  };
}

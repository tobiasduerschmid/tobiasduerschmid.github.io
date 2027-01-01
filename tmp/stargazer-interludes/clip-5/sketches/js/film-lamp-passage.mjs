// One prop and one grasp on the two sides of a goodbye. Put the metacarpal
// over the hoop, then let the joints close in sequence. Angle is measured in
// hall space so the weighted foot of the lamp continues to hang down.
import * as T from '/three/three.module.js';
import {lampGrip} from './film-lamp.mjs';
import {fade,pulse,track} from './film-architect-camera.mjs';
import {facing} from './draft-kit.mjs';
import {vec} from './film-forms.mjs';
import {bearing,handAt,standing} from './film-attitude.mjs';
import {drum,firstEntry,joyAt,parts,poised} from './film-farewell-nearest-places.mjs';
import {surface} from './film-pond.mjs';
import {strokePace,swimCourse} from './film-swim-course.mjs';
import {inHall,ring as crossing,threshold} from './film-ring-flight.mjs';

const fromTheRail=track([
  [229.25,1.23,1.49,1.44],[231.62,.53,1.08,.74],[234.39,.16,.25,.12],
  [235.64,.024,.033,.015],[236.07,0,0,0],[238,0,0,0]
]);
const intoTheGarden=track([
  [289.90,0,0,0],[290.27,0,0,0],[291.42,.04,.61,.13],[292.66,.18,.86,-.06],
  [293.88,1.01,1.1,-.83]
]);
// Whoever holds the lamp has it at arm's length on the right, hangs behind it
// over the edge of the ring with the lamp's light on its face.
const carry=track([
  [229.25,-.30,-.08,.94],[235.35,-.36,-.22,.88],[238.4,-.34,-.06,.92]
]);
// Away from the lamp, out over the ring, and a beckoning gesture to
// the parent and child. Then two strokes down into the gate.
const goes=[
  {leave:238.36,at:239.91,place:[.05,3.27,8.16],nose:[.57,-.17,-.86],back:[0,1,.3],strokes:1},
  {leave:drum(0)-.49,at:drum(0)+1.05,place:[-.41,2.95,7.21],nose:[.60,-.28,-.84],back:[0,1,.35],strokes:1},
  {leave:249.5,at:255.3,place:[-2.95,-1.6,-.6],nose:[-.22,-.72,-.72],strokes:2},
  // The next push starts while the last dive is still carrying the body.
  ...[
    {leave:254.20,at:258.05,place:[-1.04,.60,-3.9],nose:[.02,.26,-1],back:[.08,1,.1],strokes:1},
    {leave:257.45,at:262.85,place:[.12,.22,-12.5],nose:[.10,-.05,-1],back:[.06,1,.1],strokes:2},
    {leave:262.25,at:264.95,place:[-.66,.54,-14.9],nose:[-.10,.06,-1],back:[-.1,1,.1],strokes:1},
    {leave:264.25,at:266.85,place:[-.42,.56,-15.15],nose:[-.94,.16,-.10],back:[-.22,.9,-.80],strokes:1},
    {leave:268.65,at:270.45,place:[-.95,.46,-15.3],nose:[-.62,.04,-.78],back:[-.1,1,-.2],strokes:1},
    {leave:270.15,at:273.45,place:[-2.35,.20,-16.5],nose:[-.40,.02,-.92],back:[.1,1,-.15],strokes:1}
  ].map(inHall)
];
// The Skeptic comes low along the rail, stops short of the lamp, and looks first.
const comes=[
  {at:278,place:[10.2,3.25,7.2],nose:[-1,-.02,.36]},
  {leave:278.9,at:283.2,place:[1.35,3.12,9.0],nose:[-1,-.04,.16],strokes:3},
  {leave:283.5,at:285.6,place:[.55,3.2,9.25],nose:[-.96,-.10,.10],strokes:1}
];
const keep=track([
  [285.33,-.42,-.20,.84],[289.95,-.38,-.24,.86],[292.3,-.46,-.12,.80],[293.71,-.46,-.10,.80]
]);
const level=[.16,1.9,.24];

// Rest below the wing with the elbow trailing and the palm angled into
// the current. Keeping the fingers forward avoids a half-turn through the wing.
const folded=handAt([.34,-.37,-.48],[.23,-.42,-1],[-.24,1,-.43],[.25,-.56,.6],.30);
// Come with me!
const inviting=handAt([.71,-.08,-.78],[.59,.22,-.77],[-.55,.7,-.35],[.22,-.92,.6],.10);
export const reaching=handAt([.42,.07,-.88],[.06,.10,-1],[.1,1,0],[1,-.5,.1],.10);
// The free left hand at the frame the dive takes hold of it, so the arm
// does not jump. Then it drops under the belly and trails beside the hip,
// outside the torso. The earlier tuck put both wrists inside the chest.
const reached=handAt([.467,-.093,-.825],[.542,-.125,-.831],[.15,.98,.10],[.20,-.40,.50],.22);
// Stay wide of the chest, elbow bent out, then trail beside the hip
// with the fingers pointing aft. A hanging arm reads as a fall, not a dive.
// Move the hand out first, still pointing away from the chest. Turning the
// fingers back while the wrist is beside the wing sweeps them through it.
const widened=handAt([.78,-.32,-.64],[.88,-.16,-.28],[.10,.96,.06],[.59,-.64,.16],.08);
const opened=handAt([.74,-.32,-.06],[.72,-.10,.62],[.10,.98,.04],[.58,-.68,.34],.08);
const trailed=handAt([.56,-.24,.58],[.04,-.04,1],[.10,.98,.04],[1,-.16,.55],.08);
export const swept=trailed;

// The best evening of its life. It is proud of the lamp, has one tender look for
// it, and then only the ring and the others.
const ring=vec(0,1.3,.5), family=vec(3.9,3.3,4.7);
const [childX,childZ]=parts.child.into;
const childEntry=vec(childX,surface,childZ);
function leaving(t,lamp) {
  const tender=pulse(235.9,236.6,238,238.6,t), off=fade(238.3,239,t), calls=pulse(drum(0),drum(2),245.5,246.8,t);
  // Eyes follow the child in. A beat later the ears open and the bearer
  // looks back to the family. Limit the turn toward them so the collar
  // stays clear of the rising wing.
  const follow=pulse(firstEntry-.69,firstEntry-.12,firstEntry+.32,firstEntry+1.04,t);
  const answer=pulse(firstEntry+.07,firstEntry+.53,firstEntry+.81,firstEntry+1.55,t);
  const lookAt=off<.5?lamp:ring.clone().lerp(family,calls).lerp(childEntry,follow);
  return {joy:joyAt(t)-.18*tender+.04*off+.045*answer,love:.22+.33*tender-.22*off+.18*follow,
    wonder:.08+.10*off+.15*fade(247,249,t)+.18*answer,excite:.25+.25*off+.16*answer,
    lookAt,weight:Math.abs(2*off-1)*(1-.32*calls)*(1-fade(249.3,251,t)),lift:-.15*off+.09*answer,tilt:.08*follow,ears:.16*answer};
}
// Alone. Worried for its friends, sad, and slow. It checks the lamp, looks for
// a long time at the ring that is dark now, and then does what is left to do.
function alone(t,camera,lamp) {
  const asks=pulse(283,283.7,284.4,284.9,t), looks=pulse(284.6,285.3,286.6,287.2,t), again=pulse(290.9,291.8,294.6,295.6,t), home=fade(294.6,296,t);
  const away=looks, near=pulse(287.5,288.4,290.6,291.4,t);
  return {worry:.30-.12*Math.max(away,again,near),sorrow:.34+.26*Math.max(away,again,near)+.12*home,doubt:.35*asks,love:.25*near,
    lookAt:away>.5?ring:lamp,weight:Math.abs(2*away-1)*(1-.6*home),toward:camera,show:(.42*(1-looks)+.25*looks+.22*near+.25*again)*(1-home)};
}

/** The second at which the Skeptic has the lamp safely in its hand. */
const lifted=292.4;

const diveFrom=243.15, diveUntil=264.5;

// The same downstrokes drive both the wing deformation and forward thrust.
// The last hard pull peaks just before the drum. Carry speed through the
// interface and let the denser water take it up over the following glide.
function diveStrokes(swimmer){
  const pushes=[
    [246,.85],[248.56,1.04],[250.25,1.12],[251.58,.68],[crossing.beat-.08,1.7],
    [254.58,1.3],[257.43,1.23],[260.38,1.05],[262.25,.72],[265,.53],[269.25,.85]
  ].map(([at,effort])=>({at,effort}));
  return strokePace({swimmer,pushes,from:diveFrom,until:271});
}

function divePath(from,finish){
  const approach=[
    from, [.31,3.49,7.20],[.92,4.28,7.15],[.19,3.64,6.57],
    [-.92,3.08,6.19],[-1.61,3.03,5.50],[-2.38,2.93,4.64],
    [-2.34,2.50,3.91],[-2.04,2.04,3.37],threshold
  ];
  const points=[...approach,
    [-2.03,.73,2.20],[-2.55,-.34,.94],[-3.17,-1.29,-.30],
    [-3.82,-2.71,-2.29],[-4.4,-4.58,-4.93],[-4.64,-6.59,-6.86],
    [-4.73,-7.88,-8.02],[-4.94,-9.11,-8.93],finish
  ].map(place=>new T.Vector3(...place));
  const path=new T.CatmullRomCurve3(points);
  // Use an integral number of samples per segment so the waterline is
  // an exact knot in the arc length table, including on sub-frame seeks.
  path.arcLengthDivisions=64*(points.length-1);
  const contact=path.getLengths()[64*(approach.length-1)];
  return {path,contact};
}

function distanceAlong({path,contact},wings){
  const pace=track([
    [diveFrom,.91],[246,.91],[248,.89],[250.42,1.10],[251.72,1.06],
    // Complete the last head-length between the attack and the bass.
    [252.45,1.34],[crossing.beat,5.49],[253.89,2.63],[254.74,2.43],
    [257.55,1.78],[260.7,1.28],[262.5,1.18],[diveUntil,.38]
  ]);
  const distance=[0], rate=120;
  for(let i=0;i<Math.ceil((diveUntil-diveFrom)*rate);i++){
    const t=diveFrom+(i+.5)/rate;
    const push=wings(t).push;
    distance.push(distance[i]+pace(t)[0]*(1+.24*push)/rate);
  }
  function raw(t){
    const step=(t-diveFrom)*rate;
    const i=T.MathUtils.clamp(Math.floor(step),0,distance.length-2);
    return T.MathUtils.lerp(distance[i],distance[i+1],step-i);
  }
  const scale=contact/raw(crossing.beat);
  // Spread the remaining distance adjustment over open water, away from
  // the contact and the slowing turn back towards the lamp.
  const trim=path.getLength()-scale*distance.at(-1);
  return t=>scale*raw(t)+trim*fade(254.2,263.5,t);
}

// Stay facing the family across the pool while sculling up and sideways.
// Lead the turn into the channel with the shoulders, keeping the tail level.
// Heading toward +X from -Z, pitch and roll in radians.
const bankFromRail=track([
  [diveFrom,.62,-.26,-.22],[243.93,.82,-.04,.11],
  [244.63,.58,.10,.31],[245.34,.15,.09,.21],
  [245.90,-.42,-.08,.16],[246.33,-1.01,-.37,.08]
]);

function carriedDive(passage,figure){
  const wings=diveStrokes(figure);
  const route=divePath(passage(diveFrom).place,passage(diveUntil).place);
  const distance=distanceAlong(route,wings);
  const length=route.path.getLength();
  const at=s=>route.path.getPointAt(T.MathUtils.clamp(s/length,0,1));
  return (now,t)=>{
    // A completed stroke remains on the clock when the body resumes
    // its ordinary course. Fading elapsed time out would run it backwards.
    const stroke=wings(t);
    const phase=fade(243.3,245.8,t);
    now.own=T.MathUtils.lerp(now.own,stroke.own,phase);
    now.swim.seconds=T.MathUtils.lerp(now.swim.seconds,stroke.swim.seconds,phase);
    now.swim.energy=T.MathUtils.lerp(now.swim.energy,.39+.6*stroke.swim.energy,phase);
    // Uncup the wings to take the full stroke, then open towards the lamp.
    now.swim.look=.43-.24*pulse(248.8,251.9,254.9,258.2,t);
    const take=pulse(diveFrom,diveFrom+.7,263.33,diveUntil,t);
    if(!take)return now;
    const s=distance(t), place=at(s);
    const behind=at(s-.75), ahead=at(s+.87);
    const nose=ahead.clone().sub(behind).normalize();
    const bend=place.clone().sub(behind).cross(ahead.clone().sub(place));
    const [heading,pitch,roll]=bankFromRail(t);
    const glide=fade(245.55,246.28,t);
    const bank=T.MathUtils.lerp(roll,.42*Math.tanh(3*bend.y),glide);
    const turn=standing(-heading,pitch).slerp(bearing(nose.toArray(),[0,1,0]),glide);
    turn.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),bank));
    now.place=place.lerp(new T.Vector3(...now.place),1-take).toArray();
    now.turn.slerp(turn,take);
    now.nose=new T.Vector3(0,0,-1).applyQuaternion(now.turn).toArray();
    now.back=new T.Vector3(0,1,0).applyQuaternion(now.turn).toArray();
    now.speed=T.MathUtils.lerp(now.speed,(distance(t+.001)-distance(t-.001))/.002,take);
    now.swim.bank=T.MathUtils.lerp(now.swim.bank,.85*bank,take);
    return now;
  };
}

/** The lamp leads each carry. The elbow stays bent through the transfer
 * of weight so that the wing can finish a stroke without moving the grip. */
export function bearer({lamp,cast:{figure},glow},empty) {
  const seat=lamp.position.clone(),offset=glow.position.clone().sub(seat),power=glow.intensity;
  const home=lamp.quaternion.clone(), root=figure.root;
  offset.applyQuaternion(home.clone().invert());
  const rig=new T.Matrix4(),target=vec(),rest=new T.Quaternion().setFromEuler(new T.Euler(1.22,.53,-.62,'YXZ'));
  const idleLight=lamp.children.find(o=>o.isPointLight);
  const intensity=idleLight.intensity;
  // While the hand is at the lamp the grip says where the body is. These are its places when it comes and when it lets go.
  let held=vec();
  const near=t=>empty?vec(.34,.24,-.30).multiplyScalar(1-fade(287.4,289.2,t)):vec(.12,.34,-.26).multiplyScalar(fade(236.8,238.6,t));
  let course=swimCourse({swimmer:figure,size:1.26,stations:empty?comes:[{at:238.4,place:[0,4,9]},{leave:238.5,at:241,place:[0,4,8]}]});
  /** 1 while it swims, 0 while the hand is at the lamp. */
  const freely=t=>empty?1-fade(287.2,288.7,t):fade(238.35,239.3,t);
  let dip, leads=false;
  const attitude=()=>({nose:vec(0,0,-1).applyQuaternion(root.quaternion).toArray(),back:vec(0,1,0).applyQuaternion(root.quaternion).toArray()});
  if(empty){
    at(289.95);
    held=root.position.clone();
    const there={leave:286.05,at:288.3,place:held.clone().add(near(286)).toArray(),nose:keep(288.3),back:level,strokes:1};
    // Once the lamp is up, the Skeptic carries it home with four strokes: from
    // here on the body leads and the lamp hangs from its hand.
    at(lifted);
    const from=root.position.clone(), way=(x,y,z)=>from.clone().add(vec(x,y,z)).toArray();
    course=swimCourse({swimmer:figure,size:1.26,stations:[...comes,there,{leave:290.3,at:lifted,place:from.toArray(),...attitude()},
      // It stays for a moment with its face to us, and turns away slowly.
      {leave:293.1,at:295.2,place:way(1.0,.25,.1),nose:[.72,-.06,.62],strokes:1},
      {leave:294.9,at:297.1,place:way(4.4,.8,-1.0),nose:[.95,-.04,-.24],strokes:1},
      {leave:296.6,at:300.2,place:way(12.5,1.5,-2.3),nose:[1,.03,-.12],strokes:2}]});
    leads=true;
  }else{
    // The way it swims by itself begins where the hand has let go of the lamp.
    at(236.7);
    held=root.position.clone();
    const passage=swimCourse({swimmer:figure,size:1.26,stations:[{at:238.4,place:held.clone().add(near(238.6)).toArray(),nose:carry(238.4),back:level},...goes]});
    // The solver settles at the mark before the dive, which reads as a hover.
    // Carry a rising swim into the ring and put the surface hit on the drum.
    const dive=carriedDive(passage,figure);
    // Keep the full glide in the solver, then hold the bearer on its mark
    // up to the first pickup and recover the original track by the bass hit.
    course=t=>{
      const pickup=drum(0), stop=pickup-.49;
      if(t<=stop)return passage(t);
      if(t<pickup)return passage(stop);
      const now=passage(t-.49*(1-fade(pickup,pickup+1.05,t)));
      const pose=t<=diveFrom?now:dive(now,t);
      // Keep the near wing below the first three divers, then rejoin
      // the rising bank before the turn into the channel.
      pose.place[1]-=.44*pulse(pickup,firstEntry-.22,firstEntry,245.55,t);
      return pose;
    };
    dip=250;
    while(course(dip).place[1]>surface)dip+=1/24;
  }
  function at(t,camera){
    const carries=leads?fade(lifted-.4,lifted+.3,t):0;
    const pick=empty?fade(287.21,289.05,t):1-fade(236.88,238.66,t);
    const grip=empty?fade(289.05,289.9,t):1-fade(236.12,236.88,t);
    const drift=empty?fade(290.42,292,t):1-fade(232.81,236.05,t);
    const swim=empty?1-pulse(281.73,284.94,293.07,295.4,t):0;
    const clock=empty?3.5+.63*(t-285):3.79+.53*(t-240);
    const travel=empty?intoTheGarden(t):fromTheRail(t);
    const position=near(t).add(held).toArray(), direction=(empty?keep:carry)(t);
    lamp.position.copy(seat).add(vec(...travel));
    lamp.quaternion.copy(home);
    lamp.rotateZ(drift*(.079*Math.sin(3.07*clock)-.086*swim));
    lamp.rotateX(drift*.052*Math.cos(2.06*clock));
    // Let the loop swivel in the new keeper's hand as the body banks.
    lamp.rotateY(drift*(.16*Math.sin(1.23*clock)-1.48*fade(293.37,295.42,t)));
    lamp.updateMatrixWorld();
    glow.position.copy(offset).applyQuaternion(lamp.quaternion).add(lamp.position);
    const flutter=1+.052*Math.sin(3.61*t)+.027*Math.sin(7.6*t+.31);
    glow.intensity=power*flutter;
    idleLight.intensity=intensity*flutter;
    facing(position,direction,level,1.26,rig).decompose(root.position,root.quaternion,root.scale);
    root.position.y+=.086*Math.sin(1.37*clock);
    root.rotateZ(.072*Math.sin(.93*clock)+.19*swim*Math.cos(clock));
    const free=Math.max(freely(t),carries), now=course(t), stroke=now.swim;
    root.position.lerp(target.set(...now.place),free);
    root.quaternion.slerp(now.turn,free);
    const hold=lampGrip(lamp,root,'rail',1-grip);
    const away=1-pick;
    hold.wrist=vec(.611+.109*away,-.227-.154*away,-.83+away*(.225+.34*swim));
    hold.out=[1,-1,-.14];
    hold.turn.slerp(rest,away);
    if(!empty)trail(hold,t);
    // Our Architect watches the parent and the child go; the Skeptic tips its head at the lamp, and looks once at the dark ring.
    const glance=empty?pulse(291.14,292.87,293.56,294.81,t):0;
    const hesitate=empty?pulse(285.17,287.36,289.32,290.32,t):pulse(235.68,236.9,238.1,239.2,t);
    const wonders=empty?pulse(283.0,283.7,284.6,285.2,t):0, thinks=empty?pulse(284.7,285.3,285.9,286.7,t):0;
    const calls=empty?0:pulse(drum(0),drum(3),245.9,247.1,t);
    const holdStill=empty?0:poised(t);
    root.rotateZ(.46*wonders);
    root.rotateY(-.62*thinks);
    const own=(slow,strokes)=>slow+(strokes-slow)*free;
    const drive=empty?0:fade(247.4,248.3,t);
    figure.swim(clockOf(t),{look:stroke.look??(.65+.26*glance+.14*wonders-.22*free*(empty?1-wonders:1)),energy:(own(.27+.51*swim,stroke.energy)+(empty?0:.16*free+.20*calls))*(1-.8*holdStill),spread:.71-.07*drive,right:.87,
      gaze:[free*stroke.gaze[0]+.177*hesitate-.214*glance-.10*wonders+.12*thinks,free*stroke.gaze[1]+.135*glance-.123*hesitate-.05*wonders],
      cradle:{left:free*stroke.cradle.left-.19*hesitate-.083*glance+.12*wonders+.12*calls,right:free*stroke.cradle.right+.077*hesitate+.137*glance+.12*wonders+.12*calls},
      left:empty?.26-.2*free-.24*fade(290,291.3,t)*(1-free):(.26-.19*pulse(235.85,236.3,237.6,238.45,t))*(1-free)+.80*calls,bank:own(.14*Math.cos(clock),stroke.bank),
      held:empty?{right:hold}:{right:hold,left:diveHand(t)}});
    target.copy(hold.wrist).multiply(root.scale).applyQuaternion(root.quaternion);
    if(carries){
      lamp.position.lerp(vec(...now.place).add(target).sub(hold.offset),carries);
      lamp.updateMatrixWorld();
      glow.position.copy(offset).applyQuaternion(lamp.quaternion).add(lamp.position);
    }
    target.negate().add(hold.offset).add(lamp.position);
    root.position.lerp(target,pick);
    // Rise away from the rail with the empty hand after releasing the loop.
    if(!empty)root.position.y+=.28*pulse(236.9,237.36,238,239.2,t);
    // Clear the finial during the low pass and approach the loop from
    // above. Settle back onto the fitted hold before the fingers close.
    else root.position.y+=.38*pulse(279.64,280.38,280.78,281.56,t)
      +.19*pulse(287.34,288.03,288.42,289.04,t);
    root.updateMatrixWorld(true);
    figure.face(empty?alone(t,camera,lamp.position):leaving(t,lamp.position));
    root.visible=!empty||t>=278;
  }
  // One clock for the beats, whether it swims or holds its place.
  function clockOf(t){
    return empty||t>=238.4?course(t).swim.seconds:course(238.4).swim.seconds+.53*(t-238.4);
  }
  function lay(hold,pose,share){
    if(!share)return;
    hold.wrist.lerp(pose.wrist,share);
    hold.turn.slerp(pose.turn,share);
    hold.out=hold.out.map((v,i)=>v+(pose.out[i]-v)*share);
    // Fingers have to turn with the wrist. Leaving the old curl in place
    // swung the hand through the chest while the wrist travelled back.
    if(hold.fingers&&pose.fingers)hold.fingers=hold.fingers.map((row,i)=>row.map((v,j)=>v+(pose.fingers[i][j]-v)*share));
  }
  // The arm that let go sinks, then both hands trail beside the body for the dive.
  function trail(hold,t){
    for(const [pose,share] of [[folded,fade(239.1,240.6,t)],[inviting,fade(drum(0),drum(3),t)],[folded,fade(245.4,246.2,t)],
      [widened,fade(246.10,246.38,t)],[opened,fade(246.38,246.68,t)],[trailed,fade(246.68,247.02,t)]])lay(hold,pose,share);
  }
  function diveHand(t){
    if(t<246.28)return null;
    const hold={wrist:reached.wrist.clone(),turn:reached.turn.clone(),out:[...reached.out],fingers:reached.fingers.map(row=>[...row])};
    lay(hold,widened,fade(246.28,246.52,t));
    lay(hold,opened,fade(246.52,246.82,t));
    lay(hold,trailed,fade(246.82,247.12,t));
    return hold;
  }
  return {at,course,size:1.26,dip:empty?null:[...[0,2].map(i=>course(dip).place[i]),dip]};
}

import {withCurrent} from './film-tail-current.mjs';
import {expeditionCases} from './film-expedition-cases.mjs';
import {passage} from './film-brine-contact.mjs';
// The full hall and the deserted one use the same engraved landing and lens.
// The two camera paths share an exact mark, seven seconds into the reprise.
import {fade,pulse,track} from './film-architect-camera.mjs';
import {collect,parting} from './film-farewell-lens.mjs';
import {stands} from './draft-kit.mjs';
import {surface} from './film-pond.mjs';
import {bearer} from './film-lamp-passage.mjs';
import {asSeen} from './film-as-seen.mjs';
import {vec} from './film-forms.mjs';
import {dive,drum,entrySecond,fleetTime,joyAt,poised,ready} from './film-farewell-nearest-places.mjs';
import {followDive} from './film-ring-flight.mjs';
import {nearest} from './film-farewell-nearest.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import {leaving} from './film-leaving.mjs';
import {markFor} from './film-blocking.mjs';

function familyJourney({people,above,family:{group,pair},cast:{friends}},close,lamp){
  const entry=vec(1.4,surface-.3,1.8);
  // Friends launch alongside the family and take the outside lanes.
  const ways=friends.map((one,i)=>{
    const {position:{x,y,z},scale}=one.root, size=scale.x;
    const into=[(.55+(i?.042:-.042))*x,z-6.2], goes=248.31+i*.8;
    const course=dive({swimmer:one,size,into,goes},[{at:225,place:[x,y,z],nose:[-.55,-.22,-.9]}]);
    return {size,entry:vec(into[0],surface-.3,into[1]),course};
  });
  const move=track([
    [229.25,4.24,3.02,5.15],[235.12,4.03,3.38,4.84],[237.8,3.90,3.26,4.73],[drum(0),3.90,3.26,4.73],
    [drum(0)+.31,3.78,3.21,4.57],[243.47,3.45,3.13,4.04],[246.33,2.91,2.97,3.46],[248.21,2.42,2.43,2.72],
    [250.48,1.34,.67,1.95],[252,.93,-1.03,1.26],
    [254,.68,-3.74,-1.6],[257,1.52,-7.25,-6.15],[262,4.14,-12.4,-13.2]
  ]);
  function positionFamily(time){
    const away=fade(drum(0),247.58,time), turn=fade(233.8,237.37,time);
    // Pitch them into the same lane as one unit, keeping the clasp intact.
    group.position.set(...move(time));
    group.rotation.set(1.7-2.16*turn-.45*away,-.4+.51*turn+.60*away,0,'YXZ');
    group.rotateY(Math.PI).rotateZ(.067*Math.sin(time-240)-.43*turn+.53*away);
    // Both fitted roots use explicit matrices. Refresh their world space
    // here, before the clearance planner or either eyeline reads a child.
    group.updateMatrixWorld(true);
    return away;
  }
  // Fixed relative transforms keep the two hands together. Reserve the
  // space of both bodies through the last frame of the joint dive.
  const family=[pair.big,pair.little].map(({mesh})=>({
    size:mesh.getWorldScale(vec()).x,
    course(time){
      positionFamily(time);
      return {place:mesh.getWorldPosition(vec()).toArray(),turn:mesh.getWorldQuaternion(group.quaternion.clone())};
    }
  }));
  people.plan(above,[...ways,...close.divers,lamp,...family]);
  return time=>{
    people.at(time,people.journey);
    above(time,people.journey);
    const away=positionFamily(time);
    // One pulse runs over the small swimmer. It passes through the
    // joined hands to the parent as they reach the first wake.
    const launch=fade(drum(0),drum(1),time), touch=pulse(242.74,243.65,245.54,247.78,time);
    const clock=2.75+.45*(time-240)+.36*Math.max(0,time-drum(0))*launch;
    pair.pose(clock,{lamps:.48+.17*touch,ripple:time-242.93,
      gesture:{big:{energy:.10+.34*launch},little:{energy:.14+.46*launch}}});
    // The parent checks on the child, then follows its gaze to the opening.
    const focus=ready(time), joy={joy:joyAt(time),wonder:.12,excite:.4,lift:-.18*focus};
    const child=pair.little.mesh.getWorldPosition(vec());
    const glance=pulse(243.46,244.12,244.43,245.21,time);
    pair.big.face({...joy,love:.46*glance,lookAt:child.lerp(entry,focus*(1-glance)),weight:.78*(1-away)});
    pair.little.face({...joy,wonder:.3,lookAt:entry,weight:.96*(1-away)});
    friends.forEach((child,i)=>{
      const {place,nose,back,swim}=ways[i].course(time), depart=fade(drum(0),drum(0)+1,time);
      // Before that they look at the two who are going hand in hand.
      const wait=1-depart, hold=poised(time);
      stands(child,[place[0],place[1]+.09*wait*(1-.75*hold)*Math.sin(.87*time+i),place[2]],nose,back,ways[i].size);
      child.swim(swim.seconds,{...swim,energy:swim.energy*(1-.82*hold),left:.13,right:.46+.40*depart,look:.63-.2*depart,spread:.3,
        gaze:[swim.gaze[0]-(i?.12:.20)*wait,swim.gaze[1]+.04*wait]});
      child.face({joy:joyAt(time)-.05,wonder:.12,excite:.35,lookAt:group.position.clone().lerp(ways[i].entry,focus),weight:.82*wait,lift:-.2*focus});
    });
  };
}
/** Each entry pushes the heavy layer aside. No foam and no air bubbles.
 * DIPS: [x,z,second,strength], in the order of time. Six rings can be seen at
 * once, and the next one takes the place of the oldest when that has faded. */
const fadesIn=5.4;
function memories(pool,empty,dips=[]){
  const u=pool.material.uniforms, slots=u.crossings.value, offset=empty?285:240;
  if(empty)for(const [i,[x,z,at,size]] of [[.1,.7,276.36,.056],[-3.47,.81,274.91,.041]].entries())slots.set([x,z,at-offset,size],i*4);
  const lanes=Array.from({length:6},()=>[]);
  for(const [x,z,mark,size] of dips){
    const dip=[x,z,entrySecond(mark),size];
    const lane=lanes.find(row=>!row.length||dip[2]-row.at(-1)[2]>fadesIn);
    lane?.push(dip);
  }
  return (time,open)=>{
    for(const [i,row] of lanes.entries())if(row.length){
      const [x,z,at,size]=row.findLast(dip=>time>dip[2]-.3)??row[0];
      slots.set([x,z,at-offset,size],i*4);
    }
    u.opening.value=open;
    u.brineTime.value=time-offset;
    u.flux.value=open*(.23+.082*Math.sin(.46*(time-240))**2);
    u.remnant.value=empty?fade(279.77,284.8,time)*(1-fade(292.82,297.62,time)):0;
    u.sheen.value=.8-.11*open;
  };
}

export async function shoreScene(tools,empty){
  const marks=await markFor(empty?'26':'22');
  const set=await leaving({...tools,marks,motion:true},empty);
  const {camera,bank,scene}=set;
  const {pool,rim,mirror,world,seat,sconces,glow,cast}=bank;

  const close=empty?null:await nearest(bank.fleet,asSeen(own=>parting(own,seat)));
  const lamp=bearer(bank,empty);
  const crowd=empty?null:familyJourney(bank,close,lamp);
  const equipment=empty?null:expeditionCases(bank);
  // Our Architect and the pair at the right first, so that their rings are never left out.
  const wave=memories(pool,empty,empty?[]:[[...lamp.dip,.137],[1.83,2.32,249.21,.081],...bank.people.dips,...close.dips]
    .sort((a,b)=>a[2]-b[2]));
  const contact=empty?null:passage(set,tools.renderer);
  const path=(empty?collect:parting)(camera,seat);
  const glass=vec();
  const relight=scene.children.filter(o=>o.isLight&&o!==glow).map(o=>[o,o.intensity]);
  const companyAt=empty?null:withCurrent(bank.fleet,swim=>{
    // Restore the complete cast on a seek back from the reverse angle.
    for(const child of bank.fleet.children)if(child.name.startsWith('architects'))child.visible=true;
    crowd(swim);
    close.at(swim,bank.lamp.position);
  },{mesh:cast.figure.mesh,course:lamp.course});
  return {...set,companyAt,equipment,course:lamp.course,contact,dispose(){contact?.dispose();set.dispose();},update({time}){
    path(time);
    const open=empty?1-fade(273.24,276.36,time):1;
    const swim=empty?time:fleetTime(time);
    lamp.at(swim,camera);
    if(!empty){
      companyAt(swim);
      equipment();
      followDive(camera,cast.figure.root.position,time);
    }
    camera.userData.focus=empty
      ? faceFocus(camera,sharp.alone,time,{lamp:bank.lamp.getWorldPosition(glass),skeptic:cast.figure})
      : faceFocus(camera,sharp.evening,time,{maker:cast.figure,...close.actors});
    if(empty){
      cast.figure.root.visible=time>=278;
      for(const [light,power] of relight)light.intensity=power*(1+open*2.76);
      sconces.illuminate(.014+.13*open);
    }
    wave(time,open);
    if(open>0&&(!contact||pool.material.uniforms.immersion.value<1))world.draw(camera,time);
    if(contact)contact.draw(swim>=drum(0),time);
    else mirror.draw(camera,[pool,rim]);
  }};
}

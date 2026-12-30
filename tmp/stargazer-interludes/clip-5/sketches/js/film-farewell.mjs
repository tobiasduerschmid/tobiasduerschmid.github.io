// The full hall and the deserted one use the same engraved landing and lens.
// The two camera paths share an exact mark, seven seconds into the reprise.
import {fade,track} from './film-architect-camera.mjs';
import {collect,parting} from './film-farewell-lens.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {stands} from './draft-kit.mjs';
import {surface} from './film-pond.mjs';
import {bearer} from './film-lamp-passage.mjs';
import {asSeen} from './film-as-seen.mjs';
import {joyAt} from './film-farewell-nearest-places.mjs';
import {nearest} from './film-farewell-nearest.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import {leaving} from './film-leaving.mjs';
import {markFor} from './film-blocking.mjs';

function familyJourney(camera,{people,above,family:{group,pair},cast:{friends}}){
  const original=group.quaternion.clone();
  // The two friends of the pair wait until those have set out, and follow with three strokes.
  const ways=friends.map((one,i)=>{
    const {position:{x,y,z},scale}=one.root, size=scale.x;
    return {size,course:swimCourse({swimmer:one,size,stations:[
      {at:225,place:[x,y,z],nose:[-.55,-.22,-.9]},
      {leave:242.4+i*.8,at:246+i*.8,place:[.82*x,y+.4,z-4.4],nose:[-.5,-.05,-1]},
      {leave:245.9+i*.8,at:249.8+i*.8,place:[.55*x,surface-1.6,z-6.2],nose:[-.8,-.8,-.5]}
    ]})};
  });
  const move=track([
    [229.25,4.24,3.02,5.15],[235.12,4.03,3.38,4.84],[240,3.90,3.26,4.73],
    [243.47,3.84,3.13,4.46],[246.33,3.09,3.35,3.68],[248.21,2.42,2.43,2.72],
    [250.48,1.34,.67,1.95],[252,.93,-1.03,1.26]
  ]);
  return time=>{
    people.at(time,camera);
    above(time);
    const away=fade(243.77,247.58,time);
    pair.pose(2.75+.45*(time-240),{lamps:.48});
    // The parent looks at the child, the child at the ring, and both could sing.
    const joy={joy:joyAt(time),wonder:.12,excite:.4,toward:camera};
    pair.big.face({...joy,lookAt:pair.little.mesh,weight:.7,show:.5*(1-away)});
    pair.little.face({...joy,wonder:.3,lookAt:[0,1.4,.5],show:.6*(1-away)});
    group.position.set(...move(time));
    group.quaternion.copy(original);
    group.rotateZ(.067*Math.sin(time-240)+.57*away);
    group.rotateX(.067*Math.sin(.9*(time-240))-.52*away);
    group.visible=time<251.87;
    friends.forEach((child,i)=>{
      const {place,nose,back,swim}=ways[i].course(time), depart=fade(242.4+i*.8,244.2+i*.8,time);
      const gone=1-fade(surface-.35,surface-1.25,place[1]);
      // Before that they look at the two who are going hand in hand.
      const wait=1-depart;
      stands(child,[place[0],place[1]+.09*wait*Math.sin(.87*time+i),place[2]],nose,back,ways[i].size*Math.max(gone,.001));
      child.swim(swim.seconds,{...swim,left:.13,right:.46+.40*depart,look:.63-.2*depart,spread:.3,
        gaze:[swim.gaze[0]-(i?.12:.20)*wait,swim.gaze[1]+.04*wait]});
      child.face({joy:joyAt(time)-.05,wonder:.12,excite:.35,toward:camera,show:.5*wait});
      child.root.visible=gone>.01;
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
  for(const dip of empty?[]:dips){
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
  const set=await leaving({...tools,marks,motion:true,seenFrom:seat=>asSeen(camera=>parting(camera,seat))},empty);
  const {camera,bank,scene}=set;
  const {pool,rim,mirror,world,seat,sconces,glow,cast}=bank;
  const crowd=empty?null:familyJourney(camera,bank);
  const close=empty?null:await nearest(scene,asSeen(own=>parting(own,seat)));
  const lamp=bearer(bank,empty);
  // Our Architect and the pair at the right first, so that their rings are never left out.
  const wave=memories(pool,empty,empty?[]:[[...lamp.dip,.137],[1.83,2.32,249.21,.081],...bank.people.dips,...close.dips]
    .sort((a,b)=>a[2]-b[2]));
  const path=(empty?collect:parting)(camera,seat);
  const relight=scene.children.filter(o=>o.isLight&&o!==glow).map(o=>[o,o.intensity]);
  return {...set,update({time}){
    path(time);
    const open=empty?1-fade(273.24,276.36,time):1;
    lamp.at(time,camera);crowd?.(time);close?.at(time,camera,bank.lamp.position);
    camera.userData.focus=empty?faceFocus(camera,sharp.alone,time,{skeptic:cast.figure}):faceFocus(camera,sharp.evening,time,{maker:cast.figure,...close.actors});
    if(empty){
      cast.figure.root.visible=time>=278;
      for(const [light,power] of relight)light.intensity=power*(1+open*2.76);
      sconces.illuminate(.014+.13*open);
    }
    wave(time,open);
    if(open>0)world.draw(camera,time);
    mirror.draw(camera,[pool,rim]);
  }};
}

// Before supper the current still carries gardeners and cargo past the
// windows. Use the city's actual curve, hoops and passenger transforms.
// The borrowed cast supplies the path, the people are the ones in this film.
import * as T from '/three/three.module.js';
import {builders} from '/js/reef-road.mjs';
import {unpacked} from '/js/reef-store.mjs';
import {company} from './film-school.mjs';

const up=new T.Vector3(0,1,0);
const cargo=9; // loads carried by reef-road
const speed=4.6;

// A near half turn separates neighbouring riders. As the path winds,
// their spacing across the current stays perpendicular to its tangent.
function places(count,length,radius) {
  const slots=count+cargo, step=length/slots;
  const angle=2*Math.PI*Math.floor(slots/2)/slots;
  const boats=[],people=[];
  for(let slot=0;slot<slots;slot++){
    const load=slot===Math.floor(boats.length*slots/cargo);
    const lane=slot*angle+.19*Math.cos(slot*4.13);
    // The narrowest ring opens to 2.67 m. Reserve the outer part
    // for the wing tips during the downstroke.
    const width=radius*(.36+.031*Math.sin(1.93*slot));
    // Leave headroom where the return climbs through its last tight
    // bend. The trailing wing is still alongside the previous hoop.
    const height=width*(Math.sin(lane)>0?.9:1);
    (load?boats:people).push({
      start:(slot+.44+.053*Math.sin(slot*2.4))*step,
      x:width*Math.cos(lane),y:height*Math.sin(lane),roll:.29*Math.sin(slot*1.66)
    });
  }
  return people.concat(boats);
}

// The original travellers still write the matrices for the moving crowd.
// Before the meal and on the abandoned reef the road itself is empty.
export function clearTraffic(scene) {
  const guides=[];
  scene.traverse(mesh=>{
    const a=mesh.geometry?.attributes;
    if(mesh.isInstancedMesh&&a.voice&&a.bones&&a.held&&mesh.userData.throwsShadow===false){
      mesh.visible=false;
      guides.push(mesh);
    }
  });
  return guides;
}

export async function traffic(scene,rest) {
  const guides=clearTraffic(scene);
  // A studio without the travelling cast can still open the garden.
  if(!guides.length)return ()=>undefined;
  if(guides.reduce((n,g)=>n+g.count,0)!==builders)throw Error('Check the city passenger count');
  const {about:{length,radius}}=await unpacked('reef-road',rest);
  const stops=places(builders,length,radius);
  const passengers=[];
  const groups=guides.map((guide,group)=>{
    const seats=Array.from({length:guide.count},()=>new T.Matrix4());
    const school=company(guide.parent,'skeptics',seats,{
      seed:40+group,strength:.37,look:.08,energy:.17,spread:.52,
      left:.093+.014*group,right:.12-.012*group,phase:2.67*group
    });
    school.name='Garden travellers '+(group+1);
    school.instanceMatrix=guide.instanceMatrix;
    school.castShadow=guide.castShadow;
    school.receiveShadow=guide.receiveShadow;
    // A new passenger enters at the upstream gate when another exits.
    // Their paths are distinct even though the renderer reuses the slot.
    const ids=school.userData.instanceKeys=[];
    const strokes=school.geometry.attributes.swimOf;
    seats.forEach((_,i)=>passengers.push({i,ids,strokes,start:strokes.getX(i)}));
    return {school,capacity:seats.length};
  });
  const across=new T.Vector3(),rise=new T.Vector3(),toward=new T.Vector3(),turn=new T.Matrix4();
  function ride({index,time,on,pose}){
    const seat=stops[index];
    const distance=seat.start+speed*time;
    const {at,ahead}=on(distance%length);
    across.crossVectors(ahead,up).normalize();
    rise.crossVectors(across,ahead);
    pose.position.copy(at).addScaledVector(across,seat.x).addScaledVector(rise,seat.y);
    if(index>=builders){
      pose.quaternion.setFromUnitVectors(up,ahead);
      return index+'@'+Math.floor(distance/length);
    }
    const {ids,i,strokes,start}=passengers[index];
    ids[i]=index+builders*Math.floor(distance/length);
    strokes.setX(i,start+time*(.37+.043*Math.sin(index*2.4)));
    // At the tight return a shoulder-first turn swings a three-metre
    // tail into the hoop. Turn about the middle of the swimmer instead.
    const spine=on(Math.max(0,distance%length-1.03*pose.scale.x));
    turn.lookAt(spine.at,toward.copy(spine.at).add(spine.ahead),up);
    pose.quaternion.setFromRotationMatrix(turn);
    pose.rotateZ(seat.roll+.09*Math.sin(.41*time+index));
  }
  return frame=>{
    // The whole town is at the meal. The later return finds it deserted.
    const daytime=frame.number<44;
    for(const {school,capacity} of groups){
      school.visible=daytime;
      school.count=frame.fineness===0?capacity/2:capacity;
      if(daytime)school.geometry.attributes.swimOf.needsUpdate=true;
    }
    return daytime?ride:undefined;
  };
}

// A launch along hundreds of distinct radii. The paths start on the
// star's shell and are observed from the gallery side of the leading sail.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';
import {lots} from './draft-kit.mjs';

const up=new T.Vector3(0,1,0);
const v=(...xyz)=>new T.Vector3(...xyz);

function departures(sun,count,seed){
  const random=lots(seed);
  const star=v(...sun.slice(0,3));
  const observer=v(19600,9130,712);
  const line=observer.clone().sub(star);
  const radius=star.length()*Math.sin(sun[3]*Math.PI/180);
  const angle=Math.asin(radius/line.length());
  const toward=line.normalize();
  const east=v(0,0,1).cross(toward).normalize();
  const north=toward.clone().cross(east);
  const people=[];
  for(let i=0;i<count;i++){
    // Irregular groups on both limbs, and some much foreshortened paths
    // over the near pole. The nearest of these overtake us on the cut.
    const around=2.3999632*i+.21*random();
    const forward=i%9===1;
    const polar=forward?.24+.37*random():.69+.86*random();
    const direction=toward.clone().multiplyScalar(Math.cos(polar))
      .addScaledVector(east,Math.sin(polar)*Math.cos(around))
      .addScaledVector(north,Math.sin(polar)*Math.sin(around));
    const tilt=.48*random()+.10;
    const aim=direction.clone().lerp(toward,tilt).normalize();
    const turn=new T.Quaternion().setFromUnitVectors(up,aim)
      .multiply(new T.Quaternion().setFromAxisAngle(up,Math.PI*random()));
    const glimpse=angle*(.945+.15*random());
    const border=observer.distanceTo(star)*Math.sin(glimpse)/Math.sin(glimpse+polar);
    const base=Math.max(radius*1.018,border);
    const size=.52+.63*random()+1.57*random()**3;
    const speed=forward?23400+16800*random():5120+31100*random()**1.67;
    const roll=(random()-.49)*.13;
    const pause=(random()-.5)*.27;
    const origin=star.clone().addScaledVector(direction,base);
    people.push({direction,turn,size,speed,pause,origin,roll});
  }
  return people;
}

function flight(sail,hulls,sun,seed){
  const crew=departures(sun,sail.count,seed);
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),bearing=new T.Quaternion();
  const pos=v(),scale=v();
  sail.frustumCulled=hulls.frustumCulled=false;
  return elapsed=>{
    for(let i=0;i<crew.length;i++){
      const {direction,turn,size,speed,pause,origin,roll}=crew[i];
      const t=elapsed-pause;
      // Every / way / downbeat. Time compressed from the launch.
      const opened=fade(-1.29,-.16,t);
      const e=.012+.988*opened;
      const road=Math.max(0,t+.61),accel=fade(-.54,.36,t);
      const distance=speed*road*(.056+.89*accel);
      pos.copy(origin).addScaledVector(direction,distance);
      rotation.copy(turn).multiply(bearing.setFromAxisAngle(up,roll*(2.9*opened+.32*road)));
      scale.set(size*e,size,size*e);
      matrix.compose(pos,rotation,scale);
      sail.setMatrixAt(i,matrix);
      hulls.setMatrixAt(i,matrix);
    }
    sail.instanceMatrix.needsUpdate=hulls.instanceMatrix.needsUpdate=true;
  };
}

export function launch(scene,main){
  const fleets=[];
  for(const [name,spec] of Object.entries(main.about.layout)){
    if(spec.squadron&&name.startsWith('Sail')){
      const leaf=scene.getObjectByName(name),body=scene.getObjectByName(name.replace('Sail','Hull'));
      fleets.push(flight(leaf,body,main.about.sun,1481+leaf.count));
    }
  }
  return elapsed=>fleets.forEach(fly=>fly(elapsed));
}

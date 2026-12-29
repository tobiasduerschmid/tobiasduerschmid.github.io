// Lanterns let the spectators follow the release, from the foot of the
// cradle to the last guide ring. The six brass roses carry the lamps.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bronze } from './materials.mjs';
import { copies, tau } from './set.mjs';
import { moments } from './launch-path.mjs';

// Height and radius at the six hoops in launch_cradle.py, in metres.
const hoops = [[-54.5,11.146],[-41,9.266],[-27.5,9.422],[-14,9.821],[-.5,10.111],[8.6,11.099]];
const smooth = T.MathUtils.smoothstep;
export function cradleLights(standing, ribs) {
  const sockets = ribs*hoops.length;
  function aim(pose,i) {
    const [y,r] = hoops[Math.floor(i/ribs)], a = tau*(i%ribs)/ribs;
    pose.position.set(r*Math.cos(a),y,r*Math.sin(a));
    pose.rotation.set(0,Math.PI/2-a,0);
  }
  const casing = new T.LatheGeometry([[.001,.28],[.51,.32],[.52,.48],[.43,.55],
    [.4,.64],[.45,.68],[.45,.75],[.37,.82],[.31,.79],[.31,.65],[.001,.65]]
    .map(([r,h])=>new T.Vector2(r,h)),32).rotateX(Math.PI/2);
  copies(standing,casing,bronze({silt:.04,scale:.85}),sockets,aim);
  const lens = new T.SphereGeometry(.34,20,12).scale(1,1,.61);
  const lamps = copies(standing,lens,new T.MeshBasicMaterial(),sockets,(pose,i)=>{
    aim(pose,i);
    pose.translateZ(.72);
  });
  const standby = new T.Color(1.5,.47,.095), free = new T.Color(.17,2.64,3.36), bulb = new T.Color();
  const feet = new T.PointLight(0xff9840,0,48,1.6);
  feet.position.set(4,-57,11);
  standing.add(feet);
  const fill = new T.PointLight(0x58deff,0,51,1.7), key = new T.PointLight(0xffab55,0,46,1.7);
  fill.position.set(14,-35,14);
  key.position.set(-11,-14,13);
  standing.add(fill,key);
  // These broad reflections stand for whole banks of lamps. They must
  // not leave three detached points of glare in the water.
  for (const reflected of [fill, key, feet]) reflected.userData.noHaze = true;
  return t=>{
    const current = smooth(t,.25,moments.free);
    const distant = 1-smooth(t,1.8,3.8);
    feet.intensity = 570+1140*current+6400*distant;
    fill.intensity = 350+338*current;
    key.intensity = 746+430*current+6200*distant;
    hoops.forEach((_,i)=>{
      const start = moments.free-2.8+i*.42;
      bulb.copy(standby).lerp(free,smooth(t,start,start+.56)).multiplyScalar(1+8*distant);
      for (let j=0;j<ribs;j++) lamps.setColorAt(i*ribs+j,bulb);
    });
    lamps.instanceColor.needsUpdate = true;
  };
}

// The brief second visit to the settlement. Use its actual houses, bridges,
// shaft and cable fittings, in the light of the afternoon of the flight.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { shapes } from './reef-store.mjs';
import { patched } from './reef-surface.mjs';
import { cityParts, houseSkin, mapPetals } from './city.mjs';
import { CHAIN, NET, chainLamp } from './detector-light.mjs';
import { shaftCables, shaftWheels } from './detector-dive.mjs';
import { standing } from './detector-array.mjs';
import { banks } from './cosmos-trench.mjs';
import { ropes } from './detector-rope.mjs';
import { halos } from './detector-water.mjs';
import { film } from './light-fineness.mjs';

// Render the same nacre, bronze, lamps and baked shadows as the first visit.
// Only the water between a surface and the camera is translucent. Two roofs
// must still completely occlude one another during the descent.
async function afternoon(uniforms, waterColour) {
  const skin = await houseSkin({value:0},uniforms);
  return patched(skin, 'afternoon', {
    uniforms:{...uniforms,day:{value:.95},relief_:{value:film.ultra ? 12 : 4}},
    fragmentDeclare:waterColour,
    fragment:{opaque_fragment:`
      float depthOf=distance(houseAt,cameraPosition);
      float left=clears*smoothstep(-38.,-14.,houseAt.y);
      if (left<.001) discard;
      vec3 seaRay=normalize(houseAt-cameraPosition);
      vec3 cover=waterColour(seaRay);
      vec3 waterPath=exp(-depthOf*vec3(.019,.014,.017));
      vec3 building=gl_FragColor.rgb;
      building*=exp(-max(0.,32.-houseAt.y)*vec3(.016,.010,.012));
      gl_FragColor.rgb=mix(cover,building,left*waterPath);`},
  });
}

// Model buffers are shared with the earlier reef scene. A trip straight to
// the detector must not change the lighting on the next visit to the city.
function copySurface(shape) {
  const own = new T.BufferGeometry();
  own.index = shape.index;
  for (const [name, values] of Object.entries(shape.attributes)) own.setAttribute(name,values);
  return own;
}

function settlement(houses, at, material, sun) {
  const row = new T.Group(), axis = new T.Vector3(-24.3,0,39.5);
  row.scale.setScalar(1.8);
  row.rotation.y = .34;
  row.position.copy(at).addScaledVector(axis.clone().applyQuaternion(row.quaternion),-row.scale.x);
  row.position.y = 1.5;
  const key = new T.DirectionalLight(0xffefb8,4.0);
  key.position.copy(sun).applyQuaternion(row.quaternion.clone().invert());
  // The lamps have their own radiance. This sky only lights the exposed shells.
  row.add(new T.HemisphereLight(0x9ceede,0x17617c,1.15), key, key.target);
  const parts = cityParts(houses.about);
  for (const [name, copies] of Object.entries(parts)) {
    // Hold one form throughout the crossing, including when the lens tips
    // down and an entire spire passes from skyline to foreground.
    if (name==='old' || name==='foot') continue;
    const groups=[[],[],[]];
    for(const copy of copies) {
      const range=Math.hypot(copy.at.x-axis.x,copy.at.z-axis.z);
      const grade=range<12 ? (film.sculpt || film.ultra ? 0 : 1) : range<26 || film.ultra ? 1 : 2;
      groups[grade].push(copy);
    }
    groups.forEach((batch,grade)=>{
      if(!batch.length) return;
      const shape=houses[name+'-'+grade];
      if(name in houses.about.deep) mapPetals(shape);
      const own=copySurface(shape);
      const placed=new T.InstancedMesh(own,material,batch.length);
      const habits=new Float32Array(batch.length*3);
      batch.forEach(({matrix,habits:hours},i)=>{
        placed.setMatrixAt(i,matrix);
        habits.set(hours,i*3);
      });
      own.setAttribute('habits',new T.InstancedBufferAttribute(habits,3));
      row.add(placed);
    });
  }
  for (const shape of [houses.links, houses.walls]) {
    const habits = new Float32Array(shape.attributes.position.count*3).fill(.6);
    const own = copySurface(shape);
    own.setAttribute('habits',new T.BufferAttribute(habits,3));
    row.add(new T.Mesh(own,material));
  }
  return row;
}

async function trench(works, shaftClear, rest) {
  const shaft = new T.Group(), fittings = new T.Group();
  const scale = 4.7, last = (NET.height+1)/scale;
  fittings.scale.setScalar(scale);
  const world = v => v.multiplyScalar(scale);
  const wheels = Array.from({length:CHAIN.many}, (_, i) => CHAIN.first-i*CHAIN.apart).filter(y => y>last).reverse();
  const {left,right,metal} = await banks(works,shaftClear,scale,rest);
  const strands = shaftCables(last);
  // Seat all twelve cut ends in a matching wheel just below the houses.
  const top = strands[0].from[1];
  const { rose, lamps } = shaftWheels(works,metal,[...wheels,top],wheels);
  const brackets = standing(works.brace,metal,[top,...wheels].map(y=>p=>p.position.set(-2.38,y,0)));
  fittings.add(rose.mesh,lamps.mesh,brackets);
  const lines = strands.map(({from,to,radius}) => ({
    from:world(new T.Vector3(...from)).toArray(), to:world(new T.Vector3(...to)).toArray(), radius:radius*scale,
  }));
  const cables = ropes(lines,{cuts:6,shaft:{scale,clear:shaftClear}});
  const evening = {value:0};
  const lights = halos(wheels.map((_,i) => ({ at:world(chainLamp(i)), size:31, strength:5.2 })),{evening});
  shaft.add(left,right,fittings,cables,lights);
  return { shaft, evening };
}

export async function revisit(at, uniforms, waterColour, rest) {
  const [houses,works,skin] = await Promise.all([
    shapes('reef-city',rest),model('deep-works'),afternoon(uniforms,waterColour),
  ]);
  const city = settlement(houses,at,skin,uniforms.sun.value);
  const shaftClear = {value:0};
  const { shaft, evening } = await trench(works,shaftClear,rest);
  const root = new T.Group();
  root.add(city,shaft);
  return { root, show(y) {
    city.visible = y>-38;
    shaftClear.value = T.MathUtils.smoothstep(-y,-27,9)*(1-T.MathUtils.smoothstep(-y,236,328));
    shaft.visible = shaftClear.value>0;
    evening.value = 1+.05*(1-shaftClear.value);
  } };
}

// Shared postures in the galleries. The layer of violet lenses is attached to the skin.
import * as T from '/three/three.module.js';
import { being, shape, palm } from './pair-builder.mjs';
import { arms } from './pair-arms.mjs';
import { livingSkin } from './pair-skin.mjs';
import { mark } from './film-swimmers.mjs';
import { growEars } from './film-listener-sign.mjs';
import { scatter } from './film-forms.mjs';
import { lots } from './draft-kit.mjs';

export function company(parent, kind, places, {
  energy=.21, spread=.75, left=.37, right=.22, strength=1, look=.6, phase=2, ordered=false, level=0, seed=15
}={}) {
  if(!places.length) return;
  const people=places.length, poses=arms(shape.about.bones), random=lots(seed);
  poses.pose(phase,{reach:right,spread,palm:0,point:0},{reach:left,spread,palm:0,point:0});
  const skin=livingSkin(poses.matrices,being(seed),palm);
  skin.simple(level===0);
  skin.material.defines.USE_INSTANCING_SCHOOL=1;
  skin.look.lampStrength.value=.38;
  mark(skin.material,kind,strength);
  if(kind==='listeners') growEars({skin},1);
  const body=level ? shape.near1 : shape.near0, many=new T.BufferGeometry();
  for(const [name,data] of Object.entries(body.attributes)) many.setAttribute(name,data);
  many.setIndex(body.index);
  const selves=Array.from({length:people},(_,i)=>being(seed+29*i));
  const attr=(name,width,values)=>many.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),width));
  for(const name of ['build','nicks','own','scar','body']) attr(name+'Of',4,selves.flatMap(one=>one[name].toArray()));
  attr('wake',1,new Array(people).fill(-1));
  attr('swimOf',4,selves.flatMap(()=>[
    phase+(ordered ? .05 : 7)*random(),energy*(.8+.3*random()),(random()-.5)*(ordered?.1:.75),look
  ]));
  const cluster=scatter(parent,many,skin.material,places);
  cluster.customDepthMaterial=skin.depth;
  cluster.customDistanceMaterial=skin.distance;
  cluster.frustumCulled=false;
  return cluster;
}

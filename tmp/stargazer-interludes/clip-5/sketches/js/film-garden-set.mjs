// A Blender edit to a lens, placement or light is picked up by the next export.
import * as T from '/three/three.module.js';
import { answer, model } from '/js/assets.mjs';
import { beam } from './film-light.mjs';
import { put, form, scatter } from './film-forms.mjs';
import { look } from './draft-kit.mjs';
import { gardenMaterial } from './film-garden-skin.mjs';

// A living bed extends well beyond the lens. Cull short runs of planted rows
// as a unit, retaining front-to-back coverage when the camera turns.
function beds(poses) {
  if(poses.length<90)return [poses];
  const groups=new Map();
  for(const pose of poses){
    const m=pose.elements, key=Math.floor(m[12]/6)+','+Math.floor(m[14]/6);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(pose);
  }
  return groups.values();
}

function layout(root,shapes,description,preview) {
  const paints=new Map();
  for(const [name,transforms] of Object.entries(description.models)){
    const spec=description.materials[name];
    if(!paints.has(spec.name))paints.set(spec.name,gardenMaterial(spec));
    const dye=paints.get(spec.name);
    const poses=transforms.map(row=>new T.Matrix4().fromArray(row));
    const grade=preview ? name.replace(/^First ripple /,'Field ').replace(/^Portrait /,'First ripple ') : name;
    const batches=preview ? beds(poses) : [poses];
    for(const batch of batches){
      const mesh=poses.length===1 ? form(root,shapes[grade],dye) : scatter(root,shapes[grade],dye,batch);
      if(poses.length===1) poses[0].decompose(mesh.position,mesh.quaternion,mesh.scale);
      mesh.name='Garden | '+name;
    }
  }
}

function fixtures(root,lights){
  const lamps=[];
  for(const item of lights){
    const {tint,from_:from,power,far,kind}=item;
    if(kind==='SUN')continue; // The surface and caustics share the city's daylight.
    const colour=new T.Color(...tint);
    const lamp=kind==='SPOT' ? beam(root,{...item,tint:colour,from})
      : put(root,new T.PointLight(colour,power,far,2),from);
    lamp.name='Garden | '+item.name;
    lamps.push(lamp);
  }
  return lamps;
}

/** Turn native mesh placements into batches, sharing the source mesh between camera stops. */
export async function furnish(scene,id,preview=false) {
  const plan=await (await answer('/assets/models/film-garden-'+id+'.json')).json();
  const parts=await Promise.all(plan.bundles.map(kind=>model('film-garden-'+kind)));
  const root=put(scene,new T.Group());
  root.name='Garden | '+id;
  const shapes=Object.assign({},...parts);
  layout(root,shapes,plan,preview);
  const lamps=fixtures(root,plan.lights);
  // The review poses are held. A moving lens can reuse each fixed lamp's shadow.
  if(preview)for(const lamp of lamps){
    if(!lamp.castShadow)continue;
    lamp.shadow.autoUpdate=false;
    lamp.shadow.needsUpdate=true;
  }
  const query=new URLSearchParams(location.search);
  const check=query.has('garden-side')||query.get('angle')==='B';
  const view=plan.cameras[check?1:0];
  return {root,lamps,lights:plan.lights, view, shapes, placed:plan.models,
    aim(camera){look(camera,view.eye,view.aim,view);}
  };
}

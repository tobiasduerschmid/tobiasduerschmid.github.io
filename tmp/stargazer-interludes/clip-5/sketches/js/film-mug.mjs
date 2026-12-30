// Mara's mug has its own transform, shared with the separate Blender prop.
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';

function glaze(name,{color,rough,metal},master){
  const base={name,userData:{shipFitting:true},color,roughness:rough,metalness:metal,side:T.DoubleSide};
  if(master && rough<.3 && rough>.15){
    return new T.MeshPhysicalMaterial({...base,clearcoat:.37,clearcoatRoughness:.22});
  }
  return new T.MeshStandardMaterial(base);
}

export async function mug(marks,{master=false,filled=true}={}){
  const shapes=await model('film-mara-mug');
  const {finishes,parts,liquid}=shapes.about;
  const materials=new Map(Object.entries(finishes).map(([name,spec])=>[name,glaze(name,spec,master)]));
  const group=new T.Group();
  group.name='Mara • Galley mug';
  group.position.fromArray(marks.mug);
  for(const [name,finish] of Object.entries(parts)){
    const prop=new T.Mesh(shapes[name],materials.get(finish));
    prop.name=name;
    prop.castShadow=prop.receiveShadow=true;
    group.add(prop);
  }
  group.userData.fill=enabled=>{
    for(const name of liquid)group.getObjectByName(name).visible=enabled;
  };
  group.userData.fill(filled);
  return group;
}

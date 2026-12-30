// The very same Blender fish folds its pectoral fins below water and spreads them in air.
import * as T from '/three/three.module.js';
import {model} from '/js/assets.mjs';
import {facing} from './draft-kit.mjs';
import {form,put,scatter} from './film-forms.mjs';
import {articulate,movingShadow} from './film-glider-surface.mjs';

const ribCount={Wing:20, Tail:23, Crest:17, Keel:11, Pelvic:9};

function surface(spec,type,controls,rig){
  const {color,metal,rough,alpha,light}=spec;
  const translucent=alpha<1&&!rig.small;
  const finish=new T.MeshStandardMaterial({
    color,metalness:metal,roughness:rough,side:T.DoubleSide,
    transparent:translucent,opacity:alpha,depthWrite:!translucent,
    emissive:color,emissiveIntensity:light,
  });
  finish.forceSinglePass=true;
  articulate(finish,controls,{...rig,type});
  return finish;
}

export async function glider(scene,{bronze=1,night=false,school}={}) {
  const small=!!school;
  const shapes=await model(small?'lagoon-glider-shoal':'lagoon-glider');
  const {finishes,groups}=shapes.about;
  const root=put(scene,new T.Group());
  root.name=small?'Channel gliders':'Glider';
  const controls={phase:{value:0},flex:{value:1},fold:{value:1},
    bronze:{value:bronze},nocturnal:{value:night?1:0}};
  const parts=[], materials=new Map();
  const depth=night?null:new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  if(depth)movingShadow(depth,controls);
  for(const names of Object.values(groups)){
    for(const [name,type] of Object.entries(names)){
      const part=name.split(/[ .]/)[0];
      const plate=part==='Operculum'||part==='Gilded',iris=part==='Iris';
      const ribs=ribCount[part]??0,key=[type,ribs,plate,iris].join(':');
      if(!materials.has(key))materials.set(key,surface(finishes[type],type,controls,
        {ribs,wing:part==='Wing',small,plate,iris}));
      const finish=materials.get(key);
      const mesh=small?scatter(root,shapes[name],finish,school):form(root,shapes[name],finish);
      mesh.name=name;
      mesh.frustumCulled=false;
      // Only the opaque silhouette interrupts the sun. The gill plates,
      // scales and clear webs do not get separate dark shadows.
      mesh.castShadow=!!depth&&(name==='Mantle'||name==='Tail');
      if(mesh.castShadow)mesh.customDepthMaterial=depth;
      if(type==='Ray')mesh.receiveShadow=false;
      parts.push(mesh);
    }
  }
  return {root,
    setPose({phase,flex=1,fold=1,position,nose,up=[0,1,0],length=1}){
      controls.phase.value=phase;
      controls.flex.value=flex;
      controls.fold.value=fold;
      if(position)facing(position,nose,up,length).decompose(root.position,root.quaternion,root.scale);
    },
    arrange(matrices){
      for(const group of parts){
        matrices.forEach((m,i)=>group.setMatrixAt(i,m));
        group.instanceMatrix.needsUpdate=true;
      }
    }
  };
}

// Native FBX point order. Pose the face in bind space, apply skin clusters, then
// light all the geometry again. No screen coordinates enter the performance.
import * as T from '/three/three.module.js';
import { markLids } from './film-crew-margin.mjs';
import { eyelashes } from './film-eyelids.mjs';
import { bodySkin,complexion } from './film-complexion.mjs';

import {defaultLibrary} from './crew/library.mjs';
import {restPose} from './crew/acting.mjs';
import {articulate} from './crew/anatomy.mjs';
import {contour} from './crew/subdivision.mjs';
import {face} from './crew/surface.mjs';
import {skinMap} from './crew/skin-map.mjs';
import {reform} from './crew/form.mjs';

export {neck,lookAtPoint,deform} from './crew/anatomy.mjs';

export async function part(file,kind='json',assets=defaultLibrary){
  const response=await fetch(assets.face(file));
  if(!response.ok)throw Error('Missing crew asset '+file);
  return response[kind]();
}

async function portrait(key,assets) {
  const map=await new T.TextureLoader().loadAsync(assets.face(key+'.png'));
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

// Keep ownership separate from the scene. A shot can put a borrowed
// prop under the hand after construction. Its geometry belongs to the shot.
function resources(root){
  const own=new Set();
  root.traverse(node=>{
    if(node.geometry)own.add(node.geometry);
    if(node.material)for(const m of [node.material].flat())own.add(m);
  });
  return own;
}

const rad=Math.PI/180;
export { readPose } from './crew/acting.mjs';

export async function performer(key,{
  master=false,light={lamp:new T.Vector3(),power:0},withHair=true,seated=false,assets=defaultLibrary,
  // What a scene lets them wear. gear: Mara's headset and Sophia's ear piece (jewellery always stays).
  // soot: the mark on Mara's cheek, 0 to 1. Both are layers; the clean person is the base.
  gear=true,soot=1
}={}){
  const [meta,buf,map,hair]=await Promise.all([
    part(key+'.json','json',assets),part(key+'.bin','arrayBuffer',assets),portrait(key,assets),
    withHair?import('./film-groom.mjs').then(({groom})=>groom(key,{master,light,gear},assets)):null
  ]);
  // The correction of depth from the side paintings (crew/form.mjs), before anything reads the head; `&form=0` leaves it out.
  await reform(key,meta,buf,assets);
  const turn=meta.turning?await portrait(key+'-turn',assets):map;
  // The baked skin map (crew/skin-map.mjs); null keeps the earlier projection of the two paintings.
  const finishes=complexion(key,meta,new Float32Array(buf,...meta.position),map,turn,light,await skinMap(key,assets),{gear,soot});
  const head=face(meta,buf,finishes),body=new T.Group(),skull=new T.Group(),root=new T.Group();
  markLids(head.mesh.geometry,meta);
  const smooth=contour(head.mesh,master,!seated);
  root.name=meta.name;
  root.add(body);
  const {costume}=await import('./film-costume.mjs');
  const clothes=await costume(key,{master,light,skin:bodySkin(finishes[0]),seated,assets});
  body.add(clothes);
  const lashes=eyelashes(meta,master,head.mesh,key);
  body.add(head.mesh,skull,lashes.mesh);
  skull.matrixAutoUpdate=false;
  if(hair)skull.add(hair);
  const eyeCenter=new T.Vector3(...meta.eyes[0]).lerp(new T.Vector3(...meta.eyes[1]),.5);
  // A mirror may follow the primary lens in the same draw. Only the
  // lighting uniforms need refreshing. Pigment stays fixed on the head.
  head.mesh.onBeforeRender=()=>{finishes[0].uniformsNeedUpdate=true;};
  const owned=resources(root);
  let released=false;
  // The film's strike() traverses every mesh, material and texture in the
  // retired scene. An independently loaded actor can also own that work.
  function release(){
    if(released)return;
    released=true;
    clothes.userData.dispose?.();
    finishes.dispose?.();
    owned.clear();
  }
  function dispose(){
    if(released)return;
    root.removeFromParent();
    for(const resource of owned)resource.dispose();
    map.dispose();
    if(turn!==map)turn.dispose();
    release();
  }
  return {root,eyeCenter,skull,anatomy:{eyes:meta.eyes,joints:meta.joints},clothes,seating:clothes.userData.seating,samples:meta.samples,
  showHead(visible){skull.visible=lashes.mesh.visible=head.mesh.visible=visible;},
  update(fields={}){
    if(!root.visible)return;
    const pose=restPose(fields);
    pose.restLids=1;
    const frames=articulate(meta,pose);
    body.rotation.y=pose.body*rad;
    body.position.y=pose.breath;
    skull.matrix.copy(frames[3]);
    skull.matrixWorldNeedsUpdate=true;
    clothes.userData.pose(frames,pose);
    finishes.dim(light.power);
    if(!head.mesh.visible)return;
    const action=head.update(pose,frames);
    smooth();
    const position=head.mesh.geometry.attributes.position;
    finishes.lids(position,frames,action);
    finishes.contact(position,action);
    lashes.follow(position,frames[3],pose.blink);
    hair?.userData.express?.(head.mesh,frames[3]);
    finishes.express?.(pose,action);
    hair?.userData.dim(light.power);
  },shade(){finishes.shade?.(head.mesh.visible?root:null);},release,dispose};
}

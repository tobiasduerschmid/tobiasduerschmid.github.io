// The director's two marks live in the Blender master for each set. They are
// static for this review. The real-time lens and the recorder read them alike.
import * as T from '/three/three.module.js';

function apply(scene,change) {
  let target=scene;
  for(const part of change.target.split('.').slice(1)) target=target?.children[Number(part)];
  if(!target)throw Error('Missing part of Blender set '+change.target);
  if(change.index!==undefined){
    if(!target.isInstancedMesh||change.index>=target.count)throw Error('Array has changed '+change.target);
    const value=new T.Matrix4();
    if(change.visible===false)value.makeScale(0,0,0);
    else value.fromArray(change.local);
    target.setMatrixAt(change.index,value);
    target.instanceMatrix.needsUpdate=true;
    target.boundingSphere=null;
    return;
  }
  if(change.local){
    target.matrix.fromArray(change.local);
    target.matrix.decompose(target.position,target.quaternion,target.scale);
    target.matrixWorldNeedsUpdate=true;
  }
  if(change.power!==undefined)target.intensity=change.power;
  if(change.visible!==undefined)target.visible=change.visible;
}

function mark(camera,view) {
  const world=new T.Matrix4().fromArray(view.world);
  world.decompose(camera.position,camera.quaternion,camera.scale);
  Object.assign(camera,{fov:view.fov,near:view.near,far:view.far});
  Object.assign(camera.userData,{focus:view.focus,aperture:view.aperture});
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

export function station(view) {
  const m=new T.Matrix4().fromArray(view.world);
  const eye=new T.Vector3().setFromMatrixPosition(m).toArray();
  const aim=new T.Vector3(0,0,-view.focus).applyMatrix4(m).toArray();
  return {eye,aim,lens:{fov:view.fov,focus:view.focus,aperture:view.aperture}};
}

export async function markFor(key) {
  const query=new URLSearchParams(location.search);
  if(query.has('author'))return;
  const reply=await fetch('/assets/clip5/sets/'+key+'.json',{cache:'no-cache'});
  if(!reply.ok)throw Error('Missing camera marks for '+key);
  const {cameras,changes}=await reply.json();
  const view=cameras[query.get('angle')]??cameras.A;
  return {view,changes};
}

/** Install placements on the geometry before the reflected environment is built. */
export function place(scene,marks) {
  for(const change of marks?.changes??[])apply(scene,change);
  scene.updateMatrixWorld(true);
}

export async function onMarks(key,make,tools) {
  const marks=await markFor(key);
  const set=await make({...tools,marks});
  if(!marks)return set;
  const update=set.update;
  set.update=frame=>{
    const result=update.call(set,frame);
    mark(set.camera,marks.view);
    return result;
  };
  return set;
}

import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/**
 * Lets KEY throw shadows on a square of 2 x EXTENT metres round AT, and everything solid in SCENE throw and take them.
 * The net of sunlight comes with the water and needs nothing here. The returned function is kept for scenes that call it.
 */
export function lightWater(scene,key,extent,{at=[0,0,0]}={}){
  const area=key.shadow.camera, middle=new T.Vector3(...at);
  const towards=key.position.clone().sub(key.target.position).normalize();
  key.target.position.copy(middle);
  key.position.copy(middle).addScaledVector(towards,80);
  if(!key.target.parent) scene.add(key.target);
  Object.assign(area,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:170});
  area.updateProjectionMatrix();
  key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  key.shadow.bias=-.0004;
  key.shadow.normalBias=extent*.0022;
  key.shadow.radius=2;
  scene.traverse(item=>{
    if(!item.isMesh||!item.material?.isMeshStandardMaterial||item.material.transparent)return;
    item.receiveShadow=true;
    item.castShadow=true;
  });
  return ()=>{};
}

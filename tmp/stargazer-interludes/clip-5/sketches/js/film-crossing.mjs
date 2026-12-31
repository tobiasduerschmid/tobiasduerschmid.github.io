// The Listeners' crossing. The held gallery and flight share one set.
//   ?crossing=quadrants|prow|horizon|vessel|glass|wing|window|gold|fleet|post|face|pilot    views of the same metre-scale assembly
import * as T from '/three/three.module.js';
import { model } from '/js/assets.mjs';
import { stage } from './film-light.mjs';
import { crossingSky } from './film-crossing-sky.mjs';
import { coatings } from './film-crossing-coatings.mjs';
import { sailFlight } from './film-sail-flight.mjs';

function light(scene, sun, capture) {
  const star = new T.DirectionalLight(new T.Color(1,.772,.456),8.4);
  star.position.set(...sun.slice(0,3)).normalize().multiplyScalar(180);
  star.castShadow=true;
  const width=capture?2048:1024;
  star.shadow.mapSize.set(width,width);
  Object.assign(star.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:140,far:340});
  star.shadow.normalBias=.034;
  star.shadow.bias=-.00017;
  const bounce = new T.DirectionalLight(new T.Color(1,.65,.36),1.44);
  bounce.position.set(0,680,0);
  scene.add(star,bounce,new T.HemisphereLight(0x829fe8,0x3d5481,.77));
  scene.userData.sun=star;
  return star;
}

function assembly(shape, material, poses) {
  if (poses.length===1) {
    const mesh=new T.Mesh(shape,material);
    mesh.applyMatrix4(new T.Matrix4().fromArray(poses[0]));
    return mesh;
  }
  const group = new T.InstancedMesh(shape,material,poses.length);
  poses.forEach((pose,i)=>group.setMatrixAt(i,new T.Matrix4().fromArray(pose)));
  return group;
}

function build(scene, models, finishes) {
  for(const [part,data] of Object.entries(models.about.layout)) {
    const shape=models[part];
    if(!shape)throw Error("Missing sail mesh "+part);
    const body=assembly(shape,finishes[data.material],data.poses);
    body.name=part;
    if(data.filaments) body.userData.filaments=data.filaments;
    // These shaders colour the real hull and panes. Position is already
    // the physical vertex, including for the translucent pressure vessel.
    if(body.material.isShaderMaterial)shape.userData.solid=true;
    const frame=!data.squadron && shape.boundingBox.max.y<150 && body.material.isMeshStandardMaterial;
    body.castShadow=frame;
    body.receiveShadow=frame;
    scene.add(body);
  }
}

function compose(camera, shot) {
  const pose=new T.Matrix4().fromArray(shot.pose);
  pose.decompose(camera.position,camera.quaternion,camera.scale);
  camera.fov=shot.fov;
  camera.userData.focus=shot.focus;
  camera.userData.aperture=.12;
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
}

export async function crossing({renderer,capture,story=false}) {
  const main=await model(capture?'crossing':'crossing-live');
  const {cameras,sun}=main.about;
  const query=new URLSearchParams(location.search), name=query.get('angle')==='B'?'aft':query.get('crossing');
  const shot=cameras[name] ?? cameras.gold;
  const {scene,camera}=stage({
    density:0,near:.75,far:5e5,
    grade:{warmth:.04,exposure:1.02,bloom:.44,vignette:.43,shade:0,lampHaze:0,grain:.54,clarity:.41}
  });
  const sky=await crossingSky(renderer,sun);
  scene.add(sky.shell);
  const key=light(scene,sun,capture);
  const finishes=coatings(sky,sun);
  build(scene,main,finishes);
  sky.illuminate(scene,finishes);
  compose(camera,shot);
  const fly=story?sailFlight(scene,camera,main,finishes):null;
  return {
    camera,scene,flight:fly,
    update(frame,adjustCamera){
      if(fly)fly(frame);
      // Paint the sky from the final lens, including any move into the hull.
      adjustCamera?.();
      sky.paint(camera,fly?3.5+.31*(frame.time-325.32):3.5);
    },
    dispose(){sky.dispose();key.shadow.dispose();}
  };
}

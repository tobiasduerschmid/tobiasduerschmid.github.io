// The stills use the same exposure, underwater haze and surface response as clip 4.
import * as T from '/three/three.module.js';
import { surroundings } from '/js/materials.mjs';
import { put, vec } from './film-forms.mjs';
import { look } from './draft-kit.mjs';

export function stage({back=0x010106,fog=0x080728,density=.014,grade={},near=.06,far=220}={}) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,16/9,near,far);
  scene.background=new T.Color(back);
  if(density>0)scene.fog=new T.FogExp2(fog,density);
  scene.userData.look={
    exposure:1.15,haze:0,density,lampHaze:.11,shade:1,reach:.72,bloom:.90,
    warmth:.88,clarity:.59,vibrance:.34,vignette:.86,grain:.71,...grade
  };
  return {scene,camera};
}

/** An aperture small enough to keep its pool under control. */
export function beam(parent,{from,to,tint,power,wide,edge=.55,far=80,map=null,shadow=0}){
  const light=put(parent,new T.SpotLight(tint,power,far,wide,edge,2),from);
  put(parent,light.target,to);
  light.map=map;
  if(shadow) {
    light.castShadow=true;
    light.shadow.mapSize.set(shadow,shadow);
    light.shadow.camera.near=.25;
    light.shadow.camera.far=far;
    light.shadow.bias=-.00015;
    light.shadow.normalBias=.012;
  }
  return light;
}

/** Fix the reflection probe at the subject, including small practical lights in its metal. */
export function still({scene,camera},renderer,{eye,aim,lens,probe=aim,reflections=.46,release=()=>{}}) {
  scene.updateMatrixWorld(true);
  const painter=new T.PMREMGenerator(renderer);
  const surroundingsMap=probe && surroundings(renderer,scene,vec(...probe),painter);
  if(surroundingsMap)scene.environment=surroundingsMap.texture;
  scene.environmentIntensity=reflections;
  return {
    scene,camera,
    update() {look(camera,eye,aim,lens);},
    dispose(){surroundingsMap?.dispose(); painter.dispose(); release();}
  };
}

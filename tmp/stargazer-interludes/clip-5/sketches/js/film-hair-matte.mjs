// Fine hair is blended over what is behind it and writes no distance: for the depth of field it lay as far away as the wall behind
// the head, and was smeared over it as a pale glow. So hair that is in focus lowers the alpha of the picture by its share of the
// point (1: no such hair, 0: nothing but hair). film-depth-of-field.mjs reads that where scene.userData.look.matte is set.
// Only the blending of alpha changes: no pass, no attribute, no texture.
import * as T from '/three/three.module.js';
import {lensOf,radiusAt} from './film-depth-of-field.mjs';

const at=new T.Vector3(),ahead=new T.Vector3();

/** 1 where the lens CAMERA is sharp at the middle of OBJECT, 0 where it is soft. Mirrors and probes have no aperture and take no part. */
function sharpness(camera,object){
  if(!(camera.userData.aperture>0))return 0;
  const {boundingSphere}=object.geometry;
  if(!boundingSphere)object.geometry.computeBoundingSphere();
  at.copy(object.geometry.boundingSphere.center).applyMatrix4(object.matrixWorld);
  const metres=at.sub(camera.getWorldPosition(ahead)).dot(camera.getWorldDirection(ahead));
  const radius=Math.abs(radiusAt(lensOf(camera),metres));
  // Radius of the disc in points of a picture 1944 high, whatever size is drawn, so that a small window shows the same.
  return 1-T.MathUtils.smoothstep(radius*1944,1.7,2.5);
}

/** Lets a hair material whose alpha is its share of a point mark that share. */
export function marksMatte(material){
  const before=material.onBeforeRender;
  if(!material.transparent){
    // Hair drawn as covered samples replaces the colour as before; only its alpha is blended.
    material.blending=T.CustomBlending;
    material.blendSrc=T.OneFactor;
    material.blendDst=T.ZeroFactor;
  }
  material.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
    before.call(material,renderer,scene,camera,geometry,object,group);
    const sharp=sharpness(camera,object);
    material.blendAlpha=1-sharp;
    material.blendSrcAlpha=sharp?T.ConstantAlphaFactor:material.transparent?T.ZeroFactor:T.OneFactor;
    material.blendDstAlpha=sharp?T.OneMinusSrcAlphaFactor:material.transparent?T.OneFactor:T.ZeroFactor;
  };
  return material;
}

/** Light and glass before the hair must not wipe its mark out: every see-through material under ROOT leaves the alpha of the picture alone. */
export function keepMatte(root){
  root.traverse(node=>{
    for(const m of [node.material??[]].flat()){
      if(m.blending===T.CustomBlending||m.blending===T.NoBlending||!m.transparent&&m.blending===T.NormalBlending)continue;
      if(m.blending!==T.NormalBlending&&m.blending!==T.AdditiveBlending)continue;
      m.blendSrc=m.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;
      m.blendDst=m.blending===T.AdditiveBlending?T.OneFactor:T.OneMinusSrcAlphaFactor;
      m.blendSrcAlpha=T.ZeroFactor;
      m.blendDstAlpha=T.OneFactor;
      m.blending=T.CustomBlending;
    }
  });
}

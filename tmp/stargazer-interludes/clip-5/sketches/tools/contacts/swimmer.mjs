// Position-only transform feedback from the production shader. Compiling once
// per shader variant lets the whole cast reuse the same small program.
import * as T from '/three/three.module.js';
import {swimming} from '/js/pair-stroke.mjs';
import {swimming as current} from '/js/builder-stroke.mjs';
import {components} from '../sets/pose.mjs';
import {swimmerParts} from './skin.mjs';
import {feedback} from './feedback.mjs';

const skins=new WeakMap(), uniforms=new WeakMap();
function sourceOf(braced,school,strokeCode) {
  const stroke=(school?'#define USE_INSTANCING\n':'')+strokeCode;
  return (braced?'#define BRACED_WRISTS\n':'')+'#define attribute in\nin vec3 position; out vec3 place;\n'
    +stroke+'void main(){vec3 n;pose(position,vec3(0.,1.,0.),place,n);gl_Position=vec4(place,1.);}';
}

function reader(mesh,u) {
  const g=mesh.geometry, a=g.attributes;
  // The original rig appears both on the reef and alone in the ship's
  // viewing glass. Only the newer rig articulates the cradle of a wing.
  const source=sourceOf(mesh.material.defines?.BRACED_WRISTS,mesh.isInstancedMesh,u.cradle?swimming:current);
  const {gl,location,bind,use,read}=feedback(g,source,['position','bones','held']);
  const rows=a.swimOf?['swimOf','buildOf','nicksOf'].map(name=>({
    attr:a[name],buffer:bind(name,true)
  })):[];
  const tex=gl.createTexture(), image=u.strokes.value.image;
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,image.width,image.height,0,gl.RGBA,gl.FLOAT,image.data);
  const bones=new Float32Array(16*50), matrix=location('bonesOf[0]'), child=location('child');
  const fields=['swim','build','nicks','laid','cradle'].map(name=>[location(name),name]);
  function pose(values,count) {
    use();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const {attr,buffer} of rows){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,components(attr),gl.DYNAMIC_DRAW);
    }
    for(const [key,name] of fields){
      if(!key)continue;
      if(!values[name])throw Error('Missing swimmer pose uniform '+name+' on '+mesh.name);
      const v=values[name].value.toArray();
      if(v.length===2)gl.uniform2fv(key,v);
      else gl.uniform4fv(key,v);
    }
    if(child)gl.uniform1f(child,values.child?.value??0);
    values.bonesOf.value.forEach((m,i)=>bones.set(m.elements,i*16));
    gl.uniformMatrix4fv(matrix,false,bones);
    return read(count);
  }
  return {parts:swimmerParts(g),pose};
}

export function school(mesh){
  const material=mesh.material;
  if (!uniforms.has(material)) {
    const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(s);
    uniforms.set(material,s.uniforms);
  }
  const u=uniforms.get(material);
  if(!u?.bonesOf) throw Error('Unrecognised swimmer rig '+mesh.name);
  let variants=skins.get(mesh.geometry);
  if(!variants)skins.set(mesh.geometry,variants=new Map());
  const kind=[!!u.cradle,!!mesh.isInstancedMesh,!!material.defines?.BRACED_WRISTS].join('/');
  if(!variants.has(kind))variants.set(kind,reader(mesh,u));
  const {parts,pose}=variants.get(kind);
  const stride=mesh.geometry.attributes.position.count*3;
  const all=pose(u,mesh.isInstancedMesh?mesh.count:1);
  return id=>({parts,positions:all.subarray(id*stride,(id+1)*stride)});
}

export function swimmer(mesh,id=0){
  return school(mesh)(id);
}

// Position-only transform feedback from the production shader. Compiling once
// per shader variant lets the whole cast reuse the same small program.
import * as T from '/three/three.module.js';
import {swimming} from '/js/pair-stroke.mjs';
import {swimming as current} from '/js/builder-stroke.mjs';
import {components} from '../sets/pose.mjs';
import {swimmerParts} from './skin.mjs';
import {feedback} from './feedback.mjs';

const skins=new WeakMap(), uniforms=new WeakMap();
function sourceOf(mesh,u) {
  const defines=mesh.material.defines??{};
  const flags=['BRACED_WRISTS','LISTENERS'].filter(name=>defines[name]);
  if(mesh.isInstancedMesh)flags.push('USE_INSTANCING');
  // The depth pass carries the same animation as the visible skin, including
  // the per-instance gestures substituted by film-people. The older camera
  // operator and some stand-ins have no custom shadow pass.
  let pose=u.cradle?swimming:current;
  if(mesh.customDepthMaterial){
    const marker='// begin depth pass';
    const pass={uniforms:{},vertexShader:marker+'\n#include <begin_vertex>',fragmentShader:''};
    mesh.customDepthMaterial.onBeforeCompile(pass);
    const prefix=pass.vertexShader.split(marker)[0];
    if(prefix.includes('void pose('))pose=prefix;
  }
  return flags.map(name=>'#define '+name+'\n').join('')+'#define attribute in\nin vec3 position; out vec3 place;\n'
    +pose+'void main(){vec3 n;pose(position,vec3(0.,1.,0.),place,n);gl_Position=vec4(place,1.);}';
}

function reader(mesh,u) {
  const g=mesh.geometry;
  return {parts:swimmerParts(g),pose:poseReader(g,u,sourceOf(mesh,u),['position','bones','held'])};
}

export function poseReader(g,u,source,attributes) {
  const a=g.attributes;
  const {gl,location,active,bind,use,read}=feedback(g,source,attributes);
  const dynamic=attributes.length===0?bind('position'):null;
  const rows=Object.keys(a).filter(name=>a[name].isInstancedBufferAttribute&&active(name)).map(name=>({
    attr:a[name],buffer:bind(name,true)
  }));
  const tex=gl.createTexture(), image=u.strokes.value.image;
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,image.width,image.height,0,gl.RGBA,gl.FLOAT,image.data);
  const bones=new Float32Array(16*50), child=location('child');
  const matrices=['bonesOf','gestureOf'].map(name=>[location(name+'[0]'),name]);
  const fields=Object.keys(u).filter(name=>u[name].value?.toArray).map(name=>[location(name),name]);
  const arms=location('armsNow[0]'),tails=location('tailDirections[0]');
  function pose(values,count) {
    use();
    if(dynamic){
      gl.bindBuffer(gl.ARRAY_BUFFER,dynamic);
      gl.bufferData(gl.ARRAY_BUFFER,a.position.array,gl.DYNAMIC_DRAW);
    }
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const {attr,buffer} of rows){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,components(attr),gl.DYNAMIC_DRAW);
    }
    for(const [key,name] of fields){
      if(!key)continue;
      if(!values[name])throw Error('Missing swimmer pose uniform '+name+' on '+g.name);
      const v=values[name].value.toArray();
      if(v.length===2)gl.uniform2fv(key,v);
      else if(v.length===3)gl.uniform3fv(key,v);
      else gl.uniform4fv(key,v);
    }
    if(tails)gl.uniform4fv(tails,values.tailDirections.value.flatMap(v=>v.toArray()));
    if(arms)gl.uniform3fv(arms,values.armsNow.value.flatMap(v=>v.toArray()));
    if(child)gl.uniform1f(child,values.child?.value??0);
    for(const [key,name] of matrices)if(key){
      values[name].value.forEach((m,i)=>bones.set(m.elements,i*16));
      gl.uniformMatrix4fv(key,false,bones);
    }
    return read(count);
  }
  return pose;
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
  const kind=[!!u.cradle,!!mesh.isInstancedMesh,!!material.defines?.BRACED_WRISTS,!!material.defines?.LISTENERS,!!u.gestureOf,u.tailDirections?.value.length??0].join('/');
  if(!variants.has(kind))variants.set(kind,reader(mesh,u));
  const {parts,pose}=variants.get(kind);
  const stride=mesh.geometry.attributes.position.count*3;
  const all=pose(u,mesh.isInstancedMesh?mesh.count:1);
  return id=>({parts,positions:all.subarray(id*stride,(id+1)*stride)});
}

export function swimmer(mesh,id=0){
  return school(mesh)(id);
}

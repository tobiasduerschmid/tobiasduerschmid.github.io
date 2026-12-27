// Thousands of galaxies, as a long look into the depth of space shows them: small smudges of all shapes and ages, most of them faint.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

/** Strewn in a box whose middle and size are given in the units of the scene. */
export function createFarGalaxies({ count = 5200, middle = [0, 0, 0], size = [100, 60, 120] } = {}) {
  const random = sequence(4711), square = new T.PlaneGeometry(2, 2), shape = new T.InstancedBufferGeometry();
  shape.index = square.index;
  shape.setAttribute('position', square.attributes.position);
  shape.setAttribute('place', new T.InstancedBufferAttribute(Float32Array.from({ length:count*3 }, (_, i) => middle[i%3]+(random()-.5)*size[i%3]), 3));
  shape.setAttribute('own', new T.InstancedBufferAttribute(Float32Array.from({ length:count*4 }, random), 4));
  shape.instanceCount = count;
  const uniforms = { brightness:{value:0}, pixels:{value:1000} };
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms, transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`
      in vec3 place; in vec4 own;
      uniform float brightness, pixels;
      out vec2 at; out vec3 light; flat out float spiral; flat out float turn;
      void main(){
        vec4 eye=modelViewMatrix*vec4(place,1.);
        float far=-eye.z, big=(.05+.30*pow(own.x,7.))*(.7+.6*own.y), least=1.6*far/pixels, wide=max(big,least);
        float flat_=mix(.16,1.,own.y), a=own.z*6.2831853, c=cos(a), s=sin(a);
        vec2 reach=position.xy*wide*vec2(1.,max(flat_,least/wide));
        at=position.xy; spiral=step(.45,own.w); turn=own.x*40.;
        eye.xy+=mat2(c,s,-s,c)*reach;
        gl_Position=projectionMatrix*eye;
        vec3 old=vec3(1.25,.72,.36), young=vec3(.55,.78,1.25);
        light=mix(old,young,smoothstep(.25,.85,own.w))*brightness*(.10+1.1*pow(own.x,5.))*pow(big/wide,1.3)*smoothstep(1.5,7.,far);
      }`,
    fragmentShader:`
      in vec2 at; in vec3 light; flat in float spiral; flat in float turn;
      out vec4 color;
      void main(){
        float r=length(at), edge=max(0.,1.-r); edge*=edge;
        float arms=1.+spiral*.75*cos(2.*atan(at.y,at.x)+turn-7.*log(r+.08));
        color=vec4(light*edge*(.45*arms+1.5*exp(-r*7.))+vec3(1.1,.75,.45)*dot(light,vec3(.33))*exp(-r*11.)*1.5*edge,0.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, _, camera) => {
    uniforms.pixels.value = renderer.getCurrentViewport(new T.Vector4()).w*camera.projectionMatrix.elements[5]*.5;
    mesh.material.uniformsNeedUpdate = true;
  };
  return Object.assign(mesh, { uniforms });
}

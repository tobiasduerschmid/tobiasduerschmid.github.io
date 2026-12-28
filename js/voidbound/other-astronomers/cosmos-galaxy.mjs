// A ray through the gas and dust, plus individual stars at their own
// depths. Both use the same world units and the same spiral pattern.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { turbulence } from './cosmos-fog.mjs';
import { spiral } from './cosmos-spiral.mjs';
import { bounds,volume } from './cosmos-nebula.mjs';
import { population,pointSpread } from './cosmos-starlight.mjs';

/** A unit-radius galaxy. An optional EPOCH evolves the forming system
 * on the astronomer's table. The others are already mature. */
export async function createGalaxy({ order=0, kind='grand', dusty=1, epoch }={}) {
  const structure=spiral(kind), group=new T.Group();
  const options={
    glslVersion:T.GLSL3, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor,
    defines:epoch ? { FORMING:1 } : {},
  };
  const brightness={ value:1 };
  const shared={ brightness, dusty:{value:dusty}, epoch:epoch ?? {value:7}, fog:{value:await turbulence()} };
  const body=new T.Mesh(new T.BoxGeometry(2.12,2.12,.84), new T.ShaderMaterial({
    ...options, side:T.BackSide, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ ...shared, pixel:{value:.001}, clipAt:{value:.001}, steps:{value:20} },
    vertexShader:bounds, fragmentShader:structure+volume,
  }));
  // Each instance adds 8192 stars. The vertex shader reconstructs the same
  // 3D distribution on a backwards seek without storing a catalogue.
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*8192),3));
  const travel={ value:new T.Matrix4() }, interval={ value:0 }, sweep={ value:0 };
  const stars=new T.Points(geometry,new T.ShaderMaterial({
    ...options, blendDst:T.OneFactor,
    uniforms:{ ...shared, pixels:{value:1}, gain:{value:1}, travel, interval, sweep },
    vertexShader:structure+population, fragmentShader:pointSpread,
  }));
  stars.frustumCulled=false;
  body.renderOrder=order;
  stars.renderOrder=order+.5;
  group.add(body,stars);
  const size=new T.Vector4();
  const scale=(renderer,camera)=>renderer.getCurrentViewport(size).w*camera.projectionMatrix.elements[5]*.5;
  body.onBeforeRender=(renderer,_,camera)=>{
    const u=body.material.uniforms;
    u.pixel.value=1/scale(renderer,camera);
    u.clipAt.value=camera.near/group.scale.x;
    body.material.uniformsNeedUpdate=true;
  };
  stars.onBeforeRender=(renderer,_,camera)=>{
    stars.material.uniforms.pixels.value=scale(renderer,camera);
    stars.material.uniformsNeedUpdate=true;
  };
  function setFineness(level){
    const hero=kind==='grand'||kind==='barred';
    body.material.uniforms.steps.value=opticsSize([10,16,22][level],hero?52:38);
    geometry.instanceCount=opticsSize([4,9,16][level],hero?56:24);
    stars.material.uniforms.gain.value=Math.pow(42/geometry.instanceCount,.81);
  }
  setFineness(2);
  // Between spacetime samples, account for camera travel and the turn
  // of the entire system. A seek never depends on the last frame drawn.
  function expose(view,seconds,angle){
    travel.value.copy(view);
    interval.value=seconds;
    sweep.value=angle;
  }
  return Object.assign(group,{ brightness,setFineness,expose });
}

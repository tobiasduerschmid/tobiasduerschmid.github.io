// A denser layer of water gathers on the floor of the hall. The instrument is
// sunk beneath it. A visitor can swim over the edge without going through a door.
import * as T from '/three/three.module.js';
import { picture, model } from '/js/assets.mjs';
import { bronze, sand, rock, glass } from '/js/materials.mjs';
import { vec, tau, form, put, grow, pose, skin, scatter } from './film-forms.mjs';
import { interfaceMesh, throughBrine } from './film-halocline.mjs';
import { lots, look } from './draft-kit.mjs';

export const surface=1.58;
export const depth=3.6;
const radius=a=>10.9+.31*Math.sin(3*a+2)+.19*Math.cos(5*a)+.47*Math.sin(2*a)-.21*Math.cos(8*a-.49);
export const shore=(a,d=0,h=0)=>{
  const r=radius(a)+d;
  return [r*Math.cos(a)*1.12,surface+h,-r*Math.sin(a)*.89];
};
const smooth=(lo,hi,d)=>T.MathUtils.smoothstep(d,lo,hi);
function bank(a,d) {
  // Each flood leaves a little beach, a raised lip, a second line of pebbles and older silt.
  const flaws=.016*Math.cos(53*a+d*6)+.034*Math.sin(26*a+d*1.4)+.018*Math.cos(90*a-d*7);
  const wrack=.108*Math.sin(5*a+.5*d)+.019*Math.sin(46*a+1.38*Math.cos(70*a));
  const cut=.20*smooth(-.06,.38,d)-.175*smooth(.43,1.1,d);
  const drift=.055*Math.sin(9*d+1.5*Math.sin(15*a)+Math.cos(32*a)+.8*Math.cos(9*a))+.023*Math.sin(16*d+1.7*Math.sin(16*a));
  return -.15+cut+.36*smooth(.1,2.95,d)+drift+flaws+.14*Math.sin(3*a+d*.7)+wrack
    -1.6*(1-smooth(-.86,.09,d))+.94*smooth(6,16,d);
}

export async function basin(parent,{quality='stage',age=0}={}) {
  const rim=put(parent,new T.Group());
  rim.name='The old strand';
  const weathered=bronze({scale:.53,silt:.29+.43*age,roughness:.81,wear:.86});
  const bright=bronze({scale:.22,silt:.04+.52*age,wear:1.18,metalness:.75,roughness:.62});
  const bed=sand({scale:1.12,color:0x65575b,roughness:.84,side:T.DoubleSide});
  const crust=rock({scale:.66,color:0x655b68,silt:.47});
  const belt=quality==='close'?768:456;
  form(rim,skin(166,belt,(u,v)=>{
    const d=-.85+18*u**2, a=v*tau;
    return shore(a,d,bank(a,d));
  }),bed);
  // A shallow quartz shelf under the sand. Its edges are grown in a dozen arcs, without a raised frame.
  const random=lots(613), grit=[], gravel=[], clasps=[], caps=[];
  for(let i=0;i<2200;i++) {
    const a=random()*tau,d=random()**3*2.8-.3+.28*Math.sin(9*a);
    const r=.018+.16*random()**5, h=bank(a,d);
    const xyz=shore(a,d,h-.09*r);
    (i%6===2?grit:gravel).push(pose(xyz,[random()*.44,a,random()*.26],[r*1.67,r*.59,r]));
  }
  scatter(rim,new T.IcosahedronGeometry(1,1),crust,gravel);
  scatter(rim,new T.IcosahedronGeometry(1,1),weathered,grit);
  for(let i=0;i<12;i++){
    const middle=i*tau/12, edge=middle-.057, high=.083+.052*Math.cos(4*middle);
    const hub=shore(middle,.11,high);
    clasps.push(pose(hub,[-Math.PI/2,middle,0,'YXZ'],[.59,.59,.59]));
    caps.push(pose(shore(middle,.11,high+.14),[0,middle,0],[.197,.09,.197]));
    for(let strand=0;strand<3;strand++) {
      const way=Array.from({length:35},(_,k)=>{
        const a=edge+.623*k/34, t=15*a+strand*tau/3;
        return shore(a,.29+.14*Math.cos(t),.04+.081*Math.sin(t)+.045*Math.cos(4*a));
      });
      grow(rim,strand===1?bright:weathered,way,t=>.031+.026*Math.cos(t*6.28)**4,{steps:58,sides:9});
    }
  }
  const sculpt=await model('film-clasp');
  scatter(rim,sculpt[quality],weathered,clasps);
  scatter(rim,new T.SphereGeometry(1,32,16),glass({thick:1.3}),caps);
  return rim;
}

/** Compute a real reflected view, including all bodies, lamp, galleries and equipment above the liquid.
 * It is only needed once for a fixed pose. The reflection pass has its own depth buffer. */
export function reflection(renderer,above,{eye,aim,lens},width) {
  const camera=new T.PerspectiveCamera(lens.fov,16/9,.08,140);
  const inverted=([x,y,z])=>[x,2*surface-y,z];
  look(camera,inverted(eye),inverted(aim),lens);
  camera.up.set(0,-1,0);
  camera.lookAt(...inverted(aim));
  camera.updateMatrixWorld();
  const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const target=new T.WebGLRenderTarget(width,Math.round(width*9/16),{type:T.HalfFloatType});
  const direction=vec(),up=vec();
  function draw(view,omit=[]){
    if(view){
      camera.fov=view.fov;
      camera.updateProjectionMatrix();
      camera.position.copy(view.position);
      camera.position.y=2*surface-view.position.y;
      view.getWorldDirection(direction);
      direction.y*=-1;
      camera.up.copy(up.set(0,1,0).applyQuaternion(view.quaternion));
      camera.up.y*=-1;
      camera.lookAt(direction.add(camera.position));
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    }
    const current=renderer.getRenderTarget();
    const visible=omit.map(body=>body.visible);
    try{
      for(const part of omit)part.visible=false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(above,camera);
    }finally{
      renderer.setRenderTarget(current);
      omit.forEach((body,i)=>{body.visible=visible[i];});
    }
  }
  draw();
  return {matrix,target,draw};
}

export async function liquid(parent,mirror,{source,light=1,world=null,reflectionGain=1,remnant=0}) {
  const waves=await picture('listeners-ripples');
  const uniforms={
    waves:{value:waves},reflected:{value:mirror.target.texture},project:{value:mirror.matrix},
    spring:{value:vec(...source)},flux:{value:light},sheen:{value:reflectionGain},
    brineTime:{value:0},crossings:{value:new Float32Array(6*4)},opening:{value:world?1:0},remnant:{value:remnant}
  };
  if(world) {
    uniforms.openWater={value:world.texture};
    uniforms.tilt={value:world.tilt};
  }
  const film=new T.ShaderMaterial({
    defines:world?{VIEW_BELOW:1}:{},uniforms,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:interfaceMesh,fragmentShader:throughBrine
  });
  // Signed distance to the irregular shelf is kept at each vertex, including
  // the part of the meniscus that is partially hidden by pockets of sand.
  const boundary=[];
  const geometry=skin(108,384,(u,v)=>{
    const a=v*tau,r=radius(a), end=world?1.02:.29;
    const d=u*(r+end)-r;
    boundary.push(.235-d);
    return shore(a,d);
  });
  geometry.setAttribute('boundary',new T.Float32BufferAttribute(boundary,1));
  const boundaryMesh=form(parent,geometry,film);
  boundaryMesh.name=world?'Open water':'Still water';
  boundaryMesh.renderOrder=53;
  return waves;
}

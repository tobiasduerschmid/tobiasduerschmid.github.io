// The small field inside the pond is still a 3D set. The cutting passes into
// it in the same position and orientation, viewed through the denser liquid.
import * as T from '/three/three.module.js';
import {sea} from './film-sea.mjs';
import {forest,sprig} from './film-seagrass.mjs';
import {fade} from './film-architect-camera.mjs';
import {put} from './film-forms.mjs';

export async function seedWorld(tools,pool) {
  const {renderer,capture}=tools;
  const width=Math.min(2816,capture?.width??(capture?1664:960));
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const horizon=await sea(tools,{eye:[.18,.64,1.74],aim:[.21,2.5,-10.26],lens:{fov:55,focus:29}});
  const shallows=new T.Scene();
  const settle=forest(shallows);
  const below=sprig(shallows);
  const edge=new T.Plane(new T.Vector3(0,-1,0),1.58);
  below.root.traverse(obj=>{if(obj.material)obj.material.clippingPlanes=[edge];});
  const sun=put(shallows,new T.DirectionalLight(0xf0ffd3,2.8),[6,7,-4.1]);
  put(shallows,new T.HemisphereLight(0xb6f6ef,0x284d2c,.71));
  const film=pool.material,tilt=new T.Matrix4();
  // Activating this variant keeps the transmission and silt model identical
  // to that of the departure, including the small internal waves.
  film.defines={...film.defines,VIEW_BELOW:1};
  film.uniforms.openWater={value:target.texture};
  film.uniforms.tilt={value:tilt};
  film.uniforms.handoff={value:0};
  film.fragmentShader='uniform float handoff; uniform vec4 crossings[6];\n'+film.fragmentShader.replace(
    'vec3 light=texture2D(openWater,wrapped).rgb;',
    'vec3 light=texture2D(openWater,mix(wrapped,there+.31*(shift+.013*whirl.xy),handoff)).rgb;')
    .replace('gl_FragColor=vec4(color,cover);',`
      float t0=max(0.,brineTime+.06);
      vec2 toward=place.xz-crossings[0].xy+.039*whirl.xy;
      float d0=length(toward)-.67*t0;
      float ring=exp(-d0*d0/(.023+.06*t0))+.24*exp(-1.13*length(toward));
      float rippleEdge=.14+.86*pow(.5+.5*cos(28.*d0+1.91*whirl.z),3.);
      float strain=clamp(.79+1.36*grain.r-.53*whirl.y,.25,1.8);
      float stir=smoothstep(-.25,.22,brineTime)*exp(-t0*1.19);
      color+=vec3(.19,.67,.37)*stir*ring*rippleEdge*strain;
      gl_FragColor=vec4(color,cover);`);
  film.needsUpdate=true;
  const u=film.uniforms;
  const lens=new T.PerspectiveCamera();
  function draw(camera,t,cutting){
    const green=t>=223.85;
    const threshold=fade(217.35,218.68,t);
    const factor=green?.68*fade(223.85,224.71,t):(.69+.31*fade(207.41,210.06,t))*(1-threshold);
    u.opening.value=factor;
    u.brineTime.value=t-214.21;
    u.handoff.value=fade(211.9,213.65,t)*(1-fade(216.79,218.68,t));
    u.crossings.value.set([.06,3.49,.11,.073],0);
    if(factor<.001)return;
    below.root.visible=!green&&t>213.19&&t<218.55;
    below.root.position.copy(cutting.position);
    below.root.quaternion.copy(cutting.quaternion);
    below.root.scale.copy(cutting.scale);
    if(below.root.visible)below.sway(t);
    lens.copy(camera);
    lens.fov=2*Math.atan(1.19*Math.tan(camera.fov*Math.PI/360))*180/Math.PI;
    lens.updateProjectionMatrix();lens.updateMatrixWorld();
    tilt.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
    settle(t-223.85);
    sun.color.setHex(green?0xd1fc5f:0xdffebd);
    horizon.update({time:193+(t-213.18)*.84});
    const previous=renderer.getRenderTarget(),clear=renderer.autoClear,old=renderer.localClippingEnabled;
    try{
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(horizon.scene,horizon.camera);
      renderer.autoClear=false;
      renderer.localClippingEnabled=true;
      renderer.clearDepth();
      renderer.render(shallows,lens);
    }finally{
      renderer.localClippingEnabled=old;
      renderer.autoClear=clear;
      renderer.setRenderTarget(previous);
    }
  }
  return {draw,dispose(){
    target.dispose();horizon.dispose();
    for(const root of [shallows,horizon.scene])root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }};
}

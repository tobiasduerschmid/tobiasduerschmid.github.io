// Both sides of a crossing are live lenses. A bank of cloud and the moving
// waterline determine which parts of each lens can be seen during the overlap.
import * as T from '/three/three.module.js';
import {picture} from '/js/assets.mjs';

export async function waterCrossing({renderer,capture,fineness=2}) {
  const width=capture?.width??[768,1280,1920][fineness];
  const texture=await picture('listeners-ripples');
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType});
  const phase={value:0},rising={value:0};
  const front=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{last:{value:target.texture},waves:{value:texture},phase,rising},
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 fromLens;
      void main(){fromLens=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 fromLens;
      uniform sampler2D last,waves;
      uniform float phase,rising;
      void main(){
        vec2 uv=fromLens;
        vec2 q=(uv-.5)*vec2(1.77778,1.);
        vec3 curl=texture2D(waves,q*.16+vec2(.15,.67)+vec2(.028,-.14)*phase).rgb-.5;
        vec3 veil=texture2D(waves,q*.36+.051*curl.xy+vec2(.72,.17)-.014*phase).rgb-.5;
        float passing=sin(3.14159265*phase);
        float y=uv.y-.5+passing*(.107*curl.x+.081*veil.r+.037*sin(12.4*q.x));
        float altitude=phase-.5+mix(-.234,.74,rising)*y;
        float width=mix(.51,.18,rising);
        float incoming=smoothstep(-width,width,altitude);
        vec2 bend=(curl.xy+.21*veil.xy)*.052*passing;
        vec3 c=texture2D(last,clamp(uv+bend,0.,1.)).rgb;
        float film=exp(-abs(altitude)*mix(5.,29.,rising))*passing;
        vec3 frost=mix(vec3(.39,.71,.763),vec3(1.16,.845,.54),rising);
        c=mix(c,frost,.63*film*(.77+.21*curl.b));
        gl_FragColor=vec4(c,1.-incoming);
      }`
  }));
  front.name='Crossing the surface';
  front.renderOrder=9999;
  front.frustumCulled=false;
  const clear=()=>front.removeFromParent();
  function blend(left,right,factor,emerge){
    const before=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(left.scene,left.camera);
    }finally{renderer.setRenderTarget(before);}
    phase.value=factor;
    rising.value=Number(emerge);
    right.scene.add(front);
  }
  return {blend,clear,dispose(){
    clear();
    target.dispose();front.geometry.dispose();front.material.dispose();
  }};
}

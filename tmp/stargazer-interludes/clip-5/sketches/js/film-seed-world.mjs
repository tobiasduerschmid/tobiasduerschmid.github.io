// The small field inside the pond is still a 3D set. The cutting passes into
// it in the same position and orientation, viewed through the denser liquid.
import * as T from '/three/three.module.js';
import {sea} from './film-sea.mjs';
import {floatingGarden,sprig} from './film-seagrass.mjs';
import {look} from './film-optics.mjs';
import {fade} from './film-architect-camera.mjs';
import {put} from './film-forms.mjs';
import {entry,crossing} from './film-offering.mjs';

export async function seedWorld(tools,pool) {
  const {renderer,capture}=tools;
  const width=Math.min(3072,capture?.width??(capture?1664:1280));
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType,
    depthTexture:new T.DepthTexture(width,width*9/16),minFilter:T.LinearFilter});
  const garden=floatingGarden();
  const horizon=await sea(tools,{eye:[.18,.64,1.74],aim:[.21,2.5,-10.26],lens:{fov:55,focus:29}},
    {visitor:garden});
  garden.lightFrom(horizon.scene.getObjectByName('Sea of Paradise').material);
  const shallows=new T.Scene();
  const below=sprig(shallows,pool,false);
  put(shallows,new T.DirectionalLight(0xfff4cc,3.34),[6,7,-4.1]);
  put(shallows,new T.HemisphereLight(0xb6f6ef,0x284d2c,.71));
  const film=pool.material,tilt=new T.Matrix4();
  // Activating this variant keeps the transmission and silt model identical
  // to that of the departure, including the small internal waves.
  film.defines={...film.defines,VIEW_BELOW:1};
  film.uniforms.openWater={value:target.texture};
  film.uniforms.underDepth={value:target.depthTexture};
  film.uniforms.nearFar={value:new T.Vector2()};
  film.uniforms.tilt={value:tilt};
  film.uniforms.handoff={value:0};
  film.fragmentShader=`
    uniform float handoff;
    uniform vec4 crossings[6];
    uniform sampler2D underDepth;
    uniform vec2 nearFar;
    float bladeDepth(vec2 point,float eyeZ,float angle){
      float sampleZ=texture2D(underDepth,point).r;
      float range=nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,sampleZ);
      return (range-eyeZ)*angle;
    }\n`+film.fragmentShader
    .replace('vec4 sight=tilt*vec4(place,1.);','if(opening>0.){vec4 sight=tilt*vec4(place,1.);')
    .replace(
    'vec3 light=texture2D(openWater,wrapped).rgb;',`
      // Zero excursion at the interface, increasing gradually with immersion.
      // Keep the portion on our side crisp and let the ripple bend the rest.
      float meadow=smoothstep(8.,9.,brineTime);
      float draft=meadow>0.?2.:bladeDepth(there,sight.w,mu);
      vec2 refracted=there+(.03+.14*meadow)*smoothstep(.025,1.8,draft)*(shift+.013*whirl.xy);
      vec3 light=texture2D(openWater,mix(wrapped,refracted,handoff)).rgb;
      vec3 tips=light;`)
    .replace('cover=mix(cover,.51+.473*shore,opening);',`
      cover=mix(cover,.51+.473*shore,opening);
      float wet=1.-smoothstep(-.017,.22,draft);
      float fringeLight=bell(draft/.022);
      float onSurface=wet*shore*handoff*smoothstep(.01,.59,opening);
      vec3 surfaceLight=tips*(.75+.38*filament)+echo*.81+fringeLight*vec3(.042,.064,.044);
      color=mix(color,surfaceLight,onSurface*.86);
      cover=mix(cover,1.,onSurface);
      }`)
    .replace('gl_FragColor=vec4(color,cover);',`
      float t0=max(0.,brineTime);
      vec2 toward=place.xz-crossings[0].xy+.039*whirl.xy;
      float d0=length(toward)-.67*t0;
      float ring=exp(-d0*d0/(.023+.06*t0))+.24*exp(-1.13*length(toward));
      float rippleEdge=.14+.86*pow(.5+.5*cos(28.*d0+1.91*whirl.z),3.);
      float strain=clamp(.79+1.36*grain.r-.53*whirl.y,.25,1.8);
      float stir=smoothstep(-.12,.16,brineTime)*exp(-t0*1.19);
      color+=vec3(.17,.39,.32)*stir*ring*rippleEdge*strain;
      gl_FragColor=vec4(color,cover);`);
  film.needsUpdate=true;
  const u=film.uniforms;
  const lens=new T.PerspectiveCamera();
  function draw(camera,t,cutting){
    const green=t>=223.85;
    const threshold=fade(217.35,218.68,t);
    const factor=green?.978*fade(223.85,224.71,t):(.69+.31*fade(207.41,210.06,t))*(1-threshold);
    u.opening.value=factor;
    u.brineTime.value=t-entry;
    u.handoff.value=green?1:fade(211.9,213.65,t)*(1-fade(216.79,218.68,t));
    u.crossings.value.set([...crossing,.025,.033],0);
    if(factor<.001){u.opening.value=0;return;}
    below.root.visible=!green&&t>213.19&&t<218.55;
    below.root.position.copy(cutting.position);
    below.root.quaternion.copy(cutting.quaternion);
    below.root.scale.copy(cutting.scale);
    if(below.root.visible)below.sway(t);
    lens.copy(camera);
    u.nearFar.value.set(lens.near,lens.far);
    lens.fov=2*Math.atan(1.19*Math.tan(camera.fov*Math.PI/360))*180/Math.PI;
    lens.updateProjectionMatrix();lens.updateMatrixWorld();
    tilt.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
    garden.root.visible=green;
    if(green){
      // The window opens onto the same night sea as the original cutting.
      // Carry the translation of the dolly across the boundary, while the
      // skyline and the plants share a single perspective and depth buffer.
      const {x,y,z}=camera.position;
      look(horizon.camera,[.48+.18*(x-2.71),1.11+.053*(y-14.74),2.39+.18*(z-16.19)],
        [2.7,.23,-10.26],{fov:61,focus:8});
      horizon.updateWater(t-223.85);
    }else{
      horizon.update({time:193+(t-213.18)*.84});
    }
    const previous=renderer.getRenderTarget(),clear=renderer.autoClear;
    try{
      renderer.setRenderTarget(target);
      renderer.clear();
      // Mirror and refraction passes run without shadow updates. Only
      // enable the current pose's leaf shadows in the direct ocean view.
      garden.key.castShadow=green;
      renderer.render(horizon.scene,horizon.camera);
      if(!green){
        renderer.autoClear=false;
        renderer.clearDepth();
        renderer.render(shallows,lens);
      }
    }finally{
      garden.key.castShadow=false;
      renderer.autoClear=clear;
      renderer.setRenderTarget(previous);
    }
  }
  return {draw,dispose(){
    target.dispose();garden.dispose();horizon.dispose();
    for(const root of [shallows,horizon.scene])root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }};
}

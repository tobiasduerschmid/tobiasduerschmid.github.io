// The night sea is the same editable swell mesh as Paradise. A second
// taking lens sees the stars and all of the swimmers from under the plane.
import * as T from '/three/three.module.js';
import {swell} from '/js/voidbound/film-swell.mjs';
import {reflectCamera} from '/js/voidbound/film-reflection.mjs';
import {sea} from './film-sea.mjs';
import {vec} from './film-forms.mjs';

function reflectedLight(renderer,scene,waves,tide,camera,width){
  const lens=camera.clone();
  const target=new T.WebGLRenderTarget(width,Math.round(width*9/16),{type:T.HalfFloatType,
    depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const out=waves.material.uniforms;
  out.mirror.value=target.texture;
  function reflect(){
    // Protect the recorder's current render target even if the shot is
    // interrupted and the user seeks directly to a different scene.
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    const seen=tide.visible;
    reflectCamera(camera,lens,1.34);
    const matrix=lens.projectionMatrix.elements;
    out.scale.value.set(matrix[0],matrix[5]);
    try {
      renderer.shadowMap.autoUpdate=false;
      waves.visible=tide.visible=false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,lens);
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.autoUpdate=auto;
      tide.visible=seen;
      waves.visible=true;
    }
  }
  return {reflect,dispose:()=>target.dispose()};
}

// Push a small ring of light round each back. Only the water carries
// these marks, and they travel away from the source as the animals dip.
function wake(waves){
  const mat=waves.material;
  const points=Array.from({length:10},()=>vec(-90,-90,0));
  mat.uniforms.crests={value:points};
  mat.fragmentShader='uniform vec3 crests[10];\n'+mat.fragmentShader
    .replace('vec3 n=normalize(along+vec3(slope.x,0.,slope.y));',`
      float spark=0.,incandescence=0.,stillness=0.;
      for(int i=0;i<10;i++){
        vec2 gap=p-crests[i].xy;
        float dist=length(gap);
        float k=smoothstep(.34,1.7,dist);
        float waterLine=exp(-1.1*dist*dist);
        float phase=dist*27.-tideTime*5.6+3.*sin(gap.x+gap.y*2.1)+4.*a.x+3.*b.y;
        float pattern=cos(phase+4.42*drift.x+11.47*along.y);
        slope+=gap*.036*waterLine*pattern;
        spark+=waterLine*pow(.5+.5*pattern,5.)*(.27+k);
        incandescence+=waterLine*crests[i].z;
        stillness+=waterLine;
      }
      vec3 n=normalize(along+vec3(slope.x,0.,slope.y));`)
    .replace('vec3 water=deep+blue+1.24*glow*(.16+.84*fresnel);',`
      vec3 scattered=vec3(.002,.108,.172)*spark*(.21+5.3*max(0.,b.b+c.b));
      vec3 radiance=vec3(.11,.055,.002)*incandescence*(.37+.13*capillary);
      vec3 sea=deep+.34*blue+1.34*glow*(.175+.825*fresnel);
      vec3 water=sea*(1.-.37*min(stillness,1.))+scattered+radiance;`);
  return points;
}

export async function nightWater(tools){
  const marks={eye:[.12,1.15,1.73],aim:[.48,1.86,-9.12],lens:{fov:57,focus:80}};
  const [water,meta]=await Promise.all([sea(tools,marks),fetch('/assets/clip5/sets/starwater.json').then(res=>res.json())]);
  const {scene,camera}=water;
  const ocean=swell({...meta,baked:false});
  const waves=scene.getObjectByName('Sea of Paradise');
  const tide=scene.getObjectByName('Light in the water');
  const tip=wake(waves);
  tide.material.depthTest=true;
  const width=tools.capture?2272:[608,880,1472][tools.fineness??2];
  const mirror=reflectedLight(tools.renderer,scene,waves,tide,camera,width);
  return {scene,camera,offset:ocean.offsetAt,update(t,lights){
    waves.material.uniforms.tideTime.value=t;
    for(const [i,point] of tip.entries()){
      const one=lights[i];
      if(!one)continue;
      const p=one.root.position;
      point.set(p.x,p.z,one.lit);
    }
    mirror.reflect();
  },dispose(){mirror.dispose();water.dispose();}};
}

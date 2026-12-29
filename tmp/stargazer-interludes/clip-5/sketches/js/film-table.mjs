// Knit the stationary hand contact into the live light on the enamel.
// Separate masks let Sophia move, and the lamp take its light with it.
import * as T from '/three/three.module.js';
import {fade} from './film-architect-camera.mjs';

export async function enamel(scene){
  const occlusion=await new T.TextureLoader().loadAsync('/assets/clip5/table-contact.png');
  occlusion.flipY=false;
  occlusion.anisotropy=8;
  const mesh=scene.getObjectByName('Round table').children[0];
  const presence={value:new T.Vector4(1,1,1,0)};
  const finish=mesh.material=mesh.material.clone();
  finish.roughness=.362;
  finish.onBeforeCompile=s=>{
    s.uniforms.impressions={value:occlusion};
    s.uniforms.presence=presence;
    s.vertexShader='varying vec3 tablePoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      tablePoint=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=`
      uniform sampler2D impressions;
      uniform vec4 presence;
      varying vec3 tablePoint;
      float pit(vec2 p){
        vec3 a=fract(p.xyy*vec3(.171,.283,.329));
        a+=dot(a,a.yzx+30.1);
        return fract((a.x+a.y)*a.z);
      }
      float tooth(vec2 p){
        vec2 a=floor(p),b=smoothstep(0.,1.,fract(p));
        return mix(mix(pit(a),pit(a+vec2(1,0)),b.x),
                   mix(pit(a+vec2(0,1)),pit(a+vec2(1)),b.x),b.y);
      }
    `+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 q=tablePoint.xz-vec2(.689,.298);
      float r=length(q);
      float wear=smoothstep(.43,.637,r);
      float scratches=tooth(vec2(1884.*r,28.*atan(q.y,q.x)));
      float size=length(fwidth(q));
      float grain=.62*tooth(q*136.)+.38*tooth(q*578.);
      float nick=.55*(grain-.5)+.96*(scratches-.5)*(1.-smoothstep(.0002,.0014,size));
      float scuff=smoothstep(.46,.62,nick)*wear;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.31,.25),.65*scuff);
      diffuseColor.rgb*=1.+.086*nick;
      roughnessFactor+=.069*nick+.054*wear+.042*scuff;
    `).replace('#include <opaque_fragment>',`
      vec4 map=texture2D(impressions,q/1.28+.5);
      float lid=smoothstep(.966,.981,tablePoint.y);
      vec2 chairShift=presence.w*vec2(.03411,-.05057);
      float chair=texture2D(impressions,(q-chairShift)/1.28+.5).b;
      float footprint=q.x>-.13 ? chair : mix(1.,map.b,presence.g);
      float contact=map.r*mix(1.,map.g,q.x-.67451*q.y < 0. ? presence.b : presence.r)*footprint;
      float shadows=mix(1.,map.a,presence.g);
      outgoingLight*=mix(1.,contact*shadows,lid);
      #include <opaque_fragment>`);
  };
  return {update({time}){
    presence.value.set(1-fade(686.316,686.65,time),1-fade(687.126,687.37,time),1-fade(685.339,685.58,time),1-fade(18.85,19.7,time));
  },dispose(){occlusion.dispose();}};
}

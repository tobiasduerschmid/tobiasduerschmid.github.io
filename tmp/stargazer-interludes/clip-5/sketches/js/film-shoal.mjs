// The lens-shaped fish from the streets. A cool dorsal stripe, red fins and bright gill edges.
import * as T from '/three/three.module.js';
import { recordingSwimmer } from '/js/reef-shoal.mjs';
import { scatter } from './film-forms.mjs';

export function shoal(parent,matrices,{gold=true,lit=.42}={}) {
  const body=recordingSwimmer();
  const silver=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.33,iridescence:.38,metalness:.25,side:T.DoubleSide});
  silver.onBeforeCompile=shader=>{
    shader.uniforms.fin={value:gold?new T.Color(.93,.245,.018):new T.Color(.09,.37,.48)};
    shader.uniforms.bright={value:lit};
    shader.vertexShader=body.declare+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      flank=position;
      transformed.x+=.086*sin(flank.z*5.)*smoothstep(-.17,.55,flank.z);
    `);
    shader.fragmentShader=body.declare+`
      uniform vec3 fin;
      uniform float bright;
      float lineAt(float p){return pow(.5+.5*cos(p),4.);}
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      ${body.fragment.color_fragment.replace('float fin=', 'float tail=').replaceAll(',fin)',',tail)')}
      float gill=1.-smoothstep(.003,.011,abs(flank.z+.227+.048*sin(flank.y*16.)));
      float iris=1.-smoothstep(.002,.009,abs(eye-.036));
      float spots=cos(208.*flank.z+1.7*sin(167.*flank.y))*(1.-smoothstep(.01,.06,width));
      vec3 skin=mix(fin,vec3(.84,.93,.74),.58*(1.-smoothstep(-.115,.053,flank.y))+.30*stripe);
      skin=mix(skin,fin,tail);
      diffuseColor.rgb*=skin*(.93+spots*.11)*(.88+.42*iris-.5*gill);
      diffuseColor.rgb*=1.-pupil*.97;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=bright*diffuseColor.rgb*(.75+stripe+iris);
      totalEmissiveRadiance+=vec3(.87,.94,1.)*(1.-smoothstep(.001,.01,length(flank.yz-vec2(.041,-.35))));
    `);
  };
  return scatter(parent,body.shape,silver,matrices);
}

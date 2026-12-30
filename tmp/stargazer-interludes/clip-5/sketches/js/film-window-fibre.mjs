// Fine structure on the two wearable membranes. Draw in the actual surface
// coordinates, with a pixel footprint, so none of it slides with the lens.
import * as T from '/three/three.module.js';

const weave=`
  varying vec2 threadAt;

  float seam(float x,float width){
    float p=max(.0001,fwidth(x));
    return (1.-smoothstep(width*.5,width+p,abs(x)))*width/max(width,.74*p);
  }
  float silk(float phase) {
    return cos(phase)*(1.-smoothstep(1.45,3.95,fwidth(phase)));
  }
`;

function fibre(id,spec,pigment){
  const cloth=new T.MeshStandardMaterial({...spec,side:T.DoubleSide});
  cloth.customProgramCacheKey=()=>id;
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 threadAt;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nthreadAt=uv;');
    shader.fragmentShader=weave+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+pigment)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.146*lacquer,.19,.81);
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float tilt=1.-abs(dot(normalize(vViewPosition),normal));
        totalEmissiveRadiance+=returnLight*(.44+.56*tilt*tilt);
      `);
  };
  return cloth;
}

// Each amber compartment ends on a real rib. Thin nacreous bands follow
// the scallop of the outer edge. The inner pleats are thicker and darker.
export function fanLeaf(){
  return fibre('Pleated amber silk',{
    color:0xe8a954,roughness:.46,metalness:.36,
    emissive:0x923607,emissiveIntensity:.244
  },`
    float across=threadAt.x,along=threadAt.y;
    float blade=16.*across;
    float ripple=silk(6.2831853*blade);
    float bow=.019*ripple+.012*sin(17.*across);
    float lip=seam(along-.963+.27*bow,.009);
    float ribbon=seam(along-.829+bow,.031);
    float gold=seam(along-.773+.82*bow,.009);
    float fibre=silk(714.*across+1.36*sin(17.*along+.6*ripple));
    float web=silk(298.*along-2.67*sin(71.*across)+.64*fibre);
    float thin=.54+.32*along+.136*ripple+.065*fibre+.042*web;
    diffuseColor.rgb*=thin;
    float lacquer=clamp(lip+ribbon+gold+.41*(.5+.5*ripple),0.,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.132,.029),.61*ribbon);
    diffuseColor.rgb+=vec3(.68,.48,.27)*(lip+.71*gold);
    vec3 returnLight=vec3(.89,.308,.049)*(.19+.48*along)*thin+
                     vec3(.84,.56,.23)*(.53*lip+.21*gold);
  `);
}

// A plaited green blade with a brighter vein and a thread just inside
// the live edge. The braid fans out at the base and twists under tension.
export function seagrass(){
  return fibre('Laminated kelp',{
    color:0x75a070,vertexColors:true,roughness:.413,metalness:.21,
    emissive:0x052d10,emissiveIntensity:.25
  },`
    float along=threadAt.x,across=2.*threadAt.y-1.;
    float rib=seam(across,.102);
    float gold=seam(abs(across)-.81,.065);
    float fibre=silk(34.*across+.61*sin(37.*along));
    float plait=silk(657.*along+7.*abs(across));
    float lacquer=clamp(.69*rib+.91*gold+.28*(.5+.5*fibre),0.,1.);
    diffuseColor.rgb*=.97+.14*fibre+.12*plait;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.367,.111),.66*gold);
    diffuseColor.rgb+=.109*rib*vec3(.18,.75,.49);
    vec3 returnLight=vec3(.06,.31,.17)*(.35*rib+.06)+gold*vec3(.22,.109,.041);
  `);
}

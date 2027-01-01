// Fine surface response for the dry-land macro. Shape, color and masks are
// part of the Blender meshes. The facet pitch stays in the compound eye's UVs.
import * as T from '/three/three.module.js';

const details=`
  varying vec3 pointOnSkin;
  varying vec3 part;
  varying vec2 onShell;
`;
const grain=`
  float flake(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.169,.198,.114));
    q+=dot(q,q.zyx+33.85);
    return fract((q.x+q.z)*q.y);
  }
  float dapple(vec2 p) {
    vec2 cell=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(flake(cell),flake(cell+vec2(1,0)),f.x),
               mix(flake(cell+vec2(0,1)),flake(cell+1.),f.x),f.y);
  }
  // A surface gradient in view space keeps the casts and the living cicadas
  // on the same tree without an image plane or tangent frame.
  vec3 bumpy(vec3 n,float relief) {
    vec3 a=-dFdx(vViewPosition), b=-dFdy(vViewPosition);
    vec3 across=cross(b,n), up=cross(n,a);
    vec3 slope=across*dFdx(relief)+up*dFdy(relief);
    float det=dot(a,across);
    return normalize(max(.00000002,abs(det))*n-sign(det)*slope);
  }
`;

const bark=`
  vec2 xy=vec2(pointOnSkin.x-.5*pointOnSkin.z,pointOnSkin.y*.54);
  float cork=dapple(xy*18.), lint=dapple(xy*38.+vec2(0.,cork));
  float split=abs(.51-dapple(xy*8.2+.22*lint));
  float fine=dapple(xy*83.6+.107*cork);
  float fissure=1.-smoothstep(.01,.074,split);
  float lichen=part.b;
  float neutral=.621+.296*cork+.26*lint+.18*fine;
  diffuseColor.rgb*=neutral*(1.-.397*fissure);
  diffuseColor.rgb*=mix(vec3(.938,.963,1.),vec3(.87,.949,.79),lichen);
  float relief=.0123*cork+.0076*lint+.0027*fine-.009*fissure;
`;
const insect=`
  vec2 p=onShell*vec2(42.,77.);
  // Measure the unstaggered UVs. The half-cell jump between rows is
  // part of the pattern and must never change its level of detail.
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float resolved=1.-smoothstep(.14,.46,footprint);
  p.y+=.5*mod(floor(p.x),2.);
  vec2 d=fract(p)-.5;
  float dots=1.-smoothstep(.14,.5,length(d));
  float cell=(dots*(.29+.71*flake(floor(p)))-.22)*resolved;
  vec3 v=normalize(vViewPosition);
  float facet=abs(dot(v,normalize(vNormal)));
  float eye=part.g;
  float pupil=smoothstep(.906,.987,facet);
  float stipple=dapple(79.*pointOnSkin.xy-38.*pointOnSkin.zy);
  float spot=dapple(19.6*pointOnSkin.xy+13.*pointOnSkin.zy);
  vec3 edge=vec3(.69+stipple*.41,.61+.37*spot,.56+.45*spot);
  float flecks=dapple(146.*pointOnSkin.xy+82.*pointOnSkin.zy);
  edge*=.906+.31*flecks;
  edge+=.61*smoothstep(.75,.93,flecks)*smoothstep(.64,.76,spot);
  diffuseColor.rgb*=mix(edge,vec3(1.36,.83,.61)*(.94+.68*cell)*(1.-.91*pupil),eye);
  diffuseColor.rgb*=1.+.41*part.b;
  // Keep the reflection on the curved eye. Facets vary its roughness
  // without redirecting the sun into isolated, one-pixel glints.
  float eyeRoughness=.386-.09*cell;
  float relief=(.00083*stipple+.0015*spot)*(1.-eye);
`;
const wing=`
  vec3 v=normalize(vViewPosition);
  float facing=abs(dot(v,normalize(vNormal)));
  float plate=part.r;
  float crossbar=part.g;
  float doublePass=1.-facing;
  float thickness=213.+117.*plate-32.*sin(12.57*crossbar+.41*plate);
  vec3 interference=.5+.5*cos(12.56*thickness*sqrt(.44+.56*facing*facing)/vec3(637.,538.,417.));
  vec3 wash=vec3(.94,1.19,1.32)*interference;
  diffuseColor.rgb*=vec3(.76,.74,.74)+wash*(.57+.4*doublePass);
  diffuseColor.a=clamp(.119+.248*pow(doublePass,1.62)+.197*part.b,.14,.66);
  float crease=cos(127.*crossbar+6.*plate+sin(57.*crossbar));
  diffuseColor.rgb*=1.+.086*crease;
  float relief=.0019*crease;
`;
const leaves=`
  float warmth=dapple(.145*pointOnSkin.xy+.48*pointOnSkin.zy);
  float gleam=smoothstep(.628,.881,warmth);
  float reach=smoothstep(17.,36.,-pointOnSkin.z);
  diffuseColor.rgb*=mix(vec3(.17,.41,.47), vec3(.88,.77,.35),warmth);
  float relief=0.;
`;
const after=`
  #include <lights_fragment_end>
  float rim=pow(1.-abs(dot(geometryViewDir,normal)),3.);
  reflectedLight.indirectSpecular+=vec3(.013,.021,.025)*rim;
`;
const surfaces={'Oak bark':bark,'Cuticle':insect,'Membrane':wing,'Understory':leaves};

function carve(shader,source){
  shader.vertexShader='attribute vec4 tissue;\n'+details+shader.vertexShader.replace(
    '#include <begin_vertex>',`
      #include <begin_vertex>
      pointOnSkin=position;
      part=tissue.rgb;
      onShell=uv;
    `);
  shader.fragmentShader=details+shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+grain)
    .replace('#include <color_fragment>','#include <color_fragment>\n'+source)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=bumpy(normal,relief);');
  if(source===leaves){
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.39,.225,.097)*gleam*gleam*reach*.57;
    `);
  }
  if(source!==bark&&source!==leaves)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',after);
  if(source===insect)shader.fragmentShader=shader.fragmentShader.replace(
    '#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\nroughnessFactor=mix(.36+.21*stipple,eyeRoughness,eye);');
}

export function amber({name,roughness,metalness}){
  const fresh=name==='Membrane';
  const paint=new T.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,
    side:T.DoubleSide,transparent:fresh,depthWrite:!fresh});
  if(name==='Understory')paint.roughness=.97;
  if(surfaces[name]){
    paint.customProgramCacheKey=()=>name+'-macro';
    paint.onBeforeCompile=shader=>carve(shader,surfaces[name]);
  }
  return paint;
}

// Fine fibres grow from the same UVs as the creases. Each ray sees the pigment on its way through.
import * as T from '/three/three.module.js';

const channels = `
  varying vec3 shell, tissuePart;
  varying vec2 growth;
  varying float seed;
`;
const source = `
  attribute vec4 tissue;
  ${channels}
`;
const position = `
  #include <begin_vertex>
  shell=position;
  tissuePart=tissue.rgb;
  growth=uv;
  #ifdef USE_INSTANCING
    seed=fract(dot(instanceMatrix[3].xyz,vec3(.511,.367,.659)));
  #else
    seed=.5;
  #endif
`;
const noise = `
  float salt(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.137,.108,.111));
    q+=dot(q,q.yzx+33.07);
    return fract((q.x+q.y)*q.z);
  }
  float dune(vec2 p) {
    vec2 cell=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(salt(cell),salt(cell+vec2(1,0)),f.x),
               mix(salt(cell+vec2(0,1)),salt(cell+1.),f.x),f.y);
  }
  float visibleDetail(float radians) {
    return 1.-smoothstep(1.2,4.,fwidth(radians));
  }
`;
const blend = `
  // Keep these terms inside the existing shadow loop, after attenuation in the water.
  {
    float incidence=dot(normal,directLight.direction);
    float forward=saturate(dot(-geometryViewDir,directLight.direction));
    float backlit=saturate(.09-incidence)*translucence;
    reflectedLight.directDiffuse += directLight.color * (diffuseColor.rgb*backlit*(.31+.15*pow(forward,4.))
      + RECIPROCAL_PI*diffuseColor.rgb*max(0.,min(incidence+.17,.17-.17*incidence))*.48);
  }
  RE_Direct( directLight,`;

const silk = `
  float t=clamp(growth.x,0.,1.), w=clamp(2.*growth.y-1.,-1.,1.);
  float veins=39.*w + 1.23*sin(3.*t+12.*w) + 1.68*t*sin(11.*w);
  float fine=veins*4.9+1.2*sin(w*120.+4.*t+seed);
  float relief=pow(.5+.5*cos(veins),6.)*visibleDetail(veins);
  float fibres=cos(fine)*visibleDetail(fine);
  float midline=exp(-abs(w)*45.);
  float hem=pow(abs(w),14.);
  float turn=clamp(.6+.36*(seed-.5)+.27*sin(25.*shell.z+seed),0.,1.);
  vec3 grain=mix(vec3(.83,1.03,1.14),vec3(1.15,.969,.87),turn);
  vec3 petal=grain*(.915+.10*t+.09*midline+.06*fibres)+vec3(.052,.117,.183)*relief;
  float fork=abs(w)-(.04+.43*t*t);
  float striation=56.*t+3.*sin(9.*w+31.*t);
  float splitVein=exp(-536.*fork*fork)*smoothstep(.24,.68,t);
  float marks=splitVein*pow(.5+.5*sin(striation),3.)*visibleDetail(striation);
  petal+=vec3(.21,.48,.39)*marks;
  petal+=vec3(.07,.16,.18)*hem*t*t;
  vec3 ribbon=vec3(.79+.095*fibres+.18*relief+.34*hem) + vec3(.59,.42,.18)*midline;
  diffuseColor.rgb*=mix(vec3(1.),petal,tissuePart.r);
  diffuseColor.rgb*=mix(vec3(1.),ribbon,tissuePart.g);
  diffuseColor.rgb*=.92+.20*seed;
  float translucence=(.36*tissuePart.g+.23*tissuePart.b+tissuePart.r*(.35+.65*t))*(1.-.4*relief);
`;

const glancingLight = `
  #include <lights_fragment_end>
  float filmAngle=pow(1.-clamp(abs(dot(geometryViewDir,normal)),0.,1.),1.8);
  vec3 shift=.5+.5*cos(vec3(.05,1.87,3.14)+filmAngle*5.2+.53*t+seed);
  vec3 silkTint=mix(vec3(.83,.94,.86),vec3(1.13,1.28,1.21),shift);
  float fresnel=tissuePart.r*(.31+.69*filmAngle)*(.32+.68*t);
  reflectedLight.directDiffuse*=mix(vec3(1.),silkTint,fresnel);
  reflectedLight.directSpecular*=mix(vec3(1.),1.5*silkTint,fresnel);
`;

const quartz = `
  vec2 p=growth;
  float saltWidth=length(fwidth(p));
  float fleck=dune(p*647.);
  float dark=dune(p*217.+21.);
  float glitter=smoothstep(.79,.98,fleck)*(1.-smoothstep(.001,.004,saltWidth));
  float grit=(dark-.5)*(1.-smoothstep(.003,.01,saltWidth));
  float tint=.87+.18*dune(p*7.15)+.11*dune(p*26.1)+.32*grit;
  diffuseColor.rgb*=vec3(tint+.45*glitter,tint+.33*glitter,tint+.28*glitter);
  diffuseColor.rgb*=1.-.35*(1.-smoothstep(.09,.32,dark))*(1.-smoothstep(.003,.009,saltWidth));
`;

const scales = `
  float bar=414.*shell.x-2.*cos(202.*shell.y)-17.*shell.y;
  float pore=visibleDetail(bar)*cos(bar);
  float shimmer=pow(max(0.,pore),3.)*(1.+sin(190.*shell.y));
  diffuseColor.rgb*=1.-.13*pore+.37*shimmer;
  diffuseColor.rgb+=.27*shimmer*tissuePart.b;
  float translucence=.65;
`;

function apply(shader, detail, transmitted) {
  shader.vertexShader=source+shader.vertexShader.replace('#include <begin_vertex>',position);
  shader.fragmentShader=channels+noise+shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n'+detail);
  if(detail===silk){
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',glancingLight);
  }
  if(transmitted) {
    const light=T.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,',blend);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',light);
  }
}

const details={'Moon silk':silk,'Ribbon wrack':silk,'Scales':scales,'Pearl sand':quartz};

/** Materials from the Blender model. The recorder and live camera read the same geometry. */
export function gardenMaterial({name,roughness,metalness,glow}){
  const material=new T.MeshStandardMaterial({name,roughness,metalness,side:T.DoubleSide,vertexColors:true});
  if(glow) material.emissive.setRGB(glow,glow*.54,glow*.21);
  if(details[name]){
    material.customProgramCacheKey=()=>name+'-garden';
    material.onBeforeCompile=shader=>apply(shader,details[name],details[name]===silk||details[name]===scales);
  }
  return material;
}

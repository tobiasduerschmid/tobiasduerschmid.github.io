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
// Convert a height in garden metres to a slope in the view plane. The slope
// fades on foreshortened petals and on individual grains smaller than a pixel.
export const reliefNormal = `
  vec3 worn(vec3 n, vec3 point, float height) {
    vec3 dx=dFdx(point), dy=dFdy(point);
    vec3 tx=cross(dy,n), ty=cross(n,dx);
    float area=dot(dx,tx);
    vec3 slope=tx*dFdx(height)+ty*dFdy(height);
    return normalize(n-sign(area)*slope/max(abs(area),4.e-8));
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

// The gold mask includes the annual rings, filaments, pollen sacs and
// receptive cup. Select the different tissues by their Blender pigments,
// before the colour grade or a lamp can influence the result.
const pollen = `
  float cup=tissuePart.b*smoothstep(.74,.81,diffuseColor.r)*(1.-smoothstep(.31,.38,diffuseColor.g));
  float sac=tissuePart.b*smoothstep(.93,.99,diffuseColor.r)*(1.-smoothstep(.12,.23,diffuseColor.b));
  float pearl=tissuePart.b*smoothstep(.72,.81,diffuseColor.b);
  vec2 rows=vec2(19.*growth.y+5.*t,12.*t-3.*growth.y);
  float resolved=1.-smoothstep(.52,1.65,length(fwidth(rows)));
  vec2 pit=fract(rows)-.5;
  float d2=dot(pit,pit);
  float mound=exp(-13.*d2), hollow=exp(-87.*d2);
  float cleft=sin(6.283185*growth.y+.43*sin(4.*t));
  float seam=exp(-19.*cleft*cleft)*smoothstep(.03,.27,t)*(1.-smoothstep(.79,.96,t));
  float coating=dune((shell.xy+vec2(.36,-.23)*shell.z)*395.+13.4*seed);
  float grains=(coating-.5)*(1.-smoothstep(.001,.005,length(fwidth(shell))));
  float tissueHeight=cup*(.00128*mound-.00089*hollow)-sac*.00047*seam;
  tissueHeight+=(cup+sac)*.00031*coating;
  diffuseColor.rgb*=1.+cup*(-.113+.52*grains+(.36*mound-.66*hollow)*resolved);
  diffuseColor.rgb*=1.+sac*(.43*grains-.39*seam);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.91,.98)+.26*t,pearl);
`;

const silk = `
  float t=clamp(growth.x,0.,1.), w=clamp(2.*growth.y-1.,-1.,1.);
  ${pollen}
  float veins=39.*w + 1.23*sin(3.*t+12.*w) + 1.68*t*sin(11.*w);
  float fine=veins*4.9+1.2*sin(w*120.+4.*t+seed);
  float pleat=pow(.5+.5*cos(veins),6.);
  float relief=pleat*visibleDetail(veins);
  float fibres=cos(fine)*visibleDetail(fine);
  float midline=exp(-abs(w)*45.);
  float hem=pow(abs(w),14.);
  float turn=clamp(.6+.36*(seed-.5)+.27*sin(25.*shell.z+seed),0.,1.);
  vec3 grain=mix(vec3(.83,1.03,1.14),vec3(1.15,.969,.87),turn);
  vec3 petal=grain*(.915+.10*t+.09*midline+.06*fibres)+vec3(.052,.117,.183)*relief;
  // Keep both rails on the bifurcation sculpted into each petal in lotus.py.
  float fork=abs(w)-(.05+.44*t*t);
  float striation=56.*t+3.*sin(9.*w+31.*t);
  float splitVein=exp(-376.*fork*fork)*smoothstep(.24,.68,t);
  float marks=splitVein*pow(.5+.5*sin(striation),3.)*visibleDetail(striation);
  float wing=smoothstep(.22,.62,t)*(1.-smoothstep(.87,.985,t));
  float fans=76.*t-12.*abs(fork)+.9*sin(19.*w+seed*7.)+.7*sin(9.*t);
  float barb=pow(.5+.5*cos(fans),7.)*wing*exp(-5.*abs(fork));
  float crest=t-.842+.37*fork*fork+.008*sin(13.*shell.x+seed);
  float crescent=exp(-1240.*crest*crest-8.*fork*fork);
  float lip=exp(-2024.*(crest-.037)*(crest-.037)-8.*fork*fork);
  float structure=1.-smoothstep(.035,.17,length(fwidth(growth)));
  // A pair of nacre crescents continues into the two tips of the fan. The
  // undercut casts a local blue shadow. All colour comes from incident light.
  petal*=1.-structure*(.15*crescent+.14*barb*visibleDetail(fans));
  petal+=vec3(.11,.31,.34)*(lip+splitVein*.52)*structure;
  petal+=vec3(.21,.48,.39)*marks+vec3(.07,.16,.18)*hem*t*t;
  float pits=dune(vec2(t*191.,w*53.)+seed*7.)-.5;
  petal*=1.+.21*pits*(1.-smoothstep(.006,.024,length(fwidth(growth))));
  vec3 ribbon=vec3(.79+.095*fibres+.18*relief+.34*hem) + vec3(.59,.42,.18)*midline;
  ribbon+=vec3(.061,.153,.081)*barb*visibleDetail(fans);
  diffuseColor.rgb*=mix(vec3(1.),petal,tissuePart.r);
  diffuseColor.rgb*=mix(vec3(1.),ribbon,tissuePart.g);
  diffuseColor.rgb*=.92+.20*seed;
  diffuseColor.rgb*=1.-.27*tissuePart.r*(1.-smoothstep(.03,.38,t));
  float reliefHeight=tissueHeight+tissuePart.r*(.00068*splitVein+.00041*midline+
    .00040*lip-.00036*crescent+.00019*barb+.000061*pits)+
    (tissuePart.r+.58*tissuePart.g)*(.00023*pleat+.000041*cos(fine));
  float burnish=.076*tissuePart.b+.139*pearl-.048*sac+tissuePart.r*(.069*lip+.032*splitVein)*structure;
  float translucence=(.36*tissuePart.g+.23*tissuePart.b+tissuePart.r*(.35+.65*t))*(1.-.4*relief);
`;

const glancingLight = `
  #include <lights_fragment_end>
  float filmAngle=pow(1.-clamp(abs(dot(geometryViewDir,normal)),0.,1.),1.8);
  vec3 shift=.5+.5*cos(vec3(.05,1.87,3.14)+filmAngle*5.2+.53*t+seed);
  vec3 silkTint=mix(vec3(.83,.94,.86),vec3(1.13,1.28,1.21),shift);
  float fresnel=tissuePart.r*(.31+.69*filmAngle)*(.32+.68*t);
  reflectedLight.directDiffuse*=mix(vec3(1.),silkTint,fresnel);
  reflectedLight.directSpecular*=mix(vec3(1.),1.5*silkTint,fresnel)*(1.+.68*pearl);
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
  float reliefHeight=.00068*dark+.00031*fleck;
  float burnish=.41*glitter;
`;

const scales = `
  vec3 pigment=diffuseColor.rgb;
  float bar=414.*shell.x-2.*cos(202.*shell.y)-17.*shell.y;
  float pore=visibleDetail(bar)*cos(bar);
  float shimmer=pow(max(0.,pore),3.)*(1.+sin(190.*shell.y));
  diffuseColor.rgb*=1.-.13*pore+.37*shimmer;
  diffuseColor.rgb+=.27*shimmer*tissuePart.b;
  // A staggered row of shallow scales finishes at the gill. Their outer
  // lips flash separately as the blue and the honey fish bank to feed.
  vec2 shoal=vec2(18.*shell.x-4.9*shell.y,26.*shell.y+.61*sin(2.*shell.x));
  float shown=1.-smoothstep(.38,.94,length(fwidth(shoal)));
  vec2 cell=fract(shoal+vec2(.5*floor(shoal.y),0.))-.5;
  float cut=cell.x-.71*cell.y*cell.y+.25;
  float strake=exp(-66.*cut*cut)*(1.-smoothstep(.27,.5,abs(cell.y)));
  float flank=smoothstep(-.335,-.234,shell.x)*(1.-smoothstep(.19,.29,shell.x));
  flank*=1.-smoothstep(.092,.141,abs(shell.y));
  float lid=flank*strake;
  diffuseColor.rgb*=1.+shown*flank*(.087*cell.x-.216*strake);
  diffuseColor.rgb+=shown*lid*vec3(.048,.059,.064);
  float eye=smoothstep(.295,.338,shell.x)*(1.-smoothstep(.012,.061,diffuseColor.g));
  float burnish=.034*shown*lid+.114*eye;
  float reliefHeight=.00028*lid+.000047*cos(bar)*flank;
  float web=tissuePart.r;
  float rayAngle=34.5575*growth.y+1.15*sin(2.*growth.x+growth.y);
  float ray=pow(.5+.5*cos(rayAngle),3.)*visibleDetail(rayAngle);
  float sweep=smoothstep(.13,1.,growth.x);
  vec3 vane=mix(pigment,vec3(.58,.76,.78),.41+.19*sweep);
  vane*=.75+.25*sweep+.28*ray;
  diffuseColor.rgb=mix(diffuseColor.rgb,vane,web);
  reliefHeight=mix(reliefHeight,.00036*cos(rayAngle),web);
  float translucence=.65+.26*web;
`;

function apply(shader, detail, transmitted) {
  shader.vertexShader=source+shader.vertexShader.replace('#include <begin_vertex>',position);
  shader.fragmentShader=channels+noise+shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n'+detail);
  if(detail===silk){
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',glancingLight);
  }
  if(detail===silk||detail===quartz||detail===scales){
    shader.fragmentShader=reliefNormal+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=worn(normal,-vViewPosition,reliefHeight);
        roughnessFactor=max(.21,roughnessFactor-burnish);`);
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

// Skin and soft tissue for the two life stages of the same animal.
// Silhouette and individual scales are mesh detail. The thin stripe is pigment.
const anatomy=`
  varying vec3 bodyPoint;
  varying vec2 webUV;
  varying float orientation;
  uniform float phase,flex,fold;
  float stroke(float z, float beat){
    float lever=smoothstep(-.284,.59,z);
    return flex*(.076*lever*lever*sin(beat-z*6.43)+.009*sin(beat-2.42*z));
  }
  vec3 swim(vec3 p,float beat) {
    #ifdef PECTORAL
      float span=max(0.,abs(p.x)-.072);
      p.x-=sign(p.x)*.86*fold*span;
      p.z+=.52*fold*span;
      p.y+=span*(.056*sin(.37*beat+3.*p.z)-.39*fold);
    #endif
    p.x+=stroke(p.z,beat);
    return p;
  }
`;
const marks=`
  varying vec3 bodyPoint;
  varying vec2 webUV;
  varying float orientation;
  uniform float bronze,nocturnal;
  float mottling(vec2 uv){
    vec3 n=fract(uv.xyx*vec3(.3274,.4318,.2691));
    n+=dot(n,n.zyx+19.37);
    return fract((n.x+n.y)*n.z);
  }
  float blaze(float d,float width){
    return 1.-smoothstep(.25*width,width+fwidth(d),abs(d));
  }
`;
const nacre=`
  vec3 p=bodyPoint;
  float size=max(.015,.112-smoothstep(-.145,.29,p.z)*.097-.08*(1.-smoothstep(-.49,-.275,p.z)));
  float t=p.y/size;
  float shoulder=smoothstep(.07,.77,t);
  float ventral=1.-smoothstep(-.68,.04,t);
  vec3 pearl=mix(vec3(.11,.37,.43),vec3(.94,.81,.62),ventral);
  vec3 iridium=mix(vec3(.012,.085,.16),vec3(.40,.09,.019),bronze);
  vec3 bronzeBand=mix(vec3(.057,.40,.50),vec3(.92,.35,.046),bronze);
  vec3 pigment=mix(pearl,bronzeBand,smoothstep(-.15,.35,t));
  pigment=mix(pigment,iridium,shoulder);
  float lateral=t-.18-.12*sin(7.*p.z-.64);
  float line=blaze(lateral,.082)*smoothstep(-.319,-.242,p.z);
  vec2 tile=vec2(p.z*64.,asin(clamp(t,-.97,.97))*7.194);
  tile.x-=.5*mod(floor(tile.y+.5),2.);
  vec2 offset=fract(tile+.5)-.5;
  vec2 centre=floor(tile+.5);
  float coin=mottling(centre);
  float flute=length(vec2(1.08*offset.y,.78*offset.x+.23));
  float edge=blaze(flute-.437,.069);
  float fleck=mottling(floor(p.zy*677.5));
  float clear=1.-smoothstep(.27,1.,length(fwidth(tile)));
  float shine=clear*smoothstep(-.31,-.25,p.z);
  float tick=sin(103.*p.z-3.75*t+2.8*sin(13.*p.z));
  float rings=smoothstep(.55,1.,tick)*smoothstep(-.3,.18,t)*smoothstep(-.31,-.145,p.z);
  float dots=smoothstep(-.43,-.276,p.z)*blaze(lateral+.19,.028)*smoothstep(.2,.87,cos(280.*p.z));
  float plate=1.-smoothstep(-.29,-.26,p.z+4.*p.y*p.y);
  float lamina=length(vec2(1.06*(p.z+.398),p.y-.016));
  float tropic=1.-smoothstep(.011,.027,abs(lamina-.034));
  pigment*=1.+plate*(.107*cos(515.*lamina-7.*sin(p.y*63.))+.26*(fleck-.45)-.24*tropic);
  pigment+=plate*blaze(p.y+.026+sin(58.*p.z)*.008,.007)*vec3(.47,.38,.13)*smoothstep(-.409,-.338,p.z);
  pigment*=1.-.27*rings+.046*sin(31.*p.z+6.*t);
  pigment*=1.+shine*((coin-.47)*.34-.31*edge+.23*(fleck-.48)+.079*cos(59.*flute));
  pigment+=line*vec3(.38,.51,.32)+dots*vec3(.4,.53,.37);
  float glitter=shine*smoothstep(.77,.98,coin);
  float life=.11*glitter+.31*line+.21*dots;
  #ifdef DISTANT
    float iris=length(p.yz-vec2(.021,-.386));
    pigment=mix(pigment,vec3(.004,.013,.02),blaze(iris,.027));
    pigment*=1.-.66*blaze(p.z+.268+3.75*p.y*p.y,.005);
  #endif
  diffuseColor.rgb=pigment;
`;
const fin=`
  float u=webUV.x,w=webUV.y;
  float ribs=cos(6.2831853*u*RIB_COUNT);
  float seam=pow(max(0.,ribs),8.);
  float soot=smoothstep(.06,.18,w)*smoothstep(.73,.95,w+.19*sin(4.3*u));
  float thin=blaze(w-.967+.012*sin(u*107.),.021);
  vec3 honey=mix(vec3(.016,.22,.27),vec3(.84,.206,.017),bronze);
  vec3 pigment=mix(vec3(.85,.64,.41),honey,smoothstep(.0,.65,w));
  #ifdef PECTORAL
    pigment=mix(mix(vec3(.018,.109,.22),vec3(.089,.62,.69),w),honey,.68*pow(1.-u,4.)+.21*soot);
    pigment+=vec3(.42,.79,.83)*thin;
    pigment*=1.-.61*blaze(w-.81+.094*sin(u*5.),.062);
  #endif
  float speck=blaze(w-.77+.094*sin(u*5.),.027)*smoothstep(.0,.9,-ribs);
  pigment*=.63+.46*soot+.43*seam;
  pigment+=speck*vec3(.64,.81,.7)+.36*vec3(.9,.72,.51)*thin;
  #ifdef FIBRE
    pigment=mix(pigment,vec3(1.,.704,.34),.38);
  #else
    diffuseColor.a*=clamp(1.-.17*w+.37*seam+thin,.26,1.);
  #endif
  diffuseColor.rgb=pigment;
  float life=.61*speck+.54*thin+.21*seam;
`;
const silkLight=`
  float grazing=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),2.18);
  float glint=pow(max(0.,dot(normalize(vViewPosition),reflect(vec3(.092,-.89,-.446),normal))),37.);
  vec3 lightShift=mix(vec3(.24,.7,1.),vec3(1.,.51,.18),.5+.5*sin(dot(normal,vec3(12.,3.,-5.))));
  totalEmissiveRadiance+=diffuseColor.rgb*(.189+.091*orientation+.33*grazing);
  totalEmissiveRadiance+=lightShift*(.27*grazing+.58*glint);
  totalEmissiveRadiance*=mix(1.,.27,nocturnal);
  totalEmissiveRadiance+=life*mix(vec3(.32,.39,.32),vec3(.15,1.21,1.91),nocturnal);
  totalEmissiveRadiance+=nocturnal*vec3(1.3,.47,.051)*smoothstep(.048,.094,bodyPoint.y)*(.39+.57*grazing);
`;

export function articulate(material,controls,{type,wing,ribs,small}) {
  const fibre=type==='Ray', skin=type==='Nacre', membrane=['Silk','Opal'].includes(type);
  material.customProgramCacheKey=()=>['glider',type,wing,ribs,small].join(':');
  material.defines={...material.defines,RIB_COUNT:ribs.toFixed(1)};
  if(wing)material.defines.PECTORAL=1;
  if(small)material.defines.DISTANT=1;
  if(fibre)material.defines.FIBRE=1;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,controls);
    shader.vertexShader=anatomy+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float timing=phase;
      #ifdef USE_INSTANCING
        timing+=float(gl_InstanceID)*5.234;
      #endif
      // Inverse transposed local deformation, including the fin hinge.
      float d=.00035;
      vec3 middle=swim(position,timing);
      vec3 du=swim(position+vec3(d,0.,0.),timing)-middle;
      vec3 dv=swim(position+vec3(0.,d,0.),timing)-middle;
      vec3 dw=swim(position+vec3(0.,0.,d),timing)-middle;
      objectNormal=normalize(mat3(cross(dv,dw),cross(dw,du),cross(du,dv))*objectNormal);
      bodyPoint=position;
      webUV=uv;
      orientation=.5+.5*sin(timing*.147);
    `).replace('#include <begin_vertex>','vec3 transformed=middle;');
    if(skin||membrane||fibre){
      shader.fragmentShader=marks+shader.fragmentShader.replace('#include <color_fragment>',skin?nacre:fin)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+silkLight);
    }
  };
}

// Skin and soft tissue for the two life stages of the same animal.
// Silhouette and individual scales are mesh detail. The thin stripe is pigment.
const anatomy=`
  varying vec3 bodyPoint;
  varying vec2 webUV;
  varying float orientation;
  uniform float phase,flex,fold;
  float stroke(float z, float beat){
    float lever=smoothstep(-.238,.545,z);
    float whip=beat-6.9*z-.35*lever;
    float balance=.0064*sin(beat-2.42*z);
    return flex*(.102*lever*lever*sin(whip)+balance);
  }
  vec3 swim(vec3 p,float beat) {
    #ifdef PECTORAL
      float span=max(0.,abs(p.x)-.072);
      // Drag is highest at the unsupported, trailing edge. Both the web
      // and its rods flex in the same field, including during launch.
      float sweep=clamp(1.328*fold+.042*sin(.48*beat-3.*span),0.,1.46);
      float finBias=sin(.487*beat+sign(p.x)*.93-2.7*span-4.32*p.z);
      p.x-=sign(p.x)*(1.-cos(sweep))*span;
      p.z+=.744*sin(sweep)*span;
      p.y+=span*(.087*finBias-.322*fold-.088*span*span);
    #endif
    #ifdef OPERCULUM
      // Water leaves under the back of the gill plate. Keep the front
      // and both ends attached. The gilded lip uses the same hinge.
      float fulcrum=smoothstep(-.35,-.27,p.z+4.8*p.y*p.y-.17*p.y);
      float shell=1.-smoothstep(.027,.070,abs(p.y-.006));
      float breath=.5+.5*sin(.831*beat-1.13);
      p.x+=sign(p.x)*.0062*fulcrum*shell*fold*breath*breath;
    #endif
    p.x+=stroke(p.z,beat);
    return p;
  }
`;
const strokeTime=`float timing=phase;
      #ifdef USE_INSTANCING
        float indexOfFish=float(gl_InstanceID);
        timing=timing*(1.+.113*sin(6.8521*indexOfFish)) + indexOfFish*5.234;
        timing+=.59*sin(timing*.258+3.13*indexOfFish);
      #endif`;

// The shadow of each passing school has its own phase, as does the pair
// swimming through the sunlight in the foreground.
export function movingShadow(material,controls) {
  material.customProgramCacheKey=()=>'Channel silhouette';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,controls);
    shader.vertexShader=anatomy+shader.vertexShader.replace('#include <begin_vertex>',`
      ${strokeTime}
      vec3 transformed=swim(position,timing);`);
  };
}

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
  float radial=length(p.yz-vec2(.020,-.386));
  float eyeShadow=1.-smoothstep(.024,.044,radial);
  float plate=1.-smoothstep(-.29,-.26,p.z+4.*p.y*p.y);
  float jaw=blaze(p.y+.01+.22*(p.z+.416),.0012)*smoothstep(-.405,-.338,p.z)*plate;
  float tick=sin(103.*p.z-3.75*t+2.8*sin(13.*p.z));
  float rings=smoothstep(.55,1.,tick)*smoothstep(-.3,.18,t)*smoothstep(-.31,-.145,p.z);
  float dots=smoothstep(-.43,-.276,p.z)*blaze(lateral+.19,.028)*smoothstep(.2,.87,cos(280.*p.z));
  float lamina=length(vec2(1.06*(p.z+.398),p.y-.016));
  float tropic=1.-smoothstep(.011,.027,abs(lamina-.034));
  pigment*=1.+plate*(.107*cos(515.*lamina-7.*sin(p.y*63.))+.26*(fleck-.45)-.24*tropic);
  pigment+=plate*blaze(p.y+.026+sin(58.*p.z)*.008,.007)*vec3(.47,.38,.13)*smoothstep(-.409,-.338,p.z);
  pigment*=1.-.27*rings+.046*sin(31.*p.z+6.*t);
  pigment*=1.+shine*((coin-.47)*.34-.31*edge+.23*(fleck-.48)+.079*cos(59.*flute));
  pigment+=line*vec3(.38,.51,.32)+dots*vec3(.4,.53,.37);
  pigment*=1.-.56*eyeShadow-.28*jaw;
  pigment+=vec3(.41,.172,.021)*blaze(radial-.029,.0017)*smoothstep(.01,.05,p.y);
  pigment*=1.+.239*shine*(coin-.5)+.042*sin(125.*p.y+31.*p.z+4.*coin)*clear;
  #ifdef DISTANT
    pigment*=vec3(.73+.45*orientation,.865+.164*orientation,1.1-.238*orientation);
  #endif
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
  float ribDetail=1.-smoothstep(.16,.74,abs(fwidth(u))*RIB_COUNT);
  float ribs=cos(6.2831853*u*RIB_COUNT)*ribDetail;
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
  // Both the direct view and the reflection use the actual key in view
  // space. The coloured flash travels along the flank as the fish rolls.
  vec3 sight=normalize(vViewPosition);
  vec3 incoming=normalize(mat3(viewMatrix)*vec3(-.48,.71,-.64));
  #if NUM_DIR_LIGHTS > 0
    incoming=directionalLights[0].direction;
  #endif
  float spec=max(0.,dot(sight,reflect(-incoming,normal)));
  float glint=pow(spec,37.)+.63*pow(spec,171.);
  float crest=max(0.,dot(normal,incoming));
  float hue=.5+.5*sin(7.84*crest+2.93*grazing+19.7*bodyPoint.y);
  vec3 lightShift=mix(vec3(.092,.59,.78),vec3(1.12,.59,.126),hue);
  totalEmissiveRadiance+=diffuseColor.rgb*(.152+.038*orientation+.257*grazing);
  totalEmissiveRadiance+=lightShift*(.192*grazing+.714*glint);
  #ifdef GILL_PLATE
    totalEmissiveRadiance+=mix(vec3(.17,.57,.68),vec3(1.,.702,.29),bronze)*glitter*(.07+.82*crest);
  #else
    float penetrates=max(0.,-dot(incoming,normal));
    totalEmissiveRadiance+=vec3(1.12,.612,.19)*penetrates*penetrates*(.088+.26*w+.283*speck);
  #endif
  #ifdef PECTORAL
    // Light passes through the membrane between the ribs. The bank
    // progressively shades the lower fin below the long dorsal edge.
    float openSky=smoothstep(-.46,.64,-dot(normal,incoming));
    float web=(.13+.87*w)*(1.-.81*seam);
    totalEmissiveRadiance+=vec3(1.23,.547,.132)*web*openSky*(.135+.83*nocturnal);
  #endif
  totalEmissiveRadiance*=mix(1.,.33,nocturnal);
  totalEmissiveRadiance+=life*mix(vec3(.32,.39,.32),vec3(.15,1.21,1.91),nocturnal);
  totalEmissiveRadiance+=nocturnal*vec3(1.3,.47,.051)*smoothstep(.048,.094,bodyPoint.y)*(.39+.57*grazing);
`;

// Project the pigment onto the plane of each eye, underneath the curved
// cornea. The fine strands disappear as they become smaller than a pixel.
const irisPattern=`
  vec3 eye=vec3(abs(bodyPoint.x),bodyPoint.yz)-vec3(.05374,.02495,-.386);
  vec3 axis=normalize(vec3(.966,.13,-.223));
  vec3 side=normalize(vec3(.223,0.,.966));
  vec2 spot=vec2(dot(eye,side),dot(eye,cross(side,axis)));
  float radius=length(spot);
  float turn=atan(spot.y,spot.x);
  float arc=length(fwidth(spot))/max(radius,.001);
  float radial=cos(23.*turn+2.6*sin(7.*turn)+491.*radius);
  float ridges=radial*(1.-smoothstep(.064,.198,arc));
  float foil=cos(51.*turn+.9*radial)*(1.-smoothstep(.027,.109,arc));
  float edge=smoothstep(.010,.0119,radius)*(1.-smoothstep(.0166,.019,radius));
  diffuseColor.rgb=mix(vec3(.057,.086,.109),vec3(.984,.594,.154),edge);
  diffuseColor.rgb*=.93+.18*ridges+.113*foil;
  diffuseColor.rgb+=vec3(.03,.237,.224)*smoothstep(.013,.018,radius)*edge;`;

export function articulate(material,controls,{type,wing,ribs,small,plate,iris}) {
  const fibre=type==='Ray', skin=type==='Nacre', membrane=['Silk','Opal'].includes(type);
  material.customProgramCacheKey=()=>['glider',type,wing,ribs,small,plate,iris].join(':');
  material.defines={...material.defines,RIB_COUNT:ribs.toFixed(1)};
  if(plate)material.defines.OPERCULUM=1;
  if(skin)material.defines.GILL_PLATE=1;
  if(wing)material.defines.PECTORAL=1;
  if(small)material.defines.DISTANT=1;
  if(fibre)material.defines.FIBRE=1;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,controls);
    shader.vertexShader=anatomy+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      ${strokeTime}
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
    if(iris)shader.fragmentShader=marks+shader.fragmentShader.replace('#include <color_fragment>',irisPattern);
    if(type==='Crystal'){
      // Follow the real eye dome with the small, moving image of the
      // bright surface. The limbus and iris remain visible through it.
      shader.fragmentShader=marks+shader.fragmentShader
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec3 seen=normalize(vViewPosition);
          vec3 above=reflect(-seen,normal);
          vec3 skyDirection=normalize(mat3(viewMatrix)*vec3(.0,1.,.0));
          float skyward=smoothstep(.24,.87,dot(above,skyDirection));
          float graze=pow(1.-min(1.,abs(dot(normal,seen))),4.);
          float glisten=0.;
          #if NUM_DIR_LIGHTS > 0
            glisten=pow(max(0.,dot(above,directionalLights[0].direction)),57.);
          #endif
          totalEmissiveRadiance+=mix(vec3(.39,.88,1.07),vec3(.14,.361,.716),nocturnal)*skyward;
          totalEmissiveRadiance+=vec3(1.,.867,.576)*glisten*4.9;
          diffuseColor.a=clamp(.042+.108*skyward+.42*graze+.31*glisten,.04,.73);
        `);
    }
    if(skin||membrane||fibre){
      shader.fragmentShader=marks+shader.fragmentShader.replace('#include <color_fragment>',skin?nacre:fin)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+silkLight);
      if(skin&&!small)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+shine*(.11*edge-.14*glitter+.09*(coin-.5))+.04*plate,.119,.48);
        `);
    }
  };
}

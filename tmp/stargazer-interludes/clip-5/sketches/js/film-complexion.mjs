// The light of the portable lamp and the return from the observatory window.
// All fine detail is in the rest surface, independent of the movie camera.
import * as T from '/three/three.module.js';
import { filmCurve } from '/js/light-curve.mjs';

const vertexShader=`
  attribute vec4 features;
  attribute vec3 rest;
  attribute vec3 turning;
  varying vec3 P,N,local,quarter;
  varying vec4 masks;
  varying vec2 st;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    P=p.xyz;
    N=mat3(modelMatrix)*normal;
    local=rest;
    quarter=turning;
    masks=features;
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;

const lighting=`
  varying vec3 P,N,local,quarter;
  varying vec4 masks;
  varying vec2 st;
  uniform vec3 lamp;
  uniform float warmth;
  float rand3(vec3 x){
    x=fract(.1031*x);
    x+=dot(x,x.yzx+31.32);
    return fract((x.x+x.y)*x.z);
  }
  float grain(vec3 v){
    vec3 f=fract(v),a=floor(v);
    f=f*f*(3.-2.*f);
    return mix(mix(mix(rand3(a),rand3(a+vec3(1,0,0)),f.x),
                   mix(rand3(a+vec3(0,1,0)),rand3(a+vec3(1,1,0)),f.x),f.y),
               mix(mix(rand3(a+vec3(0,0,1)),rand3(a+vec3(1,0,1)),f.x),
                   mix(rand3(a+vec3(0,1,1)),rand3(a+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float lobe(vec3 n, vec3 l, vec3 v, float power) {
    return pow(max(.0,dot(n,normalize(l+v))),power);
  }
  vec3 warm=vec3(1.,.578,.326);
  vec3 blue=vec3(.23,.51,1.);
  vec3 rim=normalize(vec3(-.70,.34,-.81));
  vec3 soft=normalize(vec3(.62,.33,.87));
  vec3 fill=normalize(vec3(-.67,.58,.53));
`;

const skin=`
  ${lighting}
  ${filmCurve}
  uniform sampler2D pigment,second;
  uniform float toward,raised;
  uniform vec3 base,orbit,jaw,nose,bite,page;
  float brightness(vec3 c){
    return dot(c,vec3(.213,.715,.072));
  }
  // The two registered views have different light directions. A rim in
  // the side view may project into the middle of the moving cheek. Keep
  // high-frequency skin detail while limiting that extra low-frequency sun.
  float reflectedSun(vec3 front,vec3 angled,float overlap) {
    float baseValue=brightness(front);
    float side=brightness(angled);
    float excess=max(0.,side-baseValue-.008);
    float ratio=excess/(.012+.079*baseValue);
    float narrow=ratio/(1.+ratio);
    return narrow*overlap;
  }
  void main(){
    vec3 V=normalize(cameraPosition-P);
    vec3 L=normalize(lamp-P);
    vec3 n=normalize(N);
    // The angled lens sees the near temple and loses the far cheek
    // behind the nose. Use the front projection where the other wraps.
    float span=max(.001,abs(orbit.x-jaw.x));
    float lateral=(local.x-jaw.x)/span;
    // The underside of the raised nose is seen in the angled portrait.
    // Keep it together, since a split across the alae doubles the nostrils.
    vec3 offset=local-nose;
    float nasal=1.-smoothstep(.018,.026,abs(offset.x));
    nasal*=1.-smoothstep(.013,.025,abs(offset.y));
    nasal*=smoothstep(-.034,-.016,offset.z);
    float nearSide=1.-smoothstep(.04,.82,lateral);
    float oblique=quarter.z*mix(toward*nearSide,raised,nasal);
    vec4 front=texture2D(pigment,st,-.55), side=texture2D(second,quarter.xy,-.55);
    vec3 smoothFront=textureLod(pigment,st,2.4).rgb;
    vec3 smoothSide=textureLod(second,quarter.xy,3.25).rgb;
    float overlap=masks.r*front.a*(1.-max(nasal,max(masks.b,masks.a)));
    overlap*=smoothstep(-.31,.53,lateral);
    float turnLight=oblique*(1.-reflectedSun(smoothFront,smoothSide,overlap));
    vec4 albedo=mix(front,side,turnLight);
    vec3 sharp=mix(front.rgb-smoothFront,side.rgb-smoothSide,turnLight);
    float lip=masks.b;
    float socket=masks.a;
    float pore=grain(local*1830.);
    float thread=grain(local*698.);
    float fleck=grain(local*143.);
    float footprint=max(length(dFdx(local)),length(dFdy(local)));
    float fine=1.-smoothstep(.00015,.00052,footprint);
    float fineHeight=(.56*pore+.32*thread+.12*fleck-.5)*fine;
    vec3 X=dFdx(P),Y=dFdy(P),s=cross(Y,n),t=cross(n,X);
    float determinant=dot(X,s);
    float bump=.000026*fineHeight;
    vec3 micro=normalize(n-sign(determinant)*(dFdx(bump)*s+dFdy(bump)*t)/max(.0000000001,abs(determinant)));
    float nv=clamp(dot(n,V),.0,1.);
    float fringe=1.-smoothstep(.0,.56,nv);
    float mask=max(masks.r,oblique)*albedo.a;
    // Express the neck in the same unposed coordinates as the face. This
    // keeps the jaw's penumbra attached even during a turn or a nod.
    float below=jaw.y-local.y;
    float neck=smoothstep(-.022,.016,below)*(1.-smoothstep(.127,.185,below));
    neck*=1.-smoothstep(.067,.112,abs(local.x-jaw.x));
    float throat=smoothstep(.012,.092,below);
    // Blend light across the turn from the cheekbone to the ear, fading
    // any remaining highlights that belong to the reference studio.
    float reach=abs(lateral);
    float depth=local.z-orbit.z;
    float cheek=smoothstep(.65,1.44,reach)*(1.-smoothstep(2.29,2.83,reach));
    cheek*=smoothstep(-.075,-.018,depth)*(1.-smoothstep(.025,.060,depth));
    cheek*=smoothstep(-.012,.044,-below)*(1.-smoothstep(.039,.083,local.y-orbit.y));
    cheek*=1.-max(lip,socket);
    float high=max(.0,brightness(albedo.rgb)-1.29*brightness(base)-.02);
    float roll=high/(.62*brightness(base)+.045+high);
    albedo.rgb*=1.-.46*cheek*roll*(1.-smoothstep(.55,.97,mask));
    // The lamp also reaches the side planes. Limit over-saturation in
    // the penumbra where only unpainted skin receives it.
    vec3 restTone=base*mix(vec3(1.),vec3(.99,1.24,1.30),max(neck,cheek));
    vec3 detail=clamp(.35*sharp,vec3(-.045),vec3(.045));
    vec3 dye=mix(restTone,albedo.rgb+detail*(1.-.55*socket-.19*lip),mask);
    dye*=1.+.051*fineHeight+.026*(fleck-.5);
    vec3 light=undeveloped(clamp(dye,vec3(.004),vec3(.894)));
    float warmBounce=.84*warmth/(.35+dot(lamp-P,lamp-P)*7.);
    float facing=dot(n,L);
    float key=.54*max(0.,dot(n,soft))+.26*max(0.,dot(n,fill));
    float body=.93*smoothstep(-.67,.91,facing);
    float edge=pow(max(0.,dot(n,rim)),1.45);
    vec3 incident=vec3(.075,.102,.184)+vec3(.59,.66,.83)*key+
       vec3(.86,.51,.30)*warmBounce*body+blue*edge*1.85;
    float scatter=pow(1.-abs(facing),3.);
    float tissue=masks.g;
    vec3 strip=normalize(vec3(.96,.2,-.35));
    float backlight=pow(max(0.,dot(n,strip)),1.86);
    incident+=vec3(1.53,.84,.44)*backlight;
    incident+=vec3(.043,.126,.27)*max(0.,dot(n,vec3(-.91,.26,-.11)));
    // A trace of cool skylight under the jaw and in the concha.
    // Keep the portrait's low-frequency light. Only the unpainted regions
    // need a full second lighting pass. The practical light and its specular
    // reflection move normally over the whole surface.
    vec3 bounce=mix(vec3(.91,.947,.969),vec3(.976,.971,.964),body);
    bounce+=.027*incident+.027*blue*edge;
    vec3 oral=local-bite;
    float cavity=1.-smoothstep(.006,.014,abs(oral.y));
    cavity*=1.-smoothstep(.012,.025,abs(oral.x));
    cavity*=1.-smoothstep(-.014,.001,oral.z);
    float visibility=mix(tissue,mix(.90+.1*tissue,tissue,cavity),mask);
    // Dark skin reflects the amber edge more distinctly against the neck
    // shadow. Keep a small amount of warm return down to the collar.
    float shade=1.-smoothstep(.082,.23,brightness(base));
    float shadow=.283+.176*throat;
    visibility=mix(visibility,max(visibility,shadow),neck);
    float collar=smoothstep(-1.45,1.35,lateral)*(.42+.58*throat);
    vec3 wash=vec3(.041,.061,.075)+.055*warm*warmBounce;
    wash+=shade*vec3(.19,.056,.018)*(.41+.93*collar);
    wash+=vec3(.046,.027,.013)*collar;
    visibility=mix(visibility,max(visibility,.63),cheek*(1.-mask));
    incident+=cheek*(.228*warm+vec3(.071,.070,.061));
    // Faint, directional transmission at the exposed ear and jaw.
    float lobeEdge=smoothstep(1.54,2.48,reach)*smoothstep(-.135,-.073,depth);
    lobeEdge*=1.-smoothstep(-.013,.054,local.y-orbit.y);
    lobeEdge*=smoothstep(-.008,.062,-below);
    visibility=mix(visibility,max(visibility,.48),lobeEdge);
    incident+=.22*warm*lobeEdge;
    vec3 diffuse=light*(mix(incident,bounce,mask)+neck*(1.-mask)*wash)*visibility;
    diffuse*=1.+(.097*neck+.053*cheek)*(1.-mask)*(fleck-.5);
    diffuse+=vec3(.0015,.0026,.0055)*max(0.,.2-n.x)*max(.0,1.-mask);
    diffuse+=vec3(.018,.002,.001)*warmBounce*(scatter*.33+fringe*.18)*tissue;
    // A dry, broad lobe over the cheek and the oilier, narrow highlight on the lips.
    float wet=.62*lip+.12*socket;
    float gloss=1.+1.8*wet;
    vec3 spec=(warm*warmBounce*lobe(micro,L,V,63.+wet*65.)*.019+
               vec3(.86,.91,1.)*lobe(micro,soft,V,86.)*.009+
               blue*lobe(micro,rim,V,59.)*.068)*gloss*tissue;
    spec*=1.-.61*mask;
    vec3 fuzz=fringe*(.010*warm*body+.026*blue*edge);
    vec3 plate=normalize(vec3(.689,1.326,.246)-P);
    float ice=pow(max(0.,dot(n,plate)),1.59);
    diffuse+=light*page*ice*.74*visibility;
    spec+=page*lobe(micro,plate,V,65.)*.018;
    gl_FragColor=vec4(diffuse+spec+fuzz*tissue,1.);
  }`;

const eye=`
  ${lighting}
  uniform vec3 center,upper,lower;
  uniform vec3 colour,page;
  // Lid landmarks are expressed in the moving eyeball's rest space.
  // Light gets through the lower tear line. The upper one casts the shade.
  float lidShadow(vec3 p){
    vec2 top=(upper.xy-center.xy)*1000.;
    vec2 base=(lower.xy-center.xy)*1000.;
    vec2 d=p.xx-vec2(top.x,base.x);
    float h=top.y-p.y-.024*d.x*d.x;
    float b=p.y-base.y-.011*d.y*d.y;
    return (.46+.54*smoothstep(-.65,2.16,h))*(.72+.28*smoothstep(-.41,1.84,b));
  }
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P),L=normalize(lamp-P);
    vec3 p=(local-center)*1000.;
    vec2 q=.995*(p.xy+vec2(.0,.14));
    float theta=atan(q.y,q.x);
    float r=length(q);
    float rimDark=smoothstep(4.40,5.72,r);
    float fibre=grain(vec3(normalize(q+.0001)*64.,r*.56))-.5;
    float strand=sin(109.*theta+.64*r)+.58*sin(162.*theta-.61*r);
    float ring=.59+.4*fibre+.086*strand+.11*sin(7.*r+4.*fibre);
    vec3 iris=colour*(1.-.84*rimDark)*ring*(.67+.65*max(.0,-q.y*.27));
    iris=iris*vec3(1.81,2.04,2.24)+vec3(.007,.004,.003)*(1.-rimDark);
    iris=mix(iris,vec3(.0012,.0011,.0018),1.-smoothstep(2.79,3.05,r));
    float vascular=grain(p*.25)*.052;
    vec3 sclera=vec3(.341,.312,.296)-vascular;
    vec3 pigment=mix(sclera,iris,(1.-smoothstep(5.66,6.03,r))*step(5.,p.z));
    float off=length(p.xy*vec2(.071,.136));
    float shade=(.706-.22*smoothstep(.24,1.03,off))*(.965-.35*smoothstep(-1.8,3.4,p.y));
    float clear=lidShadow(p);
    vec3 radiance=pigment*shade*(vec3(.52,.55,.67)+warm*max(.0,dot(L,n))*.57*warmth);
    vec3 plate=normalize(vec3(.689,1.326,.246)-P);
    radiance+=page*pigment*shade*.51*max(0.,dot(n,plate));
    // Two separate catches: the low orange globe and a high window strip.
    vec3 glint=warm*warmth*(2.45*lobe(n,L,V,1300.)+.091*lobe(n,L,V,99.));
    glint+=vec3(.72,.83,1.)*(1.75*lobe(n,soft,V,890.)+.079*lobe(n,fill,V,183.));
    glint+=page*.48*lobe(n,plate,V,556.);
    // Broad reflection of the high transom, visible above the iris.
    vec3 window=normalize(vec3(-.167,.404,.884));
    glint+=vec3(.66,.79,1.)*(.064*lobe(n,window,V,79.)+.42*lobe(n,window,V,970.));
    gl_FragColor=vec4(radiance*clear+glint*smoothstep(.16,.58,clear)*(1.-.61*smoothstep(2.3,5.,p.y)),1.);
  }`;

const teeth=`
  ${lighting}
  uniform vec3 bite;
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P),L=normalize(lamp-P);
    vec3 p=(local-bite)*1000.;
    float ambient=(.18+.67*smoothstep(-13.,-4.,p.z))*(1.-.78*smoothstep(7.,17.,abs(p.x)));
    vec3 ivory=mix(vec3(.26,.205,.178),vec3(.12,.027,.020),smoothstep(4.8,8.6,abs(p.y)));
    vec3 face=ivory*(.33+.49*max(.0,dot(n,soft))+.37*warm*max(.0,dot(n,L)));
    gl_FragColor=vec4(ambient*(face+.18*warm*lobe(n,L,V,97.)),1.);
  }`;

const tone={
  sophia:[0xb77b61,0x513020],mara:[0x975c3c,0x48281c],
  captain:[0xa06341,0x51321f],malik:[0x73412b,0x3b2118]
};

// Recover each reference camera's azimuth and elevation in head space.
// The second portrait is lower than the first, especially for Malik and Mara.
function bearing({rotation,shift}){
  const inverse=new T.Quaternion().fromArray(rotation).invert();
  const v=new T.Vector3(...shift).negate().applyQuaternion(inverse);
  return new T.Vector2(Math.atan2(-v.x,v.z),Math.atan2(v.y,Math.hypot(v.x,v.z)));
}

export function complexion(key,meta,rest,texture,turn,light){
  const front=bearing(meta.samples.front);
  const turnOffset=bearing(meta.samples.turn).sub(front);
  const [skinTone,iris]=tone[key];
  const colour=new T.Color(iris);
  const materials=[];
  function make(fragmentShader,fields={}){
    const uniforms={lamp:{value:light.lamp},warmth:{value:light.power}};
    for(const [k,v] of Object.entries(fields))uniforms[k]={value:v};
    const finish=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader});
    finish.defaultAttributeValues.turning=[0,0,0];
    materials.push(finish);
    return finish;
  }
  const page=light.page??new T.Color(0);
  const base=make(skin,{pigment:texture,second:turn,toward:0,raised:0,page,base:new T.Color(skinTone),
    orbit:new T.Vector3(...meta.eyes[1]),jaw:new T.Vector3().fromArray(rest,16958*3),
    nose:new T.Vector3().fromArray(rest,17088*3),bite:new T.Vector3().fromArray(rest,2883*3)});
  const enamel=make(teeth,{bite:new T.Vector3().fromArray(rest,2883*3)});
  const eyes=meta.eyes.map((p,i)=>{
    const ring=meta.rings[i];
    const onLid=at=>new T.Vector3().fromArray(rest,ring[at]*3);
    return make(eye,{center:new T.Vector3(...p),colour,page,
      upper:onLid(3*ring.length/4),lower:onLid(ring.length/4)});
  });
  return {0:base,1:enamel,3:eyes[1],4:eyes[0],
    lids(upper,lower){
      eyes.forEach(({uniforms},i)=>{
        uniforms.upper.value.copy(upper[i]);
        uniforms.lower.value.copy(lower[i]);
      });
    },
    incidence(angle,elevation){
      const yaw=angle-front.x;
      const tilt=elevation-front.y;
      const side=yaw/turnOffset.x;
      const up=(yaw*turnOffset.x+tilt*turnOffset.y)/turnOffset.lengthSq();
      base.uniforms.toward.value=T.MathUtils.smoothstep(side,.02,.985);
      base.uniforms.raised.value=T.MathUtils.smoothstep(up,.18,.87);
      // Body and head share this material. Refresh it for this lens,
      // including a cut from a reflected view to the principal camera.
      base.uniformsNeedUpdate=true;
    },
    dim(amount){for(const mat of materials)mat.uniforms.warmth.value=amount;}};
}

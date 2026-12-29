// The receiver of the Listeners. The builders see with their wings, and this is the greatest wing that they ever grew: twenty-six rays on one
// joint, a web of skin between them, along every ray a row of small domes of glass that feel light. It is hollow towards the stars.
// The rays unfold in the vertex shader, so one ray and one strip of web are enough for the whole fan.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {film,opticsSize} from './light-fineness.mjs';
import {engrave,finishFor} from './surface-detail.mjs';
import {model,picture} from './assets.mjs';
import {ease} from './sea.mjs';
import {medium} from './listeners-sea.mjs';
import {membrane,webSurface} from './listeners-nacre.mjs';
import {metalwork} from './listeners-metalwork.mjs';
import {inGlass} from './recording-mirror.mjs';

const rays=26, gaps=rays-1, widest=84*Math.PI/180, pinRadius=1.36;
export const lampGold=new T.Color(1,.56,.20);
const rayScale=share=>.735+.265*Math.cos(Math.PI*share)**.8;

/** Half the distance between the outermost tips above water while the open fan rises. */
export function emergingSpan(hub){
  const rim=share=>pinRadius+11*rayScale(share);
  if(hub<=-rim(0)) return 0;
  let inner=0, outer=.5;
  for(let step=0;step<12;step++){
    const share=(inner+outer)*.5;
    if(hub+rim(share)*Math.cos(2*widest*share)>0) inner=share;
    else outer=share;
  }
  return rim(inner)*Math.sin(2*widest*inner);
}

const unfolding=`
  uniform vec3 hub;
  uniform vec3 pinOf[${rays}], wayOf[${rays}], bowOf[${rays}];
  uniform vec2 sizeOf[${rays}];   // length against the longest ray, and how far the water bends it back
  uniform float lampOf[${rays}];
  uniform float hollow;           // metres by which the tips stand in front of the joint
  uniform float flip;             // 1 for the mirror image in the water
  vec3 acrossOf(vec3 way){return normalize(vec3(way.y,-way.x,0.));}
  vec3 onRay(int i,float r){
    float t=r/11.;
    return pinOf[i]+wayOf[i]*r*sizeOf[i].x+bowOf[i]*4.*t*(1.-t)+acrossOf(wayOf[i])*sizeOf[i].y*t*t+vec3(0.,0.,hollow*t*t);
  }
  vec3 lampAt(int i){return onRay(i,11.);}
  vec4 inPicture(vec3 world){
    float level=-dot(world.xz,world.xz)/84000.;
    if(flip>.5) world.y=2.*level-world.y;
    return projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const throughLens=`
  uniform float flip;
  vec3 eyeOf(){return vec3(cameraPosition.x,cameraPosition.y*(1.-2.*flip),cameraPosition.z);}
  vec3 developed(vec3 light,vec3 world){
    // Only the part of the fan on the viewer's side can be reflected.
    // Flattening the rest into the surface would put lit tips on the seam.
    if(flip>.5&&(world.y-levelAt(world.xz))*cameraPosition.y<0.) discard;
    vec3 way=world-eyeOf();
    float far=length(way);
    if(flip<.5&&underWater()) return throughWater(light,way/far,far);
    return light;
  }`;

// A wet edge reflects the last band of twilight on one side and the
// blue sky on the other. Broaden the highlight on a subpixel strand.
const sideLight=/* glsl */`
  vec3 sideLight(vec3 n,vec3 v,float polish){
    vec3 ray=reflect(-v,n);
    float width=1.+.78*length(fwidth(n));
    float west=dot(ray,vec3(-.943,.104,.314)), east=dot(ray,vec3(.865,.32,.385));
    float sky=pow(max(east,0.),14./width);
    float sunset=pow(max(west,0.),9./width);
    float reed=exp(-31.*ray.y*ray.y)*smoothstep(.15,.94,abs(ray.x));
    return (vec3(1.,.47,.145)*sunset+vec3(.29,.61,1.)*sky+vec3(.53,.26,.136)*reed)*polish/width;
  }`;

// The narrow spokes flicker over the luminous glass when they shrink below
// a pixel. Average the static relief in the plane of the panes using the
// same mipmapped portraits as the field. The live signal slots are excluded.
const roseFinish=/* glsl */`
  uniform sampler2D roseOn, roseOff;
  uniform vec4 roseUv;
  uniform vec3 hub;
  uniform float focalPixels;
  vec3 roseLight(vec3 at,vec3 v,vec3 light,float lamp){
    float pixel=1./(focalPixels*gl_FragCoord.w);
    float amount=.84*smoothstep(.022,.057,pixel)*smoothstep(.72,.92,v.z)*smoothstep(-.12,.36,hub.y);
    if(amount<=0. || roseUv.x==0.) return light;
    vec3 p=at-hub;
    vec2 onPane=p.xy+v.xy*((.345-p.z)/v.z);
    float r=length(onPane);
    amount*=smoothstep(.22,.35,r)*(1.-smoothstep(1.34,1.5,r));
    if(amount<=0.) return light;
    vec2 uv=onPane*roseUv.xy+roseUv.zw, step_=pixel*roseUv.xy;
    vec2 u=vec2(step_.x,0.), w=vec2(0.,step_.y);
    vec3 off=textureGrad(roseOff,uv,u,w).rgb;
    vec3 on=textureGrad(roseOn,uv,u,w).rgb;
    return mix(light,mix(off,on,lamp),amount);
  }`;

const bronzeShader=`
  ${medium}
  ${sideLight}
  ${finishFor('bronze')}
  ${throughLens}
  uniform sampler2D worn;
  uniform vec3 lampLight;
  uniform float hubLight, crust, wet;
  centroid varying vec3 at, facing, toLampA, toLampB, toLampC, fromHub;
  varying vec3 lampsOn;
  varying vec2 sheet;
  #ifdef STANDING
    ${roseFinish}
    // On an edge-on spoke the pixel centre can be far outside the
    // triangle. Sample occlusion where the metal covers the pixel.
    centroid varying vec3 rest, restNormal; centroid varying vec2 shade;
    vec3 skinOf(float size){
      vec3 w=pow(abs(restNormal),vec3(5.)); w/=max(w.x+w.y+w.z,1.e-8);
      return w.x*texture2D(worn,rest.zy*size).rgb+w.y*texture2D(worn,rest.xz*size).rgb+w.z*texture2D(worn,rest.xy*size).rgb;
    }
  #endif
  float lobe(float nh,float a){float q=nh*nh*(a*a-1.)+1.;return a*a/(3.1416*q*q);}
  vec3 lamp(vec3 to,float strength,vec3 n,vec3 v,vec3 tint,vec3 skin,float rough){
    float far2=dot(to,to)+.02;
    vec3 l=to/sqrt(far2), h=normalize(l+v);
    float falls=max(dot(n,l),0.);
    return strength*lampLight/far2*falls*(skin*.318+tint*lobe(max(dot(n,h),0.),rough*rough)*.35);
  }
  void main(){
    vec3 n=normalize(facing), v=normalize(eyeOf()-at);
    #ifdef STANDING
      vec3 map=skinOf(1.1), wide=skinOf(.31);
      vec2 coverage=clamp(shade,0.,1.);
      float free=coverage.x*coverage.x, pane=coverage.y;
    #else
      vec3 map=texture2D(worn,sheet).rgb, wide=texture2D(worn,sheet*.23+.37).rgb;
      float free=smoothstep(1.2,3.6,length(fromHub)), pane=0.;
    #endif
    float height=map.r*.6+wide.r*.4;
    vec3 dx=dFdx(at), dy=dFdy(at), u=cross(dy,n), w=cross(n,dx);
    float det=dot(dx,u);
    n=normalize(n-clamp(sign(det)*(u*dFdx(height)+w*dFdy(height))*.012/max(abs(det),1e-9),-.7,.7));
    if(dot(n,v)<0.) n=normalize(n-1.05*dot(n,v)*v);
    float green=clamp(smoothstep(.35,.95,wide.b*.8+map.b*.55)*.85+crust,0.,1.);
    float rough=clamp(mix(map.g*.8+.12,.86,green)-.22*wet,.16,.95);
    vec3 tint=mix(vec3(.56,.30,.097)*(.55+.75*map.r),vec3(.035,.05,.04),green);
    ${engrave(`
    #ifdef STANDING
      metalGrain(rest,at,1.-green,tint,rough,n);
    #else
      metalGrain(vec3(sheet,0.),at,1.-green,tint,rough,n);
    #endif
    `)}
    vec3 skin=mix(vec3(.020,.011,.006),vec3(.034,.135,.116)*(.5+map.r),green);
    skin=mix(skin,vec3(.23,.20,.145)*(.45+1.1*map.r),crust*.7);
    float grazing=1.-clamp(dot(n,v),0.,1.);
    float edge=pow(grazing,5.);
    vec3 mirror_=reflect(-v,n);
    // Creases and the roots of the rays see less of the water around them.
    float open=(.30+.60*map.r)*(.10+.90*free);
    vec3 around=surroundings(at,mirror_)*open, soft=surroundings(at,n)*open*.7;
    vec3 light=skin*soft+(tint+(1.-tint)*edge*(1.-rough))*mix(around,soft,rough*.7);
    float exposed=smoothstep(-1.4,.08,at.y-levelAt(at.xz));
    light+=exposed*(.17+.83*free)*sideLight(n,v,1.-rough*.72)*mix(tint,vec3(.58,.73,.81),.28+.48*edge);
    // Morning sun, already golden green after its way through the water.
    vec3 h=normalize(water.toSun+v);
    vec3 sun=sunAt(at);
    light+=sun*max(dot(n,water.toSun),0.)*(skin*.318+tint*lobe(max(dot(n,h),0.),rough*rough)*.4);
    // The sun behind it draws a bright line along every edge.
    light+=sun*vec3(1.20,.70,.22)*pow(grazing,3.)*pow(max(dot(-v,water.toSun),0.),4.)*.28;
    light+=lamp(toLampA,lampsOn.x,n,v,tint,skin,rough)+lamp(toLampB,lampsOn.y,n,v,tint,skin,rough)+lamp(toLampC,lampsOn.z,n,v,tint,skin,rough);
    // The panes of the rose light the ribs that stand before them, and graze the roots of the rays.
    light+=hubLight*lampLight*pane*(skin+tint*.75)*1.38;
    float r2=dot(fromHub,fromHub);
    vec3 toPane=normalize(vec3(-fromHub.xy,sign(fromHub.z)*.55-fromHub.z));
    light+=hubLight*lampLight/(r2+.8)*(.25+.75*max(dot(n,toPane),0.))*(skin+tint*.5)*(.10+.45*free);
    #ifdef STANDING
      float radius=length(rest.xy);
      float amber=1.-smoothstep(.06,.27,abs(radius-1.37));
      light+=hubLight*amber*lampLight*(.026+.29*pane+.025*grazing);
    #else
      float filament=1.-smoothstep(.44,.95,abs(dot(n,v)));
      light+=lampLight*lampsOn.x*free*(.012+.068*filament)*(1.-.62*green);
    #endif
    #ifdef STANDING
      light=roseLight(at,v,light,hubLight);
    #endif
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

const webShader=membrane(throughLens);

// Only the submerged face can see the operator. Keep the near-field
// reflection out of the upside-down fan used by the sea.
const glassLight=`
  ${inGlass}
  vec3 reflectedLight(vec3 at,vec3 n,vec3 v,float scatter){
    vec3 field=surroundings(at,reflect(-v,n));
    if(flip>.5 || silver<=0.) return field;
    vec4 image=reflectionOfOperator(at,n,scatter);
    image*=smoothstep(0.,.24,levelAt(at.xz)-at.y);
    return field*(1.-image.a)+image.rgb*vec3(1.13,1.36,1.48);
  }
  float surfaceReturn(vec3 at,float cosine,float coat){
    float wet=smoothstep(-.04,.04,levelAt(at.xz)-at.y);
    return mix(mirrored(abs(cosine),1.5),wetReflection(cosine,1.5,coat),wet);
  }`;

const lampShader=`
  ${medium}
  ${throughLens}
  ${glassLight}
  centroid varying vec3 at, facing;
  varying float shining;
  uniform vec3 lampLight;
  void main(){
    vec3 v=normalize(eyeOf()-at), n=normalize(facing);
    float core=pow(abs(dot(n,v)),2.4);
    vec3 colour=mix(vec3(1.,.35,.018),lampLight,core);
    vec3 light=colour*shining*(1.8+14.*core)+.01;
    light+=reflectedLight(at,n,v,.014)*surfaceReturn(at,dot(n,v),.008);
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

// The domes are eyes: dark glass that catches every light around it, with a faint glimmer of its own while the wing is awake.
// A call runs through them from the joint to the tips.
const pitShader=`
  ${medium}
  ${throughLens}
  ${glassLight}
  centroid varying vec3 at, facing; centroid varying float along, side; varying vec4 blur;
  uniform vec3 lampLight;
  uniform float watching;
  uniform vec2 calls;     // Metres travelled along the ray by the last two signals.
  void main(){
    vec3 v=normalize(eyeOf()-at), n=normalize(facing), r=reflect(-v,n);
    float edge=surfaceReturn(at,dot(n,v),.030);
    float own=.5+.5*sin(39.25*along+side*10.65+sin(along*7.12));
    vec2 front=(along-calls)/.9, pulses=exp(-front*front);
    float wave=pulses.x+pulses.y;
    vec3 light=reflectedLight(at,n,v,.014)*edge*2.+vec3(.004,.006,.006)
      +lampLight*(watching*(.045+.56*own*own*own)*(.4+.6*along/11.)+5.*wave)*(.35+.65*pow(max(dot(n,v),0.),2.));
    light+=sunAt(at)*pow(max(dot(r,water.toSun),0.),60.)*4.;
    light+=vec3(.067,.34,.77)*watching*pow(max(0.,dot(r,vec3(.677,.61,.41))),7.);
    // Mix the resolved disc with a unit-integral, truncated Gaussian.
    float area=blur.w*mix(1.,4.55055*exp(-4.5*dot(blur.xy,blur.xy)),blur.z);
    vec3 mean=lampLight*(watching*(.045+.56*mix(own*own*own,.3125,.23))*(.4+.6*along/11.)+5.*wave)*.72+vec3(.012,.013,.019);
    light=mix(light,mean,blur.z);
    gl_FragColor=vec4(developed(light,at),area);
  }`;

const paneShader=`
  ${medium}
  ${finishFor()}
  ${throughLens}
  ${glassLight}
  centroid varying vec3 at, facing;
  varying vec2 sheet;
  uniform sampler2D worn;
  uniform vec3 lampLight, middle;
  uniform float shining, marks;
  ${roseFinish}
  void main(){
    vec3 v=normalize(eyeOf()-at), p=at-middle;
    float grain=texture2D(worn,p.xy*.55).r, layers=texture2D(worn,p.yx*vec2(.21,1.7)).r, r=length(p.xy);
    // Nacre is laid down in thin sheets: fine lines of growth, thicker and thinner places.
    vec3 light=marks>.5?lampLight*shining*9.:lampLight*vec3(1.,.86,.72)*shining*(.24+1.32*exp(-r*r*2.6))*(.10+.9*grain*grain+.55*layers);
    vec3 n=normalize(facing);
    // Two rings of nacre behind the face collect light from different
    // elevations. Their facets sit between the twelve bronze spokes.
    float pane=(1.-marks)*step(.99,n.z)*step(.25,p.z);
    float petal=cos(12.*atan(p.y,p.x));
    float well=exp(-80.*(r-.66)*(r-.66));
    vec3 amber=vec3(1.,.78,.51)*(.66+.34*well);
    vec3 opal=mix(amber,vec3(.52,1.06,1.46),(.5-.5*petal)*smoothstep(.57,1.3,r));
    light*=mix(vec3(1.),opal*(1.12-.30*petal),pane);
    light+=pane*lampLight*shining*well*.095;
    ${engrave(`
    float layer=r*412.+grain*7.+layers*2.;
    float thin=1.-smoothstep(1.,3.,fwidth(layer));
    n=raisedBy(n,at,sin(layer)*.000067,pane*thin);
    light*=1.+pane*thin*.082*cos(layer+vec3(11.,14.,17.)*dot(n,v));
    `)}
    float sector=radians(30.);
    float outer=smoothstep(.96,1.,r);
    float angle=(floor(atan(p.y,p.x)/sector)+.5)*sector-radians(mix(2.5,11.,outer));
    float tilt=mix(.338,.84,outer);
    vec3 facet=normalize(vec3(tilt*vec2(cos(angle),sin(angle)),1.));
    // The lower scales face the dark water and have a thicker backing.
    float coat=pane*smoothstep(.0,.24,levelAt(at.xz)-at.y)*mix(.08,.45,smoothstep(-.5,.5,-p.y));
    float edge=surfaceReturn(at,dot(n,v),.019);
    float extra=wetReflection(dot(n,v),1.5,.019+coat)-wetReflection(dot(n,v),1.5,.019);
    light*=1.-extra;
    light+=vec3(1.,.93,.81)*(min(.61,edge)*reflectedLight(at,n,v,.014)+extra*reflectedLight(at,facet,v,.0007));
    if(marks<.5) light=roseLight(at,v,light,shining);
    gl_FragColor=vec4(developed(light,at),1.);
  }`;

// The twelve lenses sit in the circular openings of the original rose.
// The two signal marks must stay exposed at its centre.
const brass=1, gold=2, eye=3, pearl=4;
function roseInlay(){
  const {hoop,lens,strand,geometry}=metalwork(), step=Math.PI/6;
  for(const [r,z,gauge] of [[1.42,.398,.026],[1.355,.377,.013],[.98,.38,.016],[.422,.406,.014],[.337,.407,.013]]){
    hoop(gold,[0,0,z],r,gauge,opticsSize(48,112),opticsSize(5,8));
  }
  for(let i=0;i<12;i++){
    const a=(i+.5)*step, polar=(r,z,angle=a)=>[r*Math.cos(angle),r*Math.sin(angle),z];
    const pin=polar(1.20,.339);
    hoop(brass,pin,.099,.021,opticsSize(12,28));
    lens(eye,pin,[.088,.088,.074],opticsSize(8,20),opticsSize(5,10));
    lens(pearl,polar(.509,.385),[.071,.034,.041],opticsSize(8,14),6,a);
    if(!film.ultra) continue;
    // The raised leaves grow together into the inner lip of the rose.
    for(const hand of [-1,1]){
      strand(gold,t=>.009+.009*t*t,20,6,t=>{
        const arc=.14*Math.sin(Math.PI*t);
        return polar(.43+.55*t,.388+.014*Math.sin(2*Math.PI*t),a+hand*arc);
      });
      strand(brass,.012,18,6,t=>polar(1.09+.257*t,.345,a+hand*(.104+.11*Math.sin(Math.PI*t))));
    }
  }
  for(let i=0;i<rays;i++){
    const a=2*widest*(i/gaps-.5);
    const x=1.416*Math.sin(a), y=1.416*Math.cos(a);
    lens(brass,[x,y,.403],[.059,.067,.032],opticsSize(6,12),5,-a);
    lens(gold,[x,y,.426],[.030,.034,.016],opticsSize(6,10),4,-a);
  }
  return geometry();
}

// The growth rings on the blade are the seats of the cords. Leave a
// channel along the front for the row of light-sensitive glass domes.
function clasps(stations){
  const {strand,lens,geometry}=metalwork();
  for(const r of stations){
    const taper=(1-r/11)**1.25;
    const width=.040+.133*taper, height=.036+.143*taper;
    const gauge=.013+.008*taper;
    for(const hand of [-1,1]){
      strand(hand<0?brass:gold,gauge,22,6,t=>{
        const a=.52+(2*Math.PI-1.04)*t;
        return [width*Math.sin(a),r+hand*.049*(1+.32*Math.cos(2*a)),height*Math.cos(a)];
      });
      lens(gold,[hand*width,r,0],[gauge*1.44,.091,gauge*1.44],8,5);
    }
  }
  // Three small prongs hold a warm lens above the last clasp.
  for(let k=0;k<3;k++){
    const a=2*Math.PI*k/3-.52;
    strand(gold,t=>.015*(1.-.78*t),18,6,t=>{
      const r=.050+.067*Math.sin(Math.PI*t)-.033*t;
      return [Math.cos(a)*r,10.83+.46*t,Math.sin(a)*r];
    });
  }
  return geometry();
}

const fittingShader=/* glsl */`
  ${medium}
  ${throughLens}
  ${sideLight}
  varying float surface, awake;
  centroid varying vec3 at, facing;
  #ifndef BLADE
    ${roseFinish}
  #endif
  void main(){
    vec3 n=normalize(facing), v=normalize(eyeOf()-at), r=reflect(-v,n);
    float rim=1.-clamp(dot(n,v),0.,1.);
    float gilded=step(1.5,surface);
    vec3 reflection=surroundings(at,r)+sideLight(n,v,.73);
    vec3 light=reflection*mix(vec3(.58,.35,.21),vec3(1.,.78,.39),gilded);
    light+=vec3(.99,.44,.112)*(.052+.11*gilded+.19*rim)*(.05+.95*awake);
    if(surface>2.5){
      vec3 blue=mix(vec3(.006,.035,.110),vec3(.045,.56,1.),pow(max(0.,-n.y),1.65));
      vec3 pearl=mix(vec3(.59,.226,.07),vec3(1.16,.82,.47),pow(max(n.z,0.),1.8));
      light=mix(blue,pearl,step(3.5,surface))*awake+(.32+.7*rim)*reflection;
      light+=vec3(.49,.87,1.)*awake*pow(max(0.,dot(r,vec3(-.54,.66,.52))),12.);
    }
    #ifndef BLADE
      light=roseLight(at,v,light,awake);
    #endif
    gl_FragColor=vec4(developed(light,at),1.);
  }`;
const fittingVertex=/* glsl */`
  ${unfolding}
  uniform float hubLight;
  attribute float skin;
  varying float surface, awake;
  centroid varying vec3 at, facing;
  #ifdef BLADE
    attribute float ray;
  #endif
  void main(){
    surface=skin;
    #ifdef BLADE
      int i=int(ray+.5);
      float r=min(position.y,10.6);
      vec3 way=wayOf[i], across=acrossOf(way), out_=cross(across,way);
      at=hub+onRay(i,r)+way*(position.y-r)+across*position.x+out_*position.z;
      facing=normalize(across*normal.x+way*normal.y+out_*normal.z);
      awake=lampOf[i];
    #else
      at=hub+position;
      facing=normal;
      awake=hubLight;
    #endif
    gl_Position=inPicture(at);
  }`;

const passing=`centroid varying vec3 at, facing, toLampA, toLampB, toLampC, fromHub; varying vec3 lampsOn; varying vec2 sheet;`;
const lampsNear=`
    int before=max(i-1,0), after=min(i+1,${rays-1});
    toLampA=lampAt(i)-p; toLampB=lampAt(before)-p; toLampC=lampAt(after)-p;
    lampsOn=vec3(lampOf[i],before==i?0.:lampOf[before],after==i?0.:lampOf[after]);`;
const vertex={
  standing:`${unfolding} ${passing} attribute vec4 shade_; centroid varying vec3 rest, restNormal; centroid varying vec2 shade;
    void main(){
      at=position+hub; facing=restNormal=normal; rest=position; shade=shade_.xy; sheet=vec2(0.); fromHub=vec3(position.xy,position.z*1.4);
      toLampA=toLampB=toLampC=vec3(0.,40.,0.); lampsOn=vec3(0.);
      gl_Position=inPicture(at);
    }`,
  ray:`${unfolding} ${passing} attribute float ray;
    void main(){
      int i=int(ray+.5);
      float r=min(position.y,10.6), tip=position.y-r;
      vec3 way=wayOf[i], across=acrossOf(way), out_=cross(across,way);
      vec3 p=onRay(i,r)+way*tip+across*position.x+out_*position.z;
      vec3 ahead=normalize(onRay(i,min(r+.2,11.))-onRay(i,min(r+.2,11.)-.2));
      facing=normalize(across*normal.x+ahead*normal.y+out_*normal.z);
      ${lampsNear}
      fromHub=vec3(p.xy,p.z); sheet=uv*vec2(1.,.55)+ray*.37; at=p+hub;
      gl_Position=inPicture(at);
    }`,
  drop:`${unfolding} centroid varying vec3 at, facing; varying float shining; attribute float ray;
    void main(){
      int i=int(ray+.5);
      vec3 way=wayOf[i], across=acrossOf(way);
      at=hub+onRay(i,10.6)+way*(position.y-10.6)+across*position.x+cross(across,way)*position.z;
      facing=normalize(across*normal.x+way*normal.y+cross(across,way)*normal.z);
      shining=lampOf[i];
      gl_Position=inPicture(at);
    }`,
  pit:`${unfolding} centroid varying vec3 at, facing; centroid varying float along, side; varying vec4 blur; attribute float ray;
    uniform float focalPixels;
    attribute vec3 dome;
    void main(){
      int i=int(ray+.5);
      vec3 way=wayOf[i], across=acrossOf(way), out_=cross(across,way);
      at=hub+onRay(i,position.y)+across*position.x+out_*position.z;
      facing=normalize(across*normal.x+way*normal.y+out_*normal.z);
      gl_Position=inPicture(at);
      float pixels=focalPixels/gl_Position.w;
      float radius=max(.0001,pixels*dome.y);
      float unresolved=1.-smoothstep(.95,2.4,radius);
      // Enlarge only unresolved domes. Scale the opacity by inverse area
      // so a shrinking dome carries its light to the neighbouring pixels.
      float support=max(4.55055,2.25+2.52/(radius*radius));
      vec2 local=vec2(position.x,position.y-dome.x);
      float spread=sqrt(mix(1.,support,unresolved));
      vec3 patchAt=hub+onRay(i,dome.x+spread*local.y)+across*(local.x*spread)+out_*mix(position.z,dome.z+.001,unresolved);
      gl_Position=inPicture(patchAt);
      along=mix(position.y,dome.x,unresolved); side=ray;
      blur=vec4(local/dome.y,unresolved,1./(spread*spread));
    }`,
  web:`${unfolding} varying vec3 at, facing, toLampA, toLampB, fromHub; varying vec2 lampsOn, sheet;
    attribute vec3 strip; varying vec3 fold;
    ${webSurface}
    void main(){
      int i=int(strip.x+.5);
      float s=strip.y, r=strip.z;
      vec3 p=skinAt(i,s,r);
      vec3 dr=skinAt(i,s,r+.036)-skinAt(i,s,r-.036);
      vec3 ds=skinAt(i,s+.016,r)-skinAt(i,s-.016,r);
      facing=normalize(cross(ds,dr)+vec3(0.,0.,1e-8));
      fold=vec3(s,r/11.,strip.x);
      toLampA=lampAt(i)-p; toLampB=lampAt(i+1)-p; lampsOn=vec2(lampOf[i],lampOf[i+1]);
      fromHub=p; at=p+hub;
      // Different tension in each panel shifts the little tears and veins,
      // tapering to zero where the cords are fastened to the rays.
      float u=mix(strip.y,1.-strip.y,mod(strip.x,2.)), v=strip.z/11.;
      float loose=4.*u*(1.-u)*(1.-smoothstep(.78,.93,v));
      sheet=vec2(u,v)+loose*vec2(.075*sin(strip.x*4.3+v*24.),.025*cos(strip.x*2.4+v*19.));
      gl_Position=inPicture(at);
    }`,
};

function strips(){
  const along=opticsSize(52,188), across=opticsSize(8,34), points=[], index=[];
  for(let gap=0;gap<gaps;gap++) for(let i=0;i<=along;i++) for(let j=0;j<=across;j++){
    const s=j/across, edge=10.2-.314*4*s*(1-s);
    points.push(gap,s,.10+(edge-.10)*i/along);
    if(i===along||j===across) continue;
    const a=points.length/3-1, b=a+across+1;
    index.push(a,a+1,b,a+1,b+1,b);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setAttribute('strip',shape.attributes.position);
  shape.setIndex(index);
  return shape;
}

// A raised cord along each free edge catches twilight even edge-on. Its
// end sections widen into the last two clasps on the neighbouring rays.
function freeEdge(){
  const along=36, sides=8, points=[], index=[];
  for(let i=0;i<=along;i++) for(let j=0;j<sides;j++){
    const t=2*Math.PI*j/sides, a=i*sides+j, b=i*sides+(j+1)%sides;
    points.push(i/along,Math.cos(t),Math.sin(t));
    if(i<along) index.push(a,b,a+sides, b,b+sides,a+sides);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setIndex(index);
  return repeated(shape,gaps);
}

const edgeVertex=/* glsl */`
  ${unfolding}
  ${webSurface}
  attribute float ray;
  centroid varying vec3 at, facing;
  varying float surface, awake;
  vec3 rimAt(int i,float s){return skinAt(i,s,10.2-.314*4.*s*(1.-s));}
  void main(){
    int i=int(ray+.5);
    float s=position.x;
    vec3 p=rimAt(i,s), across=normalize(rimAt(i,s+.01)-rimAt(i,s-.01));
    vec3 radial=wayOf[i]+wayOf[i+1];
    vec3 n=normalize(cross(across,radial)+vec3(0.,0.,1.e-7));
    facing=n*position.y+cross(across,n)*position.z;
    at=hub+p+facing*(.018+.015*pow(abs(2.*s-1.),6.));
    awake=mix(lampOf[i],lampOf[i+1],s);
    surface=2.;
    gl_Position=inPicture(at);
  }`;

function repeated(shape,count=rays){
  const many=new T.InstancedBufferGeometry();
  many.setIndex(shape.index);
  for(const [name,part] of Object.entries(shape.attributes)) many.setAttribute(name,part);
  many.setAttribute('ray',new T.InstancedBufferAttribute(new Float32Array(count).map((_,i)=>i),1));
  many.instanceCount=count;
  return many;
}

// A row of 83 separate domes. A gap wider than 33mm separates neighbours
// in both sculpts. Measure the centres and radii from the loaded mesh.
function domes(shape){
  const p=shape.attributes.position, spots=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const order=Uint32Array.from({length:p.count},(_,i)=>i).sort((a,b)=>p.getY(a)-p.getY(b));
  for(let i=0;i<p.count;){
    let j=i,front=0,radius=0;
    do{
      const k=order[j++];
      front=Math.max(front,p.getZ(k)); radius=Math.max(radius,Math.abs(p.getX(k)));
    }while(j<p.count&&p.getY(order[j])-p.getY(order[j-1])<.033);
    const along=.5*(p.getY(order[i])+p.getY(order[j-1]));
    for(;i<j;i++)spots.setXYZ(order[i],along,Math.max(radius,.005),front);
  }
  shape.setAttribute('dome',spots);
  return shape;
}

const list=make=>Array.from({length:rays},(_,i)=>make(i));

export async function createFan({state,operator}){
  const [parts,worn,web]=await Promise.all([model('listeners-fan'),picture('listeners-metal'),picture('listeners-web',{flip:false})]);
  web.wrapS=web.wrapT=T.ClampToEdgeWrapping;
  const uniforms={...state,...operator.uniforms,
    hub:{value:new T.Vector3()}, pinOf:{value:list(()=>new T.Vector3())}, wayOf:{value:list(()=>new T.Vector3())}, bowOf:{value:list(()=>new T.Vector3())},
    sizeOf:{value:list(()=>new T.Vector2())}, lampOf:{value:list(()=>1)}, lampLight:{value:lampGold.clone().multiplyScalar(2.6)},
    hubLight:{value:1}, worn:{value:worn}, web:{value:web}, breath:{value:0}, wet:{value:0}, hollow:{value:0}, calls:{value:new T.Vector2(-9,-9)}, watching:{value:0}, focalPixels:{value:1080},
    roseUv:{value:new T.Vector4(0,0,0,0)}, roseOn:{value:null}, roseOff:{value:null},
  };
  uniforms.middle=uniforms.hub;
  for(const name of ['rose','stem','growth','rose-light','stem-light']){
    const {position,shade}=parts[name].attributes;
    parts[name].setAttribute('shade_',shade??new T.BufferAttribute(new Uint8Array(position.count*4).fill(200),4,true));
  }
  const rayShape=repeated(parts.ray), dropShape=repeated(parts.drop), pitShape=domes(repeated(parts.pits)), webShape=strips();
  const lightRay=repeated(parts['ray-light']), lightPits=domes(repeated(parts['pits-light']));
  const inlay=roseInlay(), collars=film.ultra&&repeated(clasps(parts.about.stations)), edge=film.ultra&&freeEdge();
  const light={rose:{value:1},marks:{value:0}};
  function usePortrait(lit=null,dark=null,frame){
    uniforms.roseOn.value=lit;
    uniforms.roseOff.value=dark;
    if(!frame) { uniforms.roseUv.value.setScalar(0);return; }
    const w=frame.right-frame.left, h=frame.top-frame.bottom;
    uniforms.roseUv.value.set(1/w,1/h,-frame.left/w,-frame.bottom/h);
  }
  const drawing=new T.Vector2();
  function measure(renderer,scene,camera){
    const tall=renderer.getRenderTarget()?.height??renderer.getDrawingBufferSize(drawing).y;
    uniforms.focalPixels.value=.5*tall*camera.projectionMatrix.elements[5];
  }
  function standing(flip){
    const group=new T.Group();
    const add=(shape,vertexShader,fragmentShader,own={},options={},order=0)=>{
      const mesh=new T.Mesh(shape,new T.ShaderMaterial({uniforms:{...uniforms,flip:{value:flip},crust:{value:0},marks:{value:0},...own},vertexShader,fragmentShader,
        side:flip?T.BackSide:T.FrontSide,...options}));
      mesh.frustumCulled=false;
      mesh.onBeforeRender=measure;
      mesh.renderOrder=order;
      group.add(mesh);
      return mesh;
    };
    const pane=vertex.standing, own={defines:{STANDING:''}};
    // The online mirror uses the lighter parts, the recorder reflects the full fan.
    const full=[[],[],[]], both=(name,rich,light,...how)=>{
      if(film.ultra) { add(rich,...how); return; }
      const small=add(light,...how);
      if(flip) return;
      full[name].push([add(rich,...how),small]);
    };
    both(1,parts.rose,parts['rose-light'],pane,bronzeShader,{},own);
    both(1,parts.stem,parts['stem-light'],pane,bronzeShader,{},own);
    if(!flip||film.ultra) group.userData.growth=add(parts.growth,pane,bronzeShader,{crust:{value:1}},own);
    add(parts.panes,pane,paneShader,{shining:light.rose});
    add(parts.marks,pane,paneShader,{shining:light.marks,marks:{value:1}});
    both(2,rayShape,lightRay,vertex.ray,bronzeShader);
    add(dropShape,vertex.drop,lampShader);
    both(2,pitShape,lightPits,vertex.pit,pitShader,{},{transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-2},7);
    add(inlay,fittingVertex,fittingShader);
    if(collars) add(collars,fittingVertex,fittingShader,{},{defines:{BLADE:''}});
    if(edge) add(edge,edgeVertex,fittingShader);
    // Keep the fabric at its true focal distance. Otherwise the lens
    // focuses each piece at the distance of the sky or water behind it.
    add(webShape,vertex.web,webShader,{},{transparent:true,depthWrite:!flip,side:T.DoubleSide}).renderOrder=6;
    /** The rose and the stem are rich from fineness 1, the rays only at 2. */
    group.userData.fineness=level=>{
      full.forEach((pairs,least)=>{for(const [rich,light] of pairs){rich.visible=level>=least;light.visible=level<least;}});
      if(group.userData.growth) group.userData.growth.visible=level>0;
    };
    return group;
  }

  /** OPEN(i) says how far ray number i has opened, 0 to 1, at any time: the water bends a ray back while it moves. */
  function unfold({at,open,time,lamps,rose,marks,watching=0,call=-9,previousCall=-9,wet=0}){
    uniforms.hub.value.set(...at);
    uniforms.watching.value=watching;uniforms.calls.value.set(call,previousCall);
    let spread=0;
    uniforms.breath.value=time;uniforms.wet.value=wet;
    uniforms.hubLight.value=rose;light.rose.value=rose;light.marks.value=marks;
    for(let i=0;i<rays;i++){
      const share=i/(rays-1)-.5, angle=2*widest*share, k=open(i,0), late=open(i,.28);
      const around=2*Math.PI*((i+.5)/rays-.5), x=Math.sin(around), z=Math.cos(around);
      const size=rayScale(share);
      const pin=uniforms.pinOf.value[i].set(pinRadius*Math.sin(angle),pinRadius*Math.cos(angle),0);
      const shut=new T.Vector3(.34*x,12.2,.34*z).sub(pin).normalize();
      uniforms.wayOf.value[i].set(Math.sin(angle),Math.cos(angle),0).lerp(shut,1-k).normalize();
      const bud=(1-k)*.62*(1-.5*k);
      uniforms.bowOf.value[i].set(x*bud,0,z*bud);
      uniforms.sizeOf.value[i].set(size,(late-k)*3.4*Math.sin(angle));
      uniforms.lampOf.value[i]=lamps(i);
      spread+=k/rays;
    }
    uniforms.hollow.value=1.3*spread*spread;
  }
  const upright=standing(0);
  upright.userData.fineness(2);
  return {usePortrait,upright,mirrored:standing(1),unfold,uniforms,fineness:upright.userData.fineness,
    dispose(){for(const shape of [rayShape,dropShape,pitShape,webShape,lightRay,lightPits,inlay,collars,edge]) if(shape) shape.dispose();}};
}

/** The rays unfold in turn, the outermost first; they pull the web and the others after them. */
export const opening=(from,to)=>(clock,i)=>{
  const inner=1-Math.abs(i/(rays-1)-.5)*2, late=.46*inner+.05*(i%2);
  const p=(clock-from)/(to-from);
  return ease(late,late+.49,p);
};
export const rayCount=rays;

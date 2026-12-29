// The builders' sea. underWater() puts a scene into it: light that comes in from the surface and is taken away by the way through the water,
// the surface itself from below, and what drifts between. How the water works on every material stands in water-optics.mjs.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {answer} from './assets.mjs';
import {marineSnow} from './sea.mjs';
import {optics, water, waterIndex, refractedSun} from './water-optics.mjs';
import {film} from './light-fineness.mjs';

export {optics, water};

export const ripples=`
  float hash(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float ocean(vec2 p) {
    mat2 m=mat2(1.72,1.21,-1.21,1.72);
    return .52*noise(p)+.27*noise(m*p)+.14*noise(m*m*p)+.07*noise(m*m*m*p);
  }
`;

// tools/models/water-net.py lets light fall through a sea that repeats in space and time and writes down where it lands, and the waves themselves.
async function sunNet(){
  const file=await answer((fileRoot + 'textures/water-net.webp'));
  const picture=await createImageBitmap(await file.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const size=512,count=64,row=8,values=new Uint8Array(size*size*count);
  const tile=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true});
  for(let i=0;i<count;i++){
    tile.drawImage(picture,-(i%row)*size,-Math.floor(i/row)*size);
    const {data}=tile.getImageData(0,0,size,size), start=i*size*size;
    for(let j=0;j<size*size;j++) values[start+j]=data[4*j];
    if(i%4===3) await new Promise(done=>setTimeout(done));
  }
  picture.close();
  const net=new T.DataArrayTexture(values,size,size,count);
  net.format=T.RedFormat;
  net.wrapS=net.wrapT=T.RepeatWrapping;
  net.minFilter=T.LinearMipmapLinearFilter;
  net.magFilter=T.LinearFilter;
  net.generateMipmaps=true;
  net.anisotropy=4;
  net.needsUpdate=true;
  return net;
}
water.net=await sunNet();

// The waves of the surface as one sees it from below. No two of them share a direction or a length, and no length divides another, so that no weave appears.
// They come from all over the windward half, as in a real sea; the long ones carry the short ones.
const golden=.6180339887, waves=Array.from({length:28},(_,i)=>{
  const length=.82*12**(((i*golden)%1*.85+i/28*.15)), size=2*Math.PI/length;
  const aside=((i*.7548776662+.13)%1*2-1), angle=.7+1.75*aside*Math.abs(aside)**.35;
  return {kx:size*Math.cos(angle),ky:size*Math.sin(angle),pace:.5*Math.sqrt(9.81*size),phase:(i*2.39996+1.7*i*i)%6.28318,steep:.050*(1-.45*Math.abs(aside))*Math.min(1,(length/1.6)**.35)};
}).sort((a,b)=>b.steep-a.steep);
const number=x=>x.toFixed(5);

// A second wind train, with dispersion from surface tension below a
// palm's width. Let wave() move unresolved slopes into the reflection lobe.
function capillaryWaves() {
  return Array.from({length:18},(_,i)=>{
    const k=2*Math.PI/(.07*9**(i/17)), angle=.69+2.25*Math.sin(2.4*i);
    const pace=.5*Math.sqrt(9.81*k+.000073*k*k*k);
    return `wave(vec2(${number(k*Math.cos(angle))},${number(k*Math.sin(angle))}),${number(pace)},${number(i*2.46)},${number(.007+i*.0006)},p,foot);`;
  }).join('\n');
}

// The surface from below: a window to the sky straight above, a mirror of the dark water beside it, and a sun that breaks up in the waves.
const surface=()=>`
  ${optics}
  const float ior = ${waterIndex};
  uniform vec3 sunlight,sky,skySun; uniform float lowSun;
  varying vec3 ray;
  vec2 slope; float lost;
  void wave(vec2 k,float pace,float phase,float steep,vec2 p,float foot) {
    float size=length(k), kept=exp(-.42*size*size*foot*foot);
    slope-=k/size*steep*kept*sin(dot(k,p)-pace*water.clock+phase);
    lost+=steep*steep*.5*(1.-kept*kept);
  }
  vec3 overhead(vec3 t,vec3 sun,float rough) {
    float c=max(dot(t,sun),0.), wide=1./(1.+rough*260.);
    vec3 dome=sky*mix(1.25,.8,t.y)*(.8+.7*pow(c,5.));
    return dome+sunlight*(pow(c,mix(60.,1500.,wide))*mix(1.1,24.,wide)+.32*pow(c,28.));
  }
  void main(){
    vec3 v=normalize(ray); float depth=water.surface-cameraPosition.y;
    ${film.ultra ? 'vec2 footprint=fwidth(v.xz/max(v.y,.012))*depth;' : ''}
    vec3 light;
    if (v.y<.012||depth<=0.) light=between(depth,v,400.);
    else {
      float s=min(depth/v.y,900.); vec2 p=cameraPosition.xz+v.xz*s;
      float foot=${film.ultra ? '.45*length(footprint)' : 's*.0011/max(v.y,.05)'};
      slope=vec2(0.); lost=0.;
// A long swell bends the lines of the short waves.
      vec2 from=p; p+=vec2(1.9*sin(p.y*.137+water.clock*.21)+.8*sin(p.y*.331-p.x*.083+1.3),1.7*sin(p.x*.119-water.clock*.17+2.1)+.7*sin(p.x*.293+p.y*.071));
      ${waves.slice(0,14).map(w=>`wave(vec2(${number(w.kx)},${number(w.ky)}),${number(w.pace)},${number(w.phase)},${number(w.steep)},p,foot);`).join('\n      ')}
      if (water.fine>.5) {
        ${waves.slice(14).map(w=>`wave(vec2(${number(w.kx)},${number(w.ky)}),${number(w.pace)},${number(w.phase)},${number(w.steep)},p,foot);`).join('\n        ')}
      }
      ${film.ultra ? capillaryWaves() : ''}
      p=from;
      // Gusts: calm and rough patches many metres wide.
      slope*=.72+.48*sin(p.x*.071+1.3*sin(p.y*.053))*sin(p.y*.089+1.1*sin(p.x*.043));
      vec3 n=normalize(vec3(slope.x,-1.,slope.y));
      float inside=max(dot(v,-n),.0);
      vec3 out_=refract(v,n,ior), back=reflect(v,n); back.y=-abs(back.y);
      float f=1.;
      if (dot(out_,out_)>.01) {
        float o=max(dot(out_,-n),0.), a=(ior*inside-o)/(ior*inside+o), b=(inside-ior*o)/(inside+ior*o);
        f=.5*(a*a+b*b);
      }
      // Beyond the reach of single waves the edge of the window is a soft one.
      f=mix(f,(1.-smoothstep(.60,.72,v.y)),clamp(lost*14.,0.,1.));
      // Low suns: no flat sea lets them through at this angle, but the flanks of its waves do. A broken bright place with sparks around it.
      float towards=max(dot(normalize(v-vec3(slope.x,0.,slope.y)*.55),water.toSun),0.), around=max(dot(v,water.toSun),0.);
      // Towards the horizon the surface dissolves in the water, so that no line stays where the picture of it ends.
      vec3 broken=lowSun*smoothstep(.012,.30,v.y)*(sunlight*(9.*pow(towards,420.)+.9*pow(towards,60.))+sky*1.2*pow(around,10.));
      vec3 up=dot(out_,out_)>.01?normalize(out_):normalize(vec3(v.x*ior,.15,v.z*ior));
      light=mix(overhead(up,skySun,lost),between(0.,back,60.)*1.1,f)*exp(-water.clear*s)+broken*exp(-mix(water.clear,water.clear.ggg,.8)*min(s,45.)*.8)+between(depth,v,s);
    }
    gl_FragColor=vec4(light,1.);
  }`;

const day={veil:[.020,.170,.150],sky:[.62,1.15,1.0],sun:[1,.93,.76]};
const dusk={veil:[.030,.120,.160],sky:[1.1,.92,.66],sun:[1,.74,.42]};
const night={veil:[.008,.080,.230],sky:[.32,.62,.85],sun:[.62,.95,1]};
const falls=(x,from,to)=>1-T.MathUtils.smoothstep(x,from,to);
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// The hours of a day. HIGH is the sine of the height at which the sun seems to stand under water; below .67 only its light on the flanks of the waves comes down.
const hours=[
  {at:0,   level:.035,high:.55,sun:[.55,.80,1],  veil:[.008,.090,.300],sky:[.25,.45,.72],round:.05},
  {at:.17, level:.07, high:.45,sun:[.62,.55,.95],veil:[.018,.090,.290],sky:[.50,.45,.80],round:.16},
  {at:.25, level:.55, high:.42,sun:[1,.62,.24],  veil:[.018,.115,.180],sky:[1.5,.92,.55],round:.17},
  {at:.34, level:.9,  high:.60,sun:[1,.80,.44],  veil:[.010,.205,.245],sky:[1.05,1.05,.78],round:.13},
  {at:.5,  level:1,   high:.86,sun:[1,.93,.76],  veil:[.012,.215,.238],sky:[.62,1.15,1],round:.075},
  {at:.67, level:.9,  high:.58,sun:[1,.70,.29],  veil:[.006,.253,.246],sky:[1.07,1.07,.68],round:.094},
  {at:.75, level:.55, high:.42,sun:[1,.50,.13],  veil:[.009,.144,.256],sky:[1.56,.76,.37],round:.20},
  {at:.80, level:.20, high:.38,sun:[1,.38,.17],  veil:[.025,.081,.299],sky:[1.25,.45,.57],round:.20},
  {at:.85, level:.075,high:.38,sun:[.66,.46,.90],veil:[.031,.082,.384],sky:[.65,.42,.94],round:.13},
  {at:.93, level:.04, high:.48,sun:[.55,.72,1],  veil:[.008,.088,.300],sky:[.28,.44,.74],round:.06},
];
function lightAt(hour){
  const t=((hour%1)+1)%1, next=hours.findIndex(({at})=>at>t), b=next<0?{...hours[0],at:1}:hours[next], a=hours[(next<0?hours.length:next)-1];
  const x=(t-a.at)/(b.at-a.at), part=x*x*(3-2*x), one=name=>a[name]+(b[name]-a[name])*part, three=name=>mix(a[name],b[name],part);
  return {level:one('level'),high:one('high'),round:one('round'),sun:three('sun'),veil:three('veil'),sky:three('sky')};
}

/**
 * density  how thick the water is: .05 lets one see about 55 m
 * surface  height of the surface of the sea in the coordinates of the scene
 * light    'day', or 'deep' where no daylight comes and only lamps give light
 * snow     how much drifts in the water: 1 is ordinary
 * sunAbove optional unit vector to an exterior sun when an hourly scene crosses the waterline
 *
 * Returns water(seconds, sun = 1, pull = 0): SUN from 1 at noon over about .45 at dusk to .05 at night; PULL up to 1 makes the water clearer.
 * SUN may also be { sun, dusk }: with DUSK from 0 to 1 the light turns golden and low without getting darker by itself.
 * SUN may also be { hour, light }: 0 night, .25 sunrise, .5 noon, .67 afternoon, .75 sunset, .80 the last red, .85 blue hour. This sets the height of
 * the sun, its colour, the sky, the water, the beams and the net of light together; only its direction on the compass stays where you put it.
 * It can then stand low enough to be seen in the picture as a bright broken place in the surface. LIGHT (1) makes all of it stronger or weaker.
 * The sun stands where scene.userData.sun stands; it shines towards its target. Under water it is never lower than 42 degrees.
 */
export function underWater(scene,{density=.05,surface:height=38,light='day',snow=1,sunAbove}={}){
  const deep=light==='deep';
  const own={here:1,clock:0,surface:height,sees:height,brightness:1,painted:1,lagoon:0,toSun:new T.Vector3(),veil:new T.Color(),halo:new T.Color(),clear:new T.Vector3(),down:new T.Vector3(.060,.050,.026),sunDown:new T.Vector3(.040,.018,.025)};
  const skySun=sunAbove ?? new T.Vector3();
  const uniforms={water:{value:water},skySun:{value:skySun},sunlight:{value:new T.Color()},sky:{value:new T.Color()},lowSun:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,fragmentShader:surface(),
    // At the very end of the depth range, so that the card draws it only where nothing stands before it.
    vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
  });
  const shell=new T.SphereGeometry(10,32,20), dome=()=>{const mesh=new T.Mesh(shell,material);mesh.frustumCulled=false;mesh.renderOrder=900;return mesh;};
  const drift=marineSnow(scene,{extent:26,count:Math.round(9000*snow)});
  const key=new T.DirectionalLight(0xffffff,9);
  key.position.set(-7,12,-8);
  scene.fog=new T.FogExp2(0x0e435c,density);
  scene.add(dome(),key,key.target);
  scene.userData.sun=key;
  const from=new T.Vector3(),to=new T.Vector3(),marked=new WeakSet();
  function apply(){
    water.master=film.ultra ? 1 : 0;
    for(const [name,value] of Object.entries(own)) if(name!=='painted') value.isVector3||value.isColor?water[name].copy(value):water[name]=value;
    water.brightness=own.brightness/own.painted;
  }
  const leave=()=>{water.here=0;};
  /** Light that is added to a picture gets weaker in the water, but no water shines in front of it a second time. */
  function mark(item){
    const {material:m}=item;
    if(!m||m.isShaderMaterial||marked.has(m)||Array.isArray(m)) return;
    marked.add(m);
    if(m.blending===T.AdditiveBlending){m.defines={...m.defines,ONLY_LIGHT:1};m.needsUpdate=true;}
  }
  const settle=()=>scene.traverse(mark);
  // Things that join later are found within a second. Looking through a whole city for every picture would cost more than its water.
  let drawn=0;
  scene.onBeforeRender=()=>{if(drawn<4||drawn%60===0) settle();drawn++;apply();};
  scene.onAfterRender=leave;
  scene.userData.water={density,apply,leave,settle,dome,
    /** Depth and brightness in which the surroundings of the place EYE are painted now, and the same handed back when they are used. */
    stand:eye=>({sees:Math.max(0,own.surface-eye.y),brightness:own.brightness}),
    painted({sees,brightness}){own.sees=sees;own.painted=brightness;}};
  function tilt(up){
    const flat=Math.hypot(own.toSun.x,own.toSun.z)||1,k=Math.sqrt(1-up*up)/flat;
    own.toSun.set(own.toSun.x*k,up,own.toSun.z*k);
  }
  function byHour({level,high,round,sun,veil,sky},more,away){
    // The eye gets used to the dark: at night the water is not as black as it would be by its light alone.
    const seen=level**.55*more;
    if (sunAbove) refractedSun(sunAbove,own.toSun);
    else tilt(high);
    // The lamp that throws the shadows stands where the sun is seen.
    key.position.copy(own.toSun).multiplyScalar(away).add(to);
    if(key.parent) key.parent.worldToLocal(key.position);
    // Gold stays gold on its way down. Really the water would take all of it, but the eye that lives here sees it.
    own.sunDown.set(.015,.0145,.020);
    own.down.set(.060,.043,.023);
    own.brightness=seen;
    own.veil.setRGB(...veil).multiplyScalar(seen);
    own.halo.setRGB(...sun).multiplyScalar(seen*round);
    key.color.setRGB(...sun);
    key.intensity=8.5*level*more;
    uniforms.sky.value.setRGB(...sky).multiplyScalar(seen*1.3);
    uniforms.lowSun.value=falls(own.toSun.y,.55,.75);
  }
  function byLevel(high,gold){
    const level=deep?.0002:Math.max(high,.02), golden=gold??falls(level,.5,.9)*T.MathUtils.smoothstep(level,.1,.35), dark=falls(level,.08,.4);
    const of=name=>mix(mix(day[name],dusk[name],golden),night[name],dark), seen=level**.55;
    if(own.toSun.y<.67) tilt(.67);
    own.brightness=seen;
    own.veil.setRGB(...of('veil')).multiplyScalar(seen);
    key.color.setRGB(...of('sun'));
    own.halo.copy(key.color).multiplyScalar(seen*.115).lerp(own.veil,.4);
    key.intensity=deep?0:11*level;
    uniforms.sky.value.setRGB(...of('sky')).multiplyScalar(seen*1.3);
    uniforms.lowSun.value=0;
    // Where no day comes the water still has a tone of its own, blue-black, that no lamp turns brown.
    if(deep){own.down.set(0,0,0);own.veil.setRGB(.0002,.0019,.0062);own.halo.setRGB(0,0,0);own.brightness=.01;}
  }
  return (seconds,sun=1,pull=0)=>{
    const {sun:high=1,dusk:gold,hour,light:more=1,lagoon=0}=typeof sun==='object'?sun:{sun};
    drift(seconds);
    const thick=density*(1-.58*pull)/.05;
    own.clock=seconds;
    own.lagoon=lagoon;
    own.clear.set(.098,.060,.063).multiplyScalar(thick);
    own.down.set(.060,.050,.026); own.sunDown.set(.032,.020,.019);
    key.getWorldPosition(from); key.target.getWorldPosition(to);
    own.toSun.copy(from).sub(to);
    const away=own.toSun.length();
    own.toSun.normalize();
    if(hour!==undefined&&!deep) byHour(lightAt(hour),more,away); else byLevel(high,gold);
    if (!sunAbove) {
      // At twilight the painted glow can lie below the limit for a flat surface.
      // Keep its source on the sky side of the horizon when individual waves catch it.
      const x=own.toSun.x*waterIndex, z=own.toSun.z*waterIndex;
      skySun.set(x,Math.sqrt(Math.max(1-x*x-z*z,.02)),z).normalize();
    }
    if(lagoon>0){
      // The headland shelters the city from suspended sediment. Keep warm
      // highlights on the buildings but separate them from the water behind.
      own.clear.multiplyScalar(1-.53*lagoon);
      own.halo.multiplyScalar(1-.91*lagoon);
      own.veil.r*=1-.84*lagoon;
      own.veil.g*=1-.745*lagoon;
      own.veil.b*=1-.105*lagoon;
      own.down.set(.060,.043-.003*lagoon,.023+.008*lagoon);
      uniforms.lowSun.value*=1-.84*lagoon;
      uniforms.sky.value.g*=1-.62*lagoon;
      uniforms.sky.value.r*=1-.71*lagoon;
    }
    uniforms.sunlight.value.copy(key.color).multiplyScalar(key.intensity*.35);
    scene.fog.density=density*(1-.58*pull);
  };
}

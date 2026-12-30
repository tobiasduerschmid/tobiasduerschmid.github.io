// The last warmth on the shallow bay. Both cameras (sky and water) see the
// same changing star, cloud bank, and reddening of the lower atmosphere.
import * as T from '/three/three.module.js';
import {curve} from '/js/cosmos-path.mjs';
import {radius} from './film-bay-optics.mjs';
import {localSun,pole,sidereal,sunlight} from './film-solar-disc.mjs';
import {paradiseSky} from './film-sky.mjs';
import {eveningCloud,vapour,scatter} from './film-cumulus.mjs';

// The same direction goes dark at the same time in the lens and its
// reflection. Low on the sunward horizon, scattered light lasts longest.
const atmosphere=`
  uniform float twilight,altitude,wind;
  uniform vec3 sunRay;
  float afterglow(vec3 direction){
    float horizon=1.-smoothstep(.0,.43,direction.y);
    float west=max(0.,dot(direction.xz,normalize(sunRay.xz)));
    return horizon*(.34+.66*west*west*west*west);
  }
`;

// Apparent flux uses the angular radius in the catalogue. Zooming out
// or rendering at a different resolution must not change the order.
const firstStars=`
  if(twilight>0.){
    float power=bright*radius*radius*4.e6/dot(position,position);
    float magnitude=clamp((8.-log2(max(power,.00001)))/14.,0.,1.);
    vec3 direction=normalize(mat3(modelMatrix)*position);
    float rise=-.012-.211*magnitude-.079*afterglow(direction);
    float visible=1.-smoothstep(rise-.092,rise,altitude);
    // Even the brightest point is lost in the glare beside the solar limb.
    float clear=smoothstep(.074,.36,distance(direction,sunRay));
    visible*=mix(1.,clear,smoothstep(-.11,-.028,altitude));
    if(visible>0. && direction.y>0. && direction.y<.44){
      float local=bankLongitude(direction);
      if(local>-.1){
        vec2 p=bankPosition(local,direction.y);
        visible*=1.-bankCover(local,direction.y,bankShape(p));
      }
    }
    if(visible>0.)visible*=starlight(direction);
    visible=mix(visible,1.,smoothstep(.248,.31,-altitude));
    extent*=mix(.46,1.,sqrt(visible));
    flux*=visible*mix(.21,1.,visible);
  }
`;

// A distant, broken cloud deck. Trace the light back toward the sun
// through two coarser samples of the same density field for self-shadow.
const cloudDeck=`
  float bank(vec2 p) {
    float a=roll(p);
    float b=roll(2.23*rake*p+3.4*a);
    return .59*a+.26*b+.15*roll(4.74*p+1.75*b);
  }
  // Follow the same parcel of air in the colour and extinction passes.
  float bankLongitude(vec3 d){
    return atan(d.x,-d.z)+.31514-wind*(.92+.67*d.y);
  }
  vec2 bankPosition(float az,float y){
    return vec2(az*4.61,3.58*log(y+.065))+vec2(.44,4.74);
  }
  vec3 bankShape(vec2 p){
    float broad=bank(p);
    float billow=clouds(p*5.1+vec2(1.14,2.04)*broad);
    float fringe=clouds(p*26.3+4.7*billow);
    return vec3(.66*broad+.25*billow+.09*fringe,billow,fringe);
  }
  float bankCover(float az,float y,vec3 shape){
    float cover=smoothstep(.085,.336,az+.35*y)*smoothstep(.007,.057,y)
                *(1.-smoothstep(.18,.44,y));
    return cover*smoothstep(.49,.604,shape.x)*.53;
  }
`;

const color=atmosphere+cloudDeck+vapour+scatter+sunlight+`
  vec3 cloudLight(vec2 p,vec3 shape,vec2 towardSun,float light,float warmth){
    float density=shape.x,billow=shape.y,fringe=shape.z;
    float shade=.6*bank(p+.077*towardSun)+.4*bank(p+.285*towardSun);
    float rim=exp(-13.*max(0.,shade-.404)-17.*max(0.,density-.51));
    vec3 shadow=mix(vec3(.013,.021,.061),vec3(.164,.036,.042),warmth);
    vec3 fire=mix(vec3(.95,.142,.068),vec3(2.68,.945,.19),warmth);
    return shadow+fire*(.012+.51*billow*billow*billow+rim*(2.+3.*fringe))*light;
  }
  // The luminous knots become visible first. The weaker arms only
  // resolve once the blue hour has cleared, last of all near the sea.
  float galaxyLight(vec3 direction,vec3 gas){
    float core=smoothstep(.035,.51,max(gas.r,max(gas.g,gas.b)));
    float skyDepth=-altitude-.073*afterglow(direction);
    return mix(smoothstep(.125-.058*core,.302-.045*core,skyDepth),1.,smoothstep(.251,.31,-altitude));
  }
  vec3 horizonLight(vec3 direction,vec3 night) {
    if(twilight<=.0)return night;
    vec3 sun=sunRay;
    float r=distance(direction,sun);
    float y=max(0.,direction.y);
    float az=atan(direction.x,-direction.z);
    float separation=az-atan(sun.x,-sun.z);
    float sunward=exp(-2.6*r);
    float heat=smoothstep(-.071,.112,altitude);
    float low=exp(-y*10.7);
    float gold=clamp(1.29*sunward+.29*low,0.,1.);
    vec3 zenith=mix(vec3(.006,.014,.058),vec3(.014,.174,.399),heat);
    vec3 sky=mix(zenith,vec3(.16,.041,.068),exp(-y*6.8));
    sky+=vec3(.92,.196,.044)*low*(.099+.75*gold);
    sky+=vec3(1.12,.367,.075)*sunward*sunward*(.224+.81*heat);

    // Thin streaks above the cloud tops spread in perspective from the west.
    float height=y+.065;
    vec2 sheet=direction.xz/height-vec2(2.8,.24)*wind;
    vec2 at=sheet*vec2(1.31,2.79)+vec2(2.23,5.16);
    float eddy=clouds(at*.67);
    float silk=clouds(at*vec2(1.36,2.19)+1.47*eddy);
    float cirrus=smoothstep(.434,.674,.39*eddy+.61*silk)*smoothstep(.06,.28,y)
                 *smoothstep(-2.86,-1.73,sheet.x+.44*eddy);
    float highLight=smoothstep(-.128,-.018,altitude);
    vec3 wisp=mix(vec3(.024,.041,.083),vec3(.78,.227,.117),highLight);
    wisp=mix(wisp,vec3(.054,.083,.179),smoothstep(.52,.73,silk));
    sky=mix(sky,wisp*(.41+1.16*gold),.81*cirrus);

    float local=bankLongitude(direction);
    vec2 p=bankPosition(local,y);
    vec3 shape=bankShape(p);
    float cover=bankCover(local,y,shape);
    float direct=smoothstep(-.078,.061,altitude+.115*y);
    vec2 light=normalize(vec2(-separation,1.73*(sun.y-y)-.026));
    vec3 bankLight=cloudLight(p,shape,light,(.35+gold)*(.16+.99*direct),gold);
    sky=mix(sky,bankLight,cover);

    // Farther out, low banks appear as fine, compressed silhouettes.
    float farAz=az+.31514-.54*wind;
    vec2 shelf=vec2(farAz*10.8,63.*y);
    float grey=clouds(shelf+1.76*bank(shelf*.63));
    float farBank=smoothstep(.534,.699,grey)*smoothstep(.004,.017,y)
                  *(1.-smoothstep(.029,.091,y))*smoothstep(.07,.28,farAz);
    vec3 shelfLight=vec3(.023,.029,.06)+vec3(.71,.137,.031)*gold*smoothstep(-.045,.047,altitude);
    sky=mix(sky,shelfLight,.84*farBank);

    // The halo is forward-scattered sunlight. As the ocean hides the
    // disc, integrate the surviving circular segment above the horizon.
    float edge=clamp((sun.y+dip)/limb.y,-1.,1.);
    float visible=.5+(asin(edge)+edge*sqrt(max(0.,1.-edge*edge)))/3.14159265;
    float path=mass(sun.y);
    float yellow=exp(-.071*path);
    vec3 amber=vec3(1.,.58*yellow,.21*exp(-.187*path));
    float spoke=atan(y-sun.y,abs(separation)+.0001);
    float rays=bank(vec2(spoke*12.3+.24*wind,4.61));
    float beams=1.+.35*(rays-.5)*smoothstep(.068,.32,r);
    float forward=visible*exp(-.069*path)*(1.-.82*cover);
    sky+=amber*(.17+1.49*forward)*exp(-7.3*r)*beams;
    sky+=amber*(4.69*forward)*exp(-43.*max(0.,r-limb.x));
    float haze=clouds(vec2(az*5.-wind*3.,y*163.));
    float coastal=exp(-y*23.)*sunward;
    sky*=1.-coastal*vec3(.29,.74,.89);
    sky+=vec3(.31,.074,.014)*coastal*(haze-.5);
    sky+=directSun(direction,haze)*(1.-cover)*(1.-.84*farBank);
    sky*=mix(.21,1.,smoothstep(-.083,.002,direction.y));
    // The high cirrus cool first, then the last copper band over the water.
    float depth=-altitude-.09*afterglow(direction);
    vec3 daylight=1.-smoothstep(vec3(-.123,-.108,-.082),vec3(.117,.133,.202),vec3(depth));
    vec3 unlit=vec3(.002,.004,.013);
    float overcast=max(cover,max(.48*cirrus,.9*farBank));
    return throughCloud(direction,mix(night,unlit,overcast)+sky*daylight,sunward);
  }
`;

// Cloud drift advances with the same time lapse as the star field.
const drift=curve([-.704,-.601,-.482,-.41,-.202,0,.01],[-.11,.061,.329,.599,1.28,1.91,1.928]);
export async function lastSun(sky) {
  const [mist,stars]=sky.children;
  const catalogue=mist.material.uniforms.belt.value.clone();
  const inverse=new T.Matrix3(),rotation=new T.Matrix4();
  const twilight={value:1},altitude={value:.15},wind={value:0},sunRay={value:new T.Vector3()};
  const cloud=await eveningCloud();
  mist.material.addEventListener('dispose',()=>cloud.dispose());
  const limb={value:new T.Vector2()},dip={value:0};
  const weather={twilight,altitude,wind,sunRay,limb,dip,cumulus:{value:cloud}};
  Object.assign(mist.material.uniforms,weather);
  const shell=mist.material;
  shell.fragmentShader=shell.fragmentShader.replace('void main(){',color+'\nvoid main(){').replace(
    'gl_FragColor=vec4(air+mist*veil*(.51+1.31*dust),1.);',
    `if(twilight>0.){
      air*=smoothstep(-.034,.21,-altitude);
      mist*=galaxyLight(look,mist*veil);
    }
    gl_FragColor=vec4(horizonLight(look,air+mist*veil*(.51+1.31*dust)),1.);`);
  Object.assign(stars.material.uniforms,{...weather,grains:shell.uniforms.grains});
  stars.material.vertexShader=paradiseSky+atmosphere+cloudDeck+vapour+stars.material.vertexShader
    .replace('gl_PointSize=extent;',firstStars+'gl_PointSize=extent;');
  return (time,height)=>{
    dip.value=Math.sqrt(2*Math.max(0,height)/radius);
    const roll=sidereal(time);
    stars.quaternion.setFromAxisAngle(pole,roll);
    inverse.setFromMatrix4(rotation.makeRotationAxis(pole,-roll));
    mist.material.uniforms.belt.value.multiplyMatrices(catalogue,inverse);
    wind.value=drift(roll);
    altitude.value=localSun(time,sunRay.value,limb.value);
    twilight.value=T.MathUtils.smoothstep(altitude.value,-.31,.099);
    return twilight.value;
  };
}

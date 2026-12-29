// The last warmth on the shallow bay. Both cameras (sky and water) see the
// same changing star, cloud bank, and reddening of the lower atmosphere.
import * as T from '/three/three.module.js';
import {curve} from '/js/cosmos-path.mjs';
const color=`
  uniform float twilight,altitude,wind;
  vec3 horizonLight(vec3 direction,vec3 stars) {
    if(twilight<=.0)return stars;
    vec3 sun=normalize(vec3(-.326,altitude,-1.));
    float r=distance(direction,sun);
    float y=direction.y;
    float h=clamp((y+.04)*1.72,0.,1.);
    float corona=exp(-2.42*r);
    float line=exp(-abs(y-.005)*9.3);
    float heat=smoothstep(-.081,.098,altitude);
    vec3 sky=mix(vec3(.26,.062,.047),vec3(.013,.036,.14),sqrt(h));
    sky+=heat*mix(vec3(.19,.083,.063),vec3(.023,.108,.24),h);
    sky+=vec3(.66,.109,.023)*(.63*corona+.41*line);
    sky+=vec3(1.,.63,.25)*corona*line*(.51+heat*1.23);
    // High cirrus broken by wind shear. Time only advances the advection
    // so the clouds hold their shape through the colour change.
    vec2 at=vec2(atan(direction.x,-direction.z),y)*vec2(1.91,9.77);
    at.x+=wind*.0027;
    float broad=clouds(at+vec2(.21,.7));
    float high=clouds(at*vec2(3.2,2.3)+broad*.96);
    float low=clouds(at*vec2(1.28,1.94)-.29*high+broad*.33);
    float layer=smoothstep(.494,.799,.51*broad+.21*high+.28*low);
    float thin=smoothstep(.35,.71,high)*smoothstep(.06,.19,y)*exp(-h*2.);
    float occlusion=smoothstep(.012,.068,y)*(.69*layer+.38*thin);
    vec3 under=vec3(.129,.073,.093)+vec3(.53,.18,.041)*corona;
    vec3 cloud=mix(vec3(.87,.534,.279)*(1.35+2.*corona),under,pow(layer,.72));
    sky=mix(sky,cloud,occlusion);
    float limb=smoothstep(.031,.035,r);
    float central=sqrt(max(0.,1.-(r*r)/.00119));
    vec3 disk=mix(vec3(3.1,.55,.079),vec3(8.1,3.01,.61),central);
    float shine=smoothstep(-.001,.002,y)*(1.-.91*occlusion);
    sky=mix(sky,disk,shine*(1.-limb));
    sky+=vec3(2.32,.46,.077)*exp(-r*15.)*shine*smoothstep(-.069,.05,altitude);
    return mix(stars,sky,twilight);
  }
`;

const height=curve([182.9,184.59,186.37,187.32,188.22],[.188,.145,.073,.02,-.172]);
const weight=curve([182,185.16,186.31,187.46,188.72],[1,1,.89,.47,0]);
export function lastSun(sky) {
  const [mist,stars]=sky.children;
  const twilight={value:1},altitude={value:.15},wind={value:0};
  Object.assign(mist.material.uniforms,{twilight,altitude,wind});
  const shell=mist.material;
  shell.fragmentShader=shell.fragmentShader.replace('void main(){',color+'\nvoid main(){').replace(
    'gl_FragColor=vec4(air+mist*veil*(.51+1.31*dust),1.);',
    'gl_FragColor=vec4(horizonLight(look,air+mist*veil*(.51+1.31*dust)),1.);');
  stars.material.uniforms.twilight=twilight;
  stars.material.fragmentShader='uniform float twilight;\n'+stars.material.fragmentShader
    .replace('flux*energy','flux*energy*pow(max(0.,1.-twilight),2.)');
  return (time,camera,seat)=>{
    if(time<=188.72){
      const s=1.-T.MathUtils.smoothstep(time,183.81,188.72);
      const [x,y,z]=seat.eye;
      const v=T.MathUtils.smoothstep(time,182.83,183.84);
      camera.position.set(x,y-.35*s+(v-1)*.39,z+.38*s);
      camera.lookAt(seat.aim[0]-.81*s,seat.aim[1]-.56*s+(1.-v)*1.86,seat.aim[2]);
      camera.fov=seat.lens.fov-18.71*s;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }
    wind.value=time-182;
    twilight.value=weight(time);
    altitude.value=height(time);
    return twilight.value;
  };
}

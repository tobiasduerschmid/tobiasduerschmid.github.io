import * as T from '/three/three.module.js';
import {spray} from './film-splash.mjs';
import {glider} from './film-glider.mjs';
import {contacts,flightPath,trailAt} from './film-glide-path.mjs';
import {crest} from './film-glider-wake.mjs';

export function wakeMesh(shader){
  return crest+'\n'+shader.replace('along=normalize(normal-',`
    here.y+=impact(here.xz,tideTime).x;
    along=normalize(normal-`);
}

export const disturbance=crest+`
  uniform vec4 tracer;
  vec3 incident(vec2 p,float time) {
    vec4 bath=impact(p,time);
    vec2 d=p-tracer.xy;
    float across=d.y-(.25-.2125*tracer.z)*d.x+.0511*d.x*d.x;
    float tail=tracer.w*plume(across/(.091+.109*abs(d.x)))*plume(.98*min(0.,d.x))*plume(4.*max(0.,d.x));
    return vec3(-bath.yz+vec2(.0,tail*.043*sin(across*40.)),bath.w+.63*tail);
  }`;

export function wake(shader){
  return disturbance+'\n'+shader.replace('vec3 n=normalize(along',`
    vec3 burst=incident(p+.064*a.xy+.052*c.xy,tideTime);
    // Short, confused waves break up the reflected sky under the spray.
    vec3 froth=surfaceGrain(ripples,p*vec2(1.66,2.07)+.113*c.yx+vec2(-.46,.27)*tideTime);
    slope+=burst.xy+burst.z*(.38*froth.xy+.19*c.yx);
    vec3 n=normalize(along`).replace('vec3 water=deep+',`
    float disturbed=burst.z*(.19+1.77*max(0.,a.r+.37*c.b)+.32*smoothstep(.035,.136,c.y));
    float foam=smoothstep(.28,.94,burst.z)*smoothstep(.021,.254,froth.y+.36*c.y+.47*b.r);
    blue+=vec3(.042,.427,.668)*disturbed+vec3(.225,.35,.46)*foam;
    vec3 water=deep+`);
}

export async function flyingFish(meta) {
  const group=new T.Group();
  group.name='A last flight over the channel';
  const swimmer=await glider(group,{night:true,bronze:.96});
  const splashes=spray(group,meta,swimmer.root);
  group.add(new T.HemisphereLight(0x8faae9,0x2863b3,.38));
  const dusk=new T.DirectionalLight(0xff9f42,4.6);
  dusk.position.set(-3.7,1.34,-2.4);
  const rim=new T.DirectionalLight(0x71aeff,.47);
  rim.position.set(.71,.29,1.06);
  group.add(dusk,rim);
  const uniforms={leaveSea:{value:new T.Vector3(...contacts[0])},returnSea:{value:new T.Vector3(...contacts[1])},
    tracer:{value:new T.Vector4()}};
  return {group,uniforms,update(time){
    const pose=flightPath(time);
    swimmer.root.visible=pose.visible;
    swimmer.setPose(pose);
    splashes(time);
    uniforms.tracer.value.fromArray(trailAt(time));
  }};
}

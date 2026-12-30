// The first world seen from orbit, then from inside a sunlit channel.
// All layers in the water projection use the same changing sun as the sky.
import * as T from '/three/three.module.js';
import {newWorld as ocean} from '../film-paradise-story.mjs';
import {pulse, fade, track} from '../film-architect-camera.mjs';
import {moteField} from '../film-forms.mjs';

function orbit({scene,update}) {
  // The same solar vector governs the lit hemisphere, the specular path on
  // the sea, and forward scattering in the thin atmosphere beyond the limb.
  const worlds = scene.children.filter(p=>p.uniforms?.jade);
  for (const globe of worlds) {
    const material = globe.material;
    material.uniforms.grazing = {value:0};
    material.fragmentShader = 'uniform float grazing;\n' + material.fragmentShader
      .replace('float px=length(vec2(dFdx(at.x)',`
        float dusk = smoothstep(-.08,.64,dot(up,sun));
        vec3 copper = vec3(1.,.55,.18);
        rim *= mix(vec3(1.),vec3(1.17,.68,.44),dusk*.57);
        rim += copper*dusk*grazing*(.28*exp(-max(.0,above)*.47)
            + .57*exp(-max(.0,above)*3.2));
        float px=length(vec2(dFdx(at.x)`)
      .replace('rgb+=rim*.45*pow(1.-facing,6.);',`
        float grazingSun = max(0.,dot(n,halfWay));
        float streak = pow(grazingSun,289.) + .135*pow(grazingSun,46.);
        float whitecap = waterPattern.y;
        float silver = max(0.,w-before)*cover*light;
        rgb += copper*grazing*(streak*(.32+1.47*whitecap)*shade*(1.-.85*cover)
          + .39*silver);
        rgb += rim*.62*pow(1.-facing,6.);
      `);
  }
  return frame => {
    update(frame);
    const light = .47*fade(172.,173.76,frame.time) + .68*pulse(172.02,174.68,175.23,177.81,frame.time);
    for (const planet of worlds) planet.uniforms.grazing.value = light;
    scene.userData.look.bloom = .76 + .19*light;
  };
}

function channel({scene,update,light}) {
  const blonde = new T.DirectionalLight(0xffc374,1.41);
  blonde.position.set(-3.8,4.7,-2.9);
  scene.add(blonde);
  const grains = moteField({parent:scene,centre:[0,1.61,-1.2],extent:[10.6,3.6,10.6],
    count:7105,seed:59,grain:.00172,light:(x,y,z)=>{
      const hot = Math.exp(-1.27*(x+1.04-.62*y)**2)*(.33+.67*Math.sin(4.1*z+1.2*x)**2);
      return [.104+1.31*hot,.243+1.07*hot,.29+.6*hot];
    }});
  return frame => {
    update(frame);
    const s = frame.time-178;
    blonde.position.copy(light.wet).multiplyScalar(6);
    blonde.intensity = 1.04 + .81*pulse(178.62,179.61,181.42,182.98,frame.time);
    grains.position.set(.14*Math.sin(s*.73),.104*Math.sin(.61*s),.113*s);
    Object.assign(scene.userData.look,{bloom:.76,exposure:.85,clarity:.72,warmth:.55});
  };
}

// Fine broken cloud banks at two altitudes. Evaluate them on sky directions,
// so there is no separate animation or colour correction in the reflection.
const cirrus = `
  vec3 litSky(vec3 way,vec3 sky) {
    if (twilight <= .0) return sky;
    float y = max(.001,way.y);
    float sunUp = smoothstep(-.115,.041,altitude);
    float longitude = atan(way.x,-way.z);
    vec2 p = vec2(longitude*5.8,log(y+.043)*4.);
    p.x -= 4.8*wind;
    float bank = clouds(.66*p+vec2(.019,.2));
    float high = clouds(p*vec2(2.76,3.46)+2.26*bank);
    float low = clouds(p*vec2(1.23,1.66)+.87*high-.16*bank);
    float f = .33*bank+.35*high+.32*low;
    float layer = smoothstep(.476,.714,f);
    float wisps = smoothstep(.47,.755,high);
    float fringe = smoothstep(.469,.537,f)*(1.-smoothstep(.537,.61,f));
    float h = .87*smoothstep(.016,.066,y)*(1.-smoothstep(.19,.59,y))*smoothstep(-4.5,-2.6,p.x);
    float r = length(way-sunRay);
    float sunward = exp(-2.7*r);
    vec3 soft = mix(vec3(.077,.048,.136),vec3(.41,.16,.092),sunward);
    vec3 lit = vec3(1.,.43,.072)*(.39+2.01*sunward)*sunUp;
    vec3 colour = soft+lit*(.62*wisps+.37*fringe+.54*(1.-layer));
    float space = smoothstep(.027,.082,r);
    float cloud = clamp(.42*layer+.39*wisps+.085*fringe,.0,.79);
    sky *= mix(vec3(1.),vec3(1.185,1.,.709),twilight*sunUp);
    sky = mix(sky,colour,cloud*h*space*twilight);
    sky += twilight*vec3(1.,.528,.124)*(.32*fringe+.089*wisps)*h*(.45+sunward);
    return sky;
  }
`;

// The sunset is a time lapse. Let the water run at normal speed beneath
// it, then ease through the two contact marks of the glider in one take.
const sunset = track([
  [182.94,182.94],[188.31,188.31],[191.07,191.14],[193.19,193.6],
  [194.68,195.31],[197.18,197.63],[199.71,199.71]
]);
function surface({scene,update}) {
  const sky = scene.getObjectByName('Molecular clouds').material;
  sky.fragmentShader = sky.fragmentShader
    .replace('void main(){',cirrus+'\nvoid main(){')
    .replace('gl_FragColor=vec4(horizonLight(look,air+mist*veil*(.51+1.31*dust)),1.);',
      'gl_FragColor=vec4(litSky(look,horizonLight(look,air+mist*veil*(.51+1.31*dust))),1.);');
  const group = scene.getObjectByName('A last flight over the channel');
  const sun = group.children.find(o=>o.isDirectionalLight && o.color.r>o.color.b);
  const look = scene.userData.look;
  return frame => {
    const t = frame.time;
    const [time] = sunset(t);
    // Leave the whole line of the horizon in view through the first
    // touch. The lens closes in with the climb, then frees the landing.
    const wing = pulse(191.23,192.91,193.24,194.99,t);
    sun.intensity = 5.12 + 2.9*wing;
    // Keep the dolly and sky on film time. The fish and swell share a clock.
    update({...frame,time,lensTime:t});
    look.bloom = .74+.12*wing;
    look.vignette = .52;
    look.exposure *= 1-.06*pulse(182.94,184.57,186.31,188.98,t);
  };
}

export function paradise(tools) {
  return ocean(tools, stages => {
    stages.space.update = orbit(stages.space);
    stages.reef.update = channel(stages.reef);
    stages.surface.update = surface(stages.surface);
  });
}

// One orbit on both sides of the meniscus. Recover the time spent
// watching the Architect before the cloud deck reaches the lens.
// At the start of the reef dissolve the clocks and their speeds agree.
import {pulse,fade} from '../film-architect-camera.mjs';

const orbitStart=172,cloudDeck=178.24;
function orbitalTime({time,cues}){
  const perfect=cues?.perfect;
  if(perfect===undefined||time>=cloudDeck)return time;
  if(time<=perfect)return orbitStart;
  const remaining=(cloudDeck-time)/(cloudDeck-perfect);
  return time-(perfect-orbitStart)*remaining*remaining;
}

export function orbit({scene,update}) {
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
    const time=orbitalTime(frame);
    update({time});
    const light = .47*fade(172.,173.76,time) + .68*pulse(172.02,174.68,175.23,177.81,time);
    for (const planet of worlds) planet.uniforms.grazing.value = light;
    scene.userData.look.bloom = .76 + .19*light;
  };
}

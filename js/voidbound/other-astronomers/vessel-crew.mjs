// Twelve builders in a ring inside the vessel, nose up, each with its hands at the rail. Their wings are their eyes: folded they rest, open they look.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { tau } from './set.mjs';
import { picture } from './assets.mjs';
import { createSwimmer } from './swimmer.mjs';
import { film } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import { station, swimFree } from './vessel-swim.mjs';

/** The hull is a round body of water: what comes through it from the sun is drawn together into bright moving threads. */
function underNets(material, { axis, seconds, rills }) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ' under nets';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, { netAxis:axis, netSeconds:seconds, netRills:{ value:rills } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform mat4 netAxis; uniform float netSeconds; uniform sampler2D netRills;
        float net(vec3 inView) {
          vec3 p=(netAxis*vec4(cameraPosition+(vec4(inView,0.)*viewMatrix).xyz,1.)).xyz; vec2 q=vec2(p.x+p.z*.6,p.y+p.z*.35)*.115;
          float a=texture2D(netRills,q+netSeconds*vec2(.011,.017)).z, b=texture2D(netRills,q*1.43+vec2(.4,.1)-netSeconds*vec2(.015,.009)).z;
          ${engrave(`
            // A second set of smaller, shearing folds breaks up the bright seams.
            vec2 rip=texture2D(netRills,q*3.7-netSeconds*vec2(.028,.016)).xy-.5;
            a+=rip.x*.11;
            b+=rip.y*.10;
          `)}
          return .50+2.3*pow(1.-min(abs(a-b)*3.4,1.),5.);
        }`)
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color*=net(geometryPosition);`));
  };
  material.needsUpdate = true;
}

/** LOOKSFROM: the angle round the vessel from which it is seen from near, if there is only one. The five on the far side are then drawn from the light model. */
export async function createCrew(rail, axis, looksFrom) {
  const root = new T.Group(), close = new T.Group(), nets = { axis, seconds:{ value:0 }, rills:await picture('listeners-ripples') };
  const places = Array.from({ length:12 }, (_, i) => {
    const a = (i + .5)*tau/12;
    return { ...station(rail, a), i };
  }).sort((one, other) => looksFrom === undefined ? 0 : Math.cos(one.bearing - looksFrom) - Math.cos(other.bearing - looksFrom));
  const hidden = film.ultra || looksFrom === undefined ? 0 : 5, far = createSwimmer({ seed:31, schoolSize:12, braced:true });
  places.forEach(({ base }, k) => far.mesh.setMatrixAt(k, base.matrix));
  far.mesh.frustumCulled = false;
  const nearest = places.at(-1);
  const people = places.slice(hidden).map(seat => {
    const { base:place, i } = seat;
    const one = createSwimmer({ seed:31 + i*7, braced:true });
    one.root.position.copy(place.position);
    one.root.quaternion.copy(place.quaternion);
    one.root.scale.copy(place.scale);
    one.mesh.receiveShadow = true;
    underNets(one.mesh.material, nets);
    close.add(one.root);
    return { one, seat, late:.12*((i*5) % 12)/12 };
  });
  const holding = (grip, open) => ({ grip, energy:.10*(1 - open), look:.45*open });
  root.add(close, far.root);
  return {
    root, people,
    /** NEAR: the fine model, for a lens that is less than about forty metres away. */
    update(seconds, open, near) {
      nets.seconds.value = seconds;
      close.visible = near;
      far.mesh.count = near ? hidden : 12;
      if (far.mesh.count) far.swim(seconds, holding(nearest.grip, T.MathUtils.smoothstep(open, .05, .95)));
      if (near) for (const { one, seat, late } of people) {
        const pose = seat === nearest ? swimFree(seat, one.root, seconds)
          : holding(seat.grip, T.MathUtils.smoothstep(open, late, late + .88));
        one.swim(seconds, pose);
      }
    },
  };
}

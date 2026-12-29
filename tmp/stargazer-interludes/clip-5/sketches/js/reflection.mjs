// "That was the first light of another universe." One builder, small, with open wings, before the only reflection that ever came back.
// Metres. The floor of the hall is y = 0, its middle the origin. The light leaves the crystal at SOURCE and goes the way of AXIS.
import * as T from '/three/three.module.js';
import { createSwimmer } from '/js/swimmer.mjs';
import { firstLight } from './reflection-light.mjs';
import { lightApart } from './reflection-pass.mjs';
import { gimbal, greatRing, hall, thrown } from './reflection-hall.mjs';

const V = (...xyz) => new T.Vector3(...xyz);
const middle = V(-1.5, 10.7, -11), source = V(-11.6, 8.6, -10.6), axis = V(1, .14, .20).normalize();

/** Dust in the water. It is seen only where the light meets it. */
function motes(random, lamps, count = 2600) {
  const shape = new T.BufferGeometry(), at = new Float32Array(count*3), kind = new Float32Array(count);
  for (let i = 0; i < count; i++) { at[3*i] = -24 + 52*random(); at[3*i + 1] = 26*random(); at[3*i + 2] = -26 + 48*random(); kind[i] = random(); }
  shape.setAttribute('position', new T.BufferAttribute(at, 3));
  shape.setAttribute('kind', new T.BufferAttribute(kind, 1));
  const material = new T.ShaderMaterial({
    uniforms:{ gold:{ value:lamps[0] }, blue:{ value:lamps[1] }, screen:{ value:1080 }, power:{ value:1 } }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute float kind; uniform vec3 gold, blue; uniform float screen, power; varying vec3 light; varying float soft;
      void main() {
        vec4 eye=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*eye;
        float size=(.014+.045*kind*kind*kind)*screen*projectionMatrix[1][1]*.5/max(-eye.z,.1), away=max(0.,1.-(-eye.z)/9.);
        soft=away; size+=away*13.*screen/1080.;
        gl_PointSize=max(size,1.6); float share=min(1.,size*size/2.56);
        vec3 a=position-gold, b=position-blue;
        light=(vec3(1.,.60,.25)*26./(5.+dot(a,a))+vec3(.12,.34,1.)*22./(9.+dot(b,b)))*power*share*mix(1.,.05,away);
      }`,
    fragmentShader:`varying vec3 light; varying float soft; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; gl_FragColor=vec4(light*mix(exp(-5.*r*r),smoothstep(1.,.8,r)*.7,soft),1.); }`,
  });
  const points = new T.Points(shape, material);
  points.frustumCulled = false;
  points.userData.throwsShadow = false;
  points.onBeforeRender = renderer => { material.uniforms.screen.value = renderer.getRenderTarget()?.height ?? 1080; };
  return points;
}

/** So near to so much light more of a wing lets it through than in the open sea, up to where the arm bones begin. */
function thinWings(material) {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'before the reflection';
  material.onBeforeCompile = shader => {
    before(shader);
    const from = 'mix(smoothstep(.40, 1., inner.r), .45*finger, limb)*mix(smoothstep(.16, .72, u), 1., limb)';
    if (!shader.fragmentShader.includes(from)) throw Error('The skin has changed');
    // Its own small lamps, in rows along the back, are what one sees of it in the dark.
    const lamps = 'skin.glow = vec3(.005,.017,.021)*lens;';
    if (!shader.fragmentShader.includes(lamps)) throw Error('The skin has changed');
    shader.fragmentShader = shader.fragmentShader.replace(lamps, `skin.glow = vec3(.10,.30,.42)*lens;
      // What stands before a light this wide has a thin bright edge: gold on the side of the source, blue on the other.
      float brim = 1. - clamp(abs(dot(n, v)), 0., 1.); brim *= brim*brim;
      skin.glow += brim*mix(vec3(.54,.23,.045), vec3(.045,.14,.52), smoothstep(-.16, .16, vRest.x))*(1. - .75*smoothstep(.45, .8, u)*(1. - limb));`).replace(from, 'mix(smoothstep(.12, .95, inner.r), .45*finger, limb)*mix(smoothstep(.10, .62, u), 1., limb)');
  };
}

export const framings = {
  close:{ at:[5.8, 4.4, 17], to:[.1, 9.3, -9], lens:46, builder:{ at:[4.0, 5.35, 7.6], turn:[.97, .37, .05] } },
  towards:{ at:[16, 4.5, 8], to:[-3, 9, -9], lens:44, builder:{ at:[8.6, 6.0, 1.5], turn:[1.05, .95, .05] } },
};

export function reflection({ framing = 'close', light:own = {}, tune = {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .1, 160);
  let n = 77; const random = () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0)/4294967296;
  scene.background = new T.Color(0x000103);
  scene.fog = new T.FogExp2(0x00040c, .011);
  const place = new T.Quaternion().setFromUnitVectors(V(1, 0, 0), axis), device = new T.Group();
  device.position.copy(source); device.quaternion.copy(place);
  const along = metres => source.clone().addScaledVector(axis, metres);

  const light = firstLight(own);
  device.add(light.mesh);
  const room = hall({ wide:27, high:36 }), ring = greatRing(11.4, [along(4), along(20)]);
  device.add(gimbal(1.0));
  ring.position.copy(middle); ring.rotation.y = .16;
  scene.add(room.root, device, ring);
  const crystal = new T.Mesh(new T.IcosahedronGeometry(.13, 2), new T.MeshBasicMaterial({ color:new T.Color(1, .74, .42).multiplyScalar(30) }));
  crystal.userData.throwsShadow = false;
  device.add(crystal);

  const one = createSwimmer({ seed:4, fineness:2 });
  one.root.scale.set(1.43, 1.35, 1.35);
  thinWings(one.mesh.material);
  scene.add(one.root, new T.HemisphereLight(0x16305c, 0x05070c, tune.dim ?? .5));

  // The light itself: where it is born, where most of it hangs, and where it grows old.
  const key = new T.SpotLight(0xffc27a, tune.key ?? 1500, 0, 1.22, .35, 2);
  key.position.copy(along(9)); key.target.position.set(6, -1, 9);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 1; key.shadow.camera.far = 70; key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 3;
  key.map = thrown(random);
  const born = new T.PointLight(0xffb050, 120, 0, 2), much = new T.PointLight(0xffc88a, 420, 0, 2), old = new T.PointLight(0x4c86ff, 700, 0, 2);
  born.position.copy(along(.9)); much.position.copy(along(10)); old.position.copy(along(20)).add(V(0, 1.5, 0));
  scene.add(key, key.target, born, much, old);
  scene.add(motes(random, [along(6), along(19)]));

  scene.traverse(item => {
    if (!item.isMesh || item.userData.throwsShadow === false || !item.material.isMeshStandardMaterial) return;
    item.castShadow = item !== room.floor; item.receiveShadow = true;
  });
  scene.userData.look = { exposure:1, shade:0, haze:0, density:.012, lampHaze:0, bloom:1.1, vignette:1.15, clarity:0, vibrance:0, grain:.8, ...tune.look };
  scene.updateMatrixWorld(true);
  const blockers = [room.floor, crystal];
  for (const part of [ring, device]) part.traverse(item => { if (item.isMesh && !item.isInstancedMesh && item !== crystal && item.material.isMeshStandardMaterial) blockers.push(item); });
  const pass = lightApart(scene, light.mesh, blockers, tune.samples);
  const uniforms = light.material.uniforms, look = framings[framing];
  uniforms.power.value = tune.power ?? .34;
  uniforms.front.value = tune.front ?? 1;

  function update({ time }) {
    one.swim(12.4 + time*.35, { glide:.8, energy:.35, left:.57, right:.37, spread:.9, look:1, speak:.0, tone:0, ...tune.does });
    one.root.position.set(...(tune.place ?? look.builder.at)); one.root.rotation.set(...(tune.turn ?? look.builder.turn), 'YXZ');
    camera.fov = tune.lens ?? look.lens; camera.position.set(...(tune.at ?? look.at)); camera.lookAt(...(tune.to ?? look.to)); camera.updateProjectionMatrix();
    camera.userData.focus = camera.position.distanceTo(one.root.position); camera.userData.aperture = .0;
    pass.hang(camera.userData.focus + 2);
  }
  return { scene, camera, update };
}

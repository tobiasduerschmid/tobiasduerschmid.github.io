// The builders' own film about what their telescope catches: the way of one particle, in one flight, from the glowing fog of the
// first second to a ball of glass in the deepest part of their sea.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createFog, createParticles } from './cosmos-fog.mjs';
import { curve } from './cosmos-path.mjs';
import { createGalaxy } from './cosmos-galaxy.mjs';
import { createWeb, webSheet } from './cosmos-web.mjs';
import { createDive, createTraveller, surface } from './cosmos-dive.mjs';
import { createFarGalaxies } from './cosmos-far.mjs';
import { createPlanet } from './cosmos-planet.mjs';
import { heavens } from './heavens.mjs';
import { ease } from './sea.mjs';

// Seconds of the shot. "Had cooled enough for neutrinos to travel freely" ends at 7.4, "Theirs could" begins at 17.2.
const cue = { free:3.3, fade:7.05, gone:9.45, firstStars:9 };

/** How far we have come along the way, in the wide spaces before the green planet. */
const travelled = curve([-.7, 2.5, 3.9, 5.9, 7.9, 9.9, 11.5, 12.8, 13.5], [0, 2.2, 4.4, 13, 27, 44, 58, 75, 82]);

/** Our way bends towards the last of the galaxies, and through one of its arms. */
const drift = { x:curve([8.3, 10.7, 12.7, 13.5], [0, .1, -2.4, -3.0]), y:curve([8.3, 10.7, 12.7, 13.5], [0, -.4, -4.3, -5.4]) };

/** How high above the sea we are, as the logarithm of radii of the planet, and how far it stands beside our way. */
const approach = curve([12.2, 13.1, 13.7, 14.1, 14.42, 14.62, surface], [4.6, 2.7, 1.0, -.6, -2.4, -4.6, -7.5]);
const aside = curve([12.2, 13.4, 14.05, 14.55, surface], [.72, .66, .36, .04, 0]);

function theirStar() {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    uniforms:{ size:{value:.2}, power:{value:0} },
    vertexShader:'out vec2 q; uniform float size; void main(){ q=position.xy; vec4 v=viewMatrix*vec4(modelMatrix[3].xyz,1.); v.xy+=q*size; gl_Position=projectionMatrix*v; }',
    fragmentShader:'in vec2 q; out vec4 color; uniform float power; void main(){ float r=length(q)*9., e=max(0.,1.-length(q)); color=vec4(power*(vec3(16.,12.5,8.)*smoothstep(1.06,.94,r)+vec3(1.5,.92,.45)*e*e*.55/(1.+max(0.,r-1.)*1.8)),0.); }',
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** The galaxies that we pass: where, how large, how turned, from when on they shine, and of what kind they are. The last is the one that we enter. */
const lies = [
  { at:[2.55, -1.05, -56.5], size:3.0, turn:[-1.12, .42, .4], from:8.9, kind:'loose', dusty:1.4 },
  { at:[-5.6, 2.3, -63], size:3.1, turn:[-.75, -.55, 1.9], from:9.5, kind:'old', dusty:1.3 },
  { at:[6.4, 3.1, -70], size:3.6, turn:[-1.60, -.30, 3.1], from:9.7, kind:'grand', dusty:4.5 },
  { at:[-1.2, -4.2, -75.5], size:4.4, turn:[-1.02, .22, 5], from:10.1, kind:'grand', dusty:1 },
];

export async function createOrigin({ renderer, rest }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46, 16/9, .05, 400);
  scene.background = new T.Color(0);
  scene.userData.look = { shade:0, warmth:.3, vignette:.8, clarity:.52 };
  const [fog, web, ...galaxies] = await Promise.all([createFog(), createWeb({ width:.026 }), ...lies.map(({ kind, dusty }) => createGalaxy({ order:3, kind, dusty }))]);
  const [dive, planet] = await Promise.all([createDive(renderer, rest), createPlanet()]), sky = heavens({ renderer });
  await sky.ready;
  const space = new T.Group(), others = createFarGalaxies({ middle:[0, 0, -105], size:[150, 90, 110] }), star = theirStar();
  others.renderOrder = 2;
  planet.renderOrder = 5;
  star.renderOrder = 4;
  sky.turn.setFromEuler(new T.Euler(.35, 2.2, .5));
  scene.add(space, dive.root, planet, star, sky);
  scene.onBeforeRender = () => dive.shine(lamplight);
  scene.onAfterRender = () => dive.shine(0);
  let lamplight = 0;
  const traveller = createTraveller();
  traveller.renderOrder = 7;
  traveller.material.depthTest = false;
  scene.add(traveller);
  const swarm = createParticles();
  fog.sheet.renderOrder = 1; swarm.cloud.renderOrder = 2;
  space.add(fog.sheet, swarm.cloud, others);
  const net = webSheet(web, { fire:.85 });
  net.onBeforeRender = (renderer, _, camera) => web.gather(renderer, camera);
  space.add(net);
  web.clouds[0].position.set(0, 0, -46);
  web.clouds[0].scale.setScalar(19);
  web.clouds[0].rotation.set(.2, 1.9, .4);
  galaxies.forEach((galaxy, i) => {
    const { at, size, turn } = lies[i];
    galaxy.position.set(...at);
    galaxy.scale.setScalar(size);
    galaxy.rotation.set(...turn);
    space.add(galaxy);
  });

  let drawn;
  function setFineness(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    for (const { setFineness:set } of [fog, web, planet, dive, ...galaxies]) set(fineness);
    swarm.cloud.geometry.instanceCount = [4500, 9500, 18000][fineness];
    others.geometry.instanceCount = [1500, 3200, 5200][fineness];
  }

  function update({ seconds:time, fineness = 2 }) {
    setFineness(fineness);
    const under = time >= surface;
    space.visible = time < 13.2;
    dive.root.visible = under;
    lamplight = 0;
    sky.visible = !under && time > 12.5;
    if (under) lamplight = dive.update(camera, time);
    else inSpace(time);
    arrive(time);
    lead(time);
  }

  /** Our particle flies ahead of us. As long as the fog holds it, it is thrown about like all the others. */
  function lead(time) {
    traveller.visible = time < surface;
    const caught = 1-ease(cue.free-.2, cue.free+1, time), beat = (time+.7)*2.3, n = Math.floor(beat), s = beat-n;
    const stop = (i, k) => { const x = Math.sin(i*127.1+k*311.7)*43758.5453; return x-Math.floor(x)-.5; }, walk = k => (stop(n, k)*(1-s)+stop(n+1, k)*s)*caught;
    traveller.position.set(1.1*walk(1), .7*walk(2), -2.2+.7*walk(3)).applyMatrix4(camera.matrixWorld);
    const rush = ease(cue.free, cue.fade, time)*(1-ease(cue.fade, cue.gone, time));
    traveller.material.uniforms.size.value = .055+.036*rush;
    traveller.material.uniforms.power.value = ease(0, 0.9, time)*(1.6+4*rush+3.2*(1-ease(cue.free, 6.8, time)));
  }

  /** The star and the planet are painted before the camera, for no scene could hold them and the galaxies together. */
  function arrive(time) {
    star.visible = time > 12.3 && time < surface;
    planet.visible = star.visible && time > 12.75;
    if (!star.visible) return;
    sky.brightness = ease(12.5, 13.05, time);
    const near = Math.exp(approach(time)), way = new T.Vector3(aside(time)*.60, -.16*aside(time), -1).normalize();
    planet.uniforms.centre.value.copy(way).multiplyScalar(1+near);
    planet.uniforms.sun.value.set(-.80, .42, .43).normalize();
    planet.uniforms.toPlanet.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(.25, 2.07+.02*time, .15)));
    planet.uniforms.haze.value = ease(14.57, 14.74, time);
    planet.uniforms.cloudy.value = .55*ease(14.35, 14.52, time)*(1-ease(14.57, 14.7, time));
    planet.uniforms.brightness.value = ease(12.75, 13.05, time)*(1.15-.15*ease(14.45, 14.7, time));
    star.position.set(-1.15-.9*ease(12.5, 14.1, time), .52+.25*ease(12.5, 14.1, time), -2.6).applyMatrix4(camera.matrixWorld);
    star.material.uniforms.size.value = .10+.45*ease(12.5, 14.4, time);
    star.material.uniforms.power.value = ease(12.3, 12.8, time);
  }

  function inSpace(time) {
    camera.up.set(0, 1, 0);
    const z = -travelled(time), cooled = ease(2.5, 7.5, time), clear = ease(2.3, 7.9, time);
    camera.position.set(.5*Math.sin(time*.23+1.55)+drift.x(time), .25*Math.sin(time*.31+2.36)+drift.y(time), z);
    camera.rotation.set(.03*Math.sin(time*.27+5.10), .05*Math.sin(time*.19+4.29), .10*Math.sin((time+.7)*.16));
    camera.updateMatrixWorld();
    camera.userData.focus = 10;
    camera.userData.aperture = 0;

    fog.sheet.visible = clear < 1;
    fog.uniforms.seconds.value = time+.7;
    fog.uniforms.thick.value = 1.15*Math.pow(1-clear, 1.7)+.0001;
    fog.uniforms.heat.value = 1.05-.93*cooled;
    swarm.cloud.visible = time < cue.gone;
    if (swarm.cloud.visible) {
      // Speed up the film's clock as the collisions stop. Distance and its derivative
      // give the same flight (including the trails) when playing, seeking or exporting.
      const since = Math.max(0, time-cue.free), free = ease(0, 1.35, since);
      const flown = 9*since*since/(since+1.7), speed = 9*(1-(1.7/(since+1.7))**2);
      const advance = (travelled(time+.01)-travelled(time-.01))*50;
      const amount = .85*(1-ease(cue.fade, cue.gone, time));
      const values = { seconds:time+.7, free, flown, speed, advance, thick:1.1*(1-clear), heat:1-cooled, amount };
      for (const name in values) swarm.uniforms[name].value = values[name];
      swarm.uniforms.middle.value.copy(camera.position);
    }

    const [gas] = web.uniforms;
    net.visible = time > 6.7;
    gas.growth.value = .12+.42*ease(6.7, 11.8, time);
    gas.amount.value = ease(6.9, 9.9, time);
    gas.ignite.value = ease(cue.firstStars, 10.9, time);
    gas.slice.value.set(17, 15);
    net.material.uniforms.brightness.value = .9*(1-ease(10.1, 12.0, time));
    others.uniforms.brightness.value = 1.3*ease(9.7, 11.5, time)*(1-ease(12.3, 13.1, time));
    galaxies.forEach((galaxy, i) => {
      const { from, turn } = lies[i], born = ease(from, from+1.6, time);
      galaxy.visible = born > 0;
      galaxy.brightness.value = (i ? 1.25 : .8)*born*(1-ease(12.5, 12.77, time));
      galaxy.rotation.z = turn[2]-.10*(time-11.3);
    });
  }
  return { scene, camera, update, dispose() { fog.dispose(); web.dispose(); sky.dispose(); dive.dispose(); } };
}

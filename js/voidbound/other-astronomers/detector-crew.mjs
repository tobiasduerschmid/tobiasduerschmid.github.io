// Those who work in the deep, and their quiet machines: climbers that tend the lines, and the basket that brings new eyes.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { sequence } from './sea.mjs';
import { createSwimmer } from './swimmer.mjs';
import { NET, crewLamp, nearLamp, deepen, metalwork } from './detector-light.mjs';
import { curve } from './detector-path.mjs';
import { halos } from './detector-water.mjs';

const GROWN = 1.25;

/** One who works here. FAR: never seen from near, so a lighter model will do. */
function builder(seed, options, far = false) {
  const swimmer = createSwimmer({ seed, schoolSize:Number(far) });
  if (far) swimmer.mesh.setMatrixAt(0, new T.Matrix4());
  deepen(swimmer.mesh.material, { ...options, flesh:true });
  swimmer.root.scale.setScalar(GROWN);
  swimmer.mesh.frustumCulled = false;
  return swimmer;
}

const guideWay = seconds => {
  const t = seconds - 14;
  return new T.Vector3(2.1 - .10*t + .3*Math.sin(t*.35), -344.6 - .24*t - .06*Math.sin(t*1.3), 42.0 - 1.45*t);
};
const nearHeight = curve([11, 14, 18, 22.7], [-336, -341.6, -344.9, -345.4]), nearDepth = curve([11, 14, 18, 22.7], [57, 55.2, 48.6, 40.6]);

/** Two at work beside the cables: one looks after the foot of a brace, the other swims up along the wall. */
export function shaftCrew() {
  const group = new T.Group(), first = builder(21, {}), second = builder(34, {}, true);
  first.root.position.set(-6.3, -118.6, 2.1);
  first.root.rotation.set(.25, 1.35, .1);
  group.add(first.root, second.root);
  return { group, work(seconds) {
    first.swim(seconds, { energy:.35, reach:.9, look:.75, speak:.25 });
    first.root.position.y = -118.6 + .12*Math.sin(seconds*.8);
    second.root.position.set(-5.4, -196 + 1.1*(seconds - 8), 3.2);
    second.root.rotation.set(1.25, .3, .2);
    second.swim(seconds, { energy:.9, reach:.2 });
  } };
}

/** The place at which an eye of the telescope is exchanged: a line on the left of the way, twenty-five metres before the last picture. */
export const WORKPLACE = { x:-7*Math.sqrt(3)/2, z:17.5, eye:4 };

export async function arrayCrew(lines, height) {
  const [works, eye] = await Promise.all([model('deep-works'), model('deep-eye')]), metal = await metalwork({ net:true }), eyes = await metalwork({ net:true, crusted:.6, glow:2 });
  const group = new T.Group(), random = sequence(41), pose = new T.Object3D(), y = height(WORKPLACE.eye);
  const near = lines.filter(({ x, z }) => Math.hypot(x, z) < 62 && z > -30 && !(x > 0 && x < 7 && z > 36 && z < 47));
  // Every climber has a line of its own and goes up and down on it, each at its own time.
  const climbers = [{ x:WORKPLACE.x, z:WORKPLACE.z, still:true }, { x:7*Math.sqrt(3), z:35, from:-342, pace:.42 }, ...Array.from({ length:26 }, () => ({ ...near[Math.floor(near.length*random())], from:-338 - 34*random(), pace:(random() < .5 ? -1 : 1)*(.25 + .3*random()) }))];
  const machines = new T.InstancedMesh(works.climber, metal, climbers.length), loads = new T.InstancedMesh(eye.far, eyes, climbers.length);
  const basket = new T.Group(), cargo = new T.InstancedMesh(eye.far, eyes, 21);
  basket.add(new T.Mesh(works.basket, metal), cargo);
  for (let i = 0; i < 21; i++) { const a = i%3*2*Math.PI/3 + Math.floor(i/3)*.5; pose.position.set(.36*Math.cos(a), -2.1 + .7*Math.floor(i/3), .36*Math.sin(a)); pose.scale.setScalar(.82); pose.updateMatrix(); cargo.setMatrixAt(i, pose.matrix); }
  basket.rotation.z = Math.PI/2;
  const keeper = builder(55, { net:true }, true), guide = builder(8, { net:true }), helper = builder(13, { net:true }, true);
  const glow = halos([{ at:[0, 0, 0], size:2.6, strength:.8 }]), lights = halos([-3.62, 3.62].map(v => ({ at:[v, 0, 0], size:2.6, strength:.6 })));
  for (const mesh of [machines, loads]) mesh.frustumCulled = false;
  group.add(machines, loads, basket, keeper.root, helper.root, guide.root, glow, lights);
  return { group, refine(fineness) { machines.count = loads.count = [8, 16, climbers.length][fineness]; }, work(seconds) {
    climbers.forEach(({ x, z, from, pace, still }, i) => {
      const at = still ? y + .02*Math.sin(seconds*.5) : from + pace*(seconds - 16), turn = still ? -1.1 : i*2.4;
      pose.position.set(x, at, z); pose.rotation.set(0, turn, 0); pose.scale.setScalar(1); pose.updateMatrix(); machines.setMatrixAt(i, pose.matrix);
      // The new eye lies between the six fingers. At the place of work it moves slowly over to the line.
      const out = still ? .62*(1 - .55*T.MathUtils.smoothstep(seconds, 15, 23)) : .62;
      pose.position.set(x + out*Math.cos(turn), at, z - out*Math.sin(turn)); pose.scale.setScalar(.98); pose.updateMatrix(); loads.setMatrixAt(i, pose.matrix);
    });
    machines.instanceMatrix.needsUpdate = loads.instanceMatrix.needsUpdate = true;
    basket.position.set(-19 + .45*(seconds - 14), -350.4 + .1*Math.sin(seconds*.4), 5.2);
    lights.position.copy(basket.position);
    keeper.root.position.set(WORKPLACE.x + 1.9, y + .15 + .08*Math.sin(seconds*.7), WORKPLACE.z + 1.5);
    keeper.root.rotation.set(.12, .92, .05);
    keeper.swim(seconds, { energy:.3, reach:.5, look:1, speak:.35, tone:1 });
    helper.root.position.set(-13 + .9*(seconds - 16), -347.2 + .1*(seconds - 16), 9.5);
    helper.root.rotation.set(.05, -1.45, .08);
    helper.swim(seconds, { energy:.9, reach:.15 });
    // One with a lamp swims before us between the lines and has a look at each of them. This gives the size of everything.
    const ahead = guideWay(seconds);
    guide.root.position.copy(ahead);
    guide.root.rotation.set(-.04, -.10 + .10*Math.sin(seconds*.5), .10*Math.sin(seconds*.6 + 1));
    guide.swim(seconds, { energy:.75, right:.9, speak:.2 });
    glow.position.set(ahead.x + .62, ahead.y - .12, ahead.z - 1.75);
    crewLamp.value.set(glow.position.x, glow.position.y, glow.position.z, 20);
    // A machine goes along beside the camera, just outside the picture. Its lamp slides over the glass that we pass.
    const on = T.MathUtils.smoothstep(seconds, 11.5, 13.6);
    nearLamp.value.set(4.0 + .3*Math.sin(seconds*.4), nearHeight(seconds), nearDepth(seconds), 34*on);
  } };
}

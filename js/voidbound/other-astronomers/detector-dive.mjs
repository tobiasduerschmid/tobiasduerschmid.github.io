// The way down: twelve cables with their wheels and lamps, and the wall of the trench with what lives on it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { finish, finishFor } from './surface-detail.mjs';
import { model, picture } from './assets.mjs';
import { ground } from './detector-ground.mjs';
import { fixedInstances } from './field-of-view.mjs';
import { CHAIN, NET, chainAngle, chainLamp, deepen, metalwork, carved } from './detector-light.mjs';
import { ropes } from './detector-rope.mjs';
import { halos, shafts, snowfall } from './detector-water.mjs';
import { plainly, standing } from './detector-array.mjs';
import { lanternShapes } from './lantern-model.mjs';
import { diveDepth } from './detector-path.mjs';
import { settle } from './detector-life.mjs';
import { shaftCrew } from './detector-crew.mjs';

// Both sides of the cut on the way down share this light.
export const trenchLook = { exposure:1.22, clarity:.9, haze:0 };

/** The same drifting flecks and distant plankton on both sides of the handover.
 *  The water comes into view as we leave the window, before the first wheel. */
export function diveLights(parent, plankton) {
  const snow = snowfall();
  parent.add(snow.mesh);
  return (seconds, motion, fineness) => {
    const strength = T.MathUtils.smoothstep(seconds, -4.5, -2.6);
    snow.share([.35, .7, 1][fineness]);
    snow.fall(seconds, motion, strength);
    plankton(seconds, strength*(1.05-.012*motion.length()));
  };
}

async function stone() {
  const map = await picture('deep-rock');
  return deepen(new T.MeshStandardMaterial({ roughness:.9, metalness:0 }), {
    uniforms:{ deepRock:{ value:map } }, declareVertex:'attribute vec4 surface; varying vec4 deepSurface; varying vec3 deepUp;\n', vertex:'deepSurface = surface; deepUp = objectNormal;',
    declare:'uniform sampler2D deepRock; varying vec4 deepSurface; varying vec3 deepUp;\n' + carved + finishFor('rock'),
    surface:`
      { vec3 up = normalize(deepUp); float top = smoothstep(.45,.8,abs(up.y));
        vec2 front = deepAt.zy*.25, flat_ = deepAt.zx*.25;
        vec3 a = texture2D(deepRock,front).rgb, b = texture2D(deepRock,flat_).rgb, c = mix(a,b,top), f = texture2D(deepRock,mix(front,flat_,step(.5,top))*4.3+.21).rgb;
        float hollow = c.b, mud = smoothstep(.28,.75,up.y+(.5-f.b)*.35)*deepSurface.x;
        vec3 bed = mix(vec3(.010,.027,.070),vec3(.038,.069,.118),deepSurface.y);
        bed *= .55+.9*(1.-hollow); bed *= .8+.4*f.b;
        diffuseColor.rgb = mix(bed,vec3(.105,.103,.092)*(.7+.5*f.b),mud*.8);
        // Growth as thin as paint: pale crusts where water flows past.
        float crust = smoothstep(.62,.86,texture2D(deepRock,front*.37+.6).b+.25*f.b)*(1.-mud);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.09,.14,.12),crust*.55);
        // The same colonies also follow the damp fractures in the wall.
        totalEmissiveRadiance += vec3(.004,.151,.32)*deepSurface.x*crust*crust*smoothstep(.60,.77,hollow+.15*f.b);
        // Broad ledges face the open sea, recesses stay black.
        totalEmissiveRadiance += vec3(.001,.013,.072)*deepSurface.x*max(0.,up.x)*(.42+.58*hollow);
        deepSeen = deepSurface.zw; roughnessFactor = .62+.3*mud+.2*f.b; deepOpen = mix(1.,deepSurface.x,.95)*(1.-.45*hollow);
        normal = mix(normal,deepCarve(normal,-vViewPosition,mix(front,flat_,step(.5,top)),(c.rg*2.-1.)*1.5+(f.rg*2.-1.)*.7),1.-.5*mud); normal = normalize(normal);
        ${finish('rock','deepAt')} }`,
  });
}

// The descent from orbit revisits these same fittings on the way to the net.
export function shaftWheels(works, metal, wheels, lit = wheels) {
  const number = y => Math.round((CHAIN.first - y)/CHAIN.apart);
  const rose = plainly(standing(works.wheel, metal, wheels.flatMap(y => Array.from({ length:12 }, (_, i) => pose => { pose.position.y = y; pose.rotation.y = i*Math.PI/6; }))), works.wheel0);
  const lamps = plainly(standing(works.lamp, metal, lit.map(y => pose => { pose.position.copy(chainLamp(number(y))); pose.rotation.y = -chainAngle(number(y)); pose.scale.setScalar(1.25); })), works.lamp0);
  return { rose, lamps };
}

export function shaftCables(bottom = NET.height + 2) {
  const cables = Array.from({ length:12 }, (_, k) => [2.2*Math.cos(k*Math.PI/6), 2.2*Math.sin(k*Math.PI/6)]);
  return cables.flatMap(([x, z]) => Array.from({ length:CHAIN.many + 2 }, (_, i) => ({ from:[x, i === 0 ? -7.6 : -4 - 20*i, z], to:[x, Math.max(bottom, -4 - 20*(i + 1)), z], radius:.055 })).filter(({ from, to }) => from[1] > to[1]));
}

export async function createShaft(rest) {
  const [works, wall, rock, metal] = await Promise.all([model('deep-works'), ground('deep-wall', rest), stone(), metalwork()]);
  const root = new T.Group(), wheels = Array.from({ length:CHAIN.many }, (_, i) => CHAIN.first - CHAIN.apart*(CHAIN.many - 1 - i));
  // The deepest come first, so that those which the camera has passed can be left out at the end.
  const number = y => Math.round((CHAIN.first - y)/CHAIN.apart);
  root.add(new T.Mesh(wall.shape, rock));
  const { rose, lamps } = shaftWheels(works, metal, wheels);
  root.add(rose.mesh, lamps.mesh);
  const braces = standing(works.brace, metal, wheels.filter(y => number(y) % 2 === 0 && number(y) < 11).map(y => pose => { pose.position.set(-2.38, y, 0); }));
  root.add(braces);
  const rungs = standing(works.rung, metal, wall.about.rungs.map(([x, y, z]) => pose => { pose.position.set(x + .02, y, z); }));
  root.add(rungs);
  const view = new T.Frustum(), sight = new T.Matrix4();
  const [wheelsInView,lampsInView,bracesInView,rungsInView] =
    [rose.mesh,lamps.mesh,braces,rungs].map(fixedInstances);
  // The lines begin inside the collar under the floor. Extending them to -4
  // put their bright ends in the room as the shaft came into view.
  root.add(ropes(shaftCables(), { cuts:6 }));
  root.add(halos(wheels.map(y => ({ at:chainLamp(number(y)), size:7, strength:1 }))));
  // The last light of the evening comes down through the trench in long red shafts and is lost after some fifty metres.
  const evening = shafts([[8, -9, 4, 1], [13, -3, 6, .8], [18, -12, 5, .9], [6, -18, 5, .7], [-6, -14, 5, .6]].map(([x, z, wide, strength]) => ({ at:[x - 6, 8, z + 4], to:[x + 9, -118, z - 6], wide, strength:.36*strength, colour:[1, .45, .17] })));
  root.add(evening.mesh);
  const life = settle(wall.about.homes), crew = shaftCrew();
  root.add(life.group, crew.group);
  function refine(fineness) {
    wall.coarse(fineness < 2);
    for (const part of [rose, lamps]) part.simplify(fineness < 2);
    life.share([.2, .5, 1][fineness]);
  }
  /** SECONDS of the dive. Before it begins, the shot of the city shows the same shaft, with seconds below zero. */
  function work(seconds,camera) {
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const below = wheels.filter(y => y < 5 - diveDepth(seconds)).length;
    wheelsInView(view,12*below);
    lampsInView(view,below);
    rungsInView(view);
    // Only every second wheel has a brace, and the lowest four have none.
    bracesInView(view,Math.max(0, Math.ceil((below - 4)/2)));
    life.live(seconds);
    crew.work(seconds);
    // The red shafts reach the window before the camera leaves it.
    evening.power.value = T.MathUtils.smoothstep(seconds, -4.5, -2.6);
    evening.seconds.value = seconds;
  }
  return { root, refine, work };
}

/** Below this height the feet of the stem would hang free before the wall. The shot of the city ends them there too. */
const FEET = -24.9;

/** The triangles of a shared SHAPE without those that lie wholly below LOWEST, in a list of their own, and where each grade of it ends. */
function standingFree(shape, lowest) {
  const from = shape.index.array, { position } = shape.attributes, kept = [], grades = [];
  let k = 0;
  for (const end of shape.userData.grades) {
    for (; k < end; k += 3) if ([from[k], from[k+1], from[k+2]].some(corner => position.getY(corner) >= lowest)) kept.push(from[k], from[k+1], from[k+2]);
    grades.push(kept.length);
  }
  return { index:new T.BufferAttribute(new Uint32Array(kept), 1), grades };
}

const firstGleam = .012;
/** Even at the window the back of the stem catches the first cable lamp. */
export function shaftBronze(light = { value:firstGleam }) {
  return deepen(new T.MeshStandardMaterial({ color:0x2a1c10, metalness:.9, roughness:.42 }), { uniforms:{ lanternGleam:light }, declare:'uniform float lanternGleam;\n', surface:'deepOpen = lanternGleam;' });
}

/** The foot of the lantern, past which the dive begins: its stem with the two stays and its caps, dark against the evening. */
export async function lanternAbove(rest) {
  const { outside } = await lanternShapes(rest), root = new T.Group(), light = { value:0 };
  const bronze = shaftBronze(light);
  // The shapes belong to the whole film. Each part gets a frame of its own round the same corners, so that it can stop earlier in the list of triangles.
  const parts = ['stem', 'caps'].map(name => {
    const shared = outside[name], shape = new T.BufferGeometry();
    for (const each of ['position', 'normal', 'uv']) shape.setAttribute(each, shared.attributes[each]);
    const { index, grades } = standingFree(shared, name === 'stem' ? FEET : -Infinity);
    shape.setIndex(index);
    shape.boundingSphere = shared.boundingSphere;
    return { shape, grades, mesh:new T.Mesh(shape, bronze) };
  });
  parts[0].mesh.rotation.y = -Math.PI/2;
  root.add(...parts.map(part => part.mesh));
  function refine(fineness) { for (const { shape, grades } of parts) shape.setDrawRange(0, grades[Math.max(0, fineness - 1)]); }
  refine(2);
  return { root, refine, show(seconds) { root.visible = seconds < 3.2; light.value = firstGleam + .13*T.MathUtils.smoothstep(seconds, 0, 2); } };
}

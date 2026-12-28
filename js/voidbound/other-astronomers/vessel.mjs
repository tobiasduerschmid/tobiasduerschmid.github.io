// The vessel in which the builders leave their sea: 90 m of clear glass on twelve grown ribs, full of softly lit water, tanks and twelve engines at its foot.
//
//   const vessel = await createVessel();            { crew:false } leaves it empty; { looksFrom:angle } draws only those of the crew finely that one sees from there
//   scene.add(vessel.root);                         metres; its middle is the origin of ROOT, its nose points along +y; put it anywhere, turn it freely
//   vessel.update({ seconds,                        a pure function of what you say here
//     fineness:2,    frame.fineness: 2 everything, 1 and 0 light models
//     lamp:1,        the light inside
//     fire:0,        engines, 0 to 1
//     air:1,         what the engines burn into: 1 at the sea, 0 in space
//     open:0,        the crew's wings: 0 folded, 1 wide open
//     close:true,    the crew's fine model; false when the vessel is far away
//     manned:true,   false leaves the crew out while it is too small to be seen
//     glass:1,       what the near side of the hull mirrors; at 0 it is not drawn, which is cheaper
//     sea:-Infinity, height in the world up to which the sea stands around the hull; in space leave it out
//     running:0,     how much water still runs down the hull
//     clear:1,       how much of the stars one sees straight through the water. 0: it bends everything, as it really does, and hides them
//     drift:1,       specks and round bubbles that hang in the water of the cabin: without weight they do not rise
//     sun })         the DirectionalLight that is the star; the hull gathers its light
//
// What is behind the hull is taken from scene.environment, so give the scene one that shows its sky (materials.mjs, surroundings()).
// vessel.about says where things are: the ring at which the crew holds on, the tanks, the engines, the radius of the hull at every height.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { bronze, nacre } from './materials.mjs';
import { copies, inGroup, tau, vector } from './set.mjs';
import { createCrew } from './vessel-crew.mjs';
import { createFire } from './vessel-fire.mjs';
import { createHull } from './vessel-glass.mjs';
import { createCabinWater } from './vessel-water.mjs';
import { grownBronze, lampInside } from './vessel-metal.mjs';
import { createWeavers, weaverScale } from './weaver.mjs';

const warm = [1, .62, .30];

/** Smooth round shapes are not stored: [radius, height] from bottom to top is enough. */
const round = (outline, sides) => new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(Math.max(r, 1e-3), y)), sides);
const egg = ([middle, wide, half]) => round(Array.from({ length:49 }, (_, i) => { const a = (i/48 - .5)*Math.PI; return [wide*Math.cos(a), middle + half*Math.sin(a)]; }), 72);
/** A stem with buds of shell. */
const stem = bulk => round(Array.from({ length:260 }, (_, i) => {
  const y = i/259*33, bud = Math.max(...Array.from({ length:10 }, (_, k) => Math.exp(-(Math.abs((y - 1.6 - 3.35*k)/.62)**2.6))));
  return [.016 + .185*bud, bulk + 2.2 + y];
}), 14);

function twelve(shape, material) {
  const mesh = new T.InstancedMesh(shape, material, 12), turn = new T.Matrix4();
  for (let i = 0; i < 12; i++) mesh.setMatrixAt(i, turn.makeRotationY(-i*tau/12));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** The tanks are lit from between them, not evenly: brighter towards the lamp and where one looks straight through the shell. */
function lantern(material) {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'tank of the vessel';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.vertexShader = 'varying float vTall;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTall=uv.y;');
    shader.fragmentShader = 'varying float vTall;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      { float facing=max(dot(normal,normalize(vViewPosition)),0.); totalEmissiveRadiance*=(.12+1.5*pow(facing,1.6))*mix(.45,1.5,vTall*vTall); }
      #include <lights_physical_fragment>`);
  };
  material.defines = { ...material.defines, USE_UV:'' };
  return material;
}

/** The shipyard casts the exterior mechanisms as one bay. The thin sheet
 * edges and buried pipes keep their baked contact shading as the sun moves. */
function fittings(shape, lamp) {
  const alloy = new T.MeshStandardMaterial({ metalness:1, side:T.DoubleSide });
  alloy.onBeforeCompile = shader => {
    shader.uniforms.cabinLight = lamp.lampLight;
    shader.vertexShader = 'attribute vec4 tint, surface; varying vec4 trim, enamel;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntrim = surface; enamel = tint;');
    shader.fragmentShader = 'varying vec4 trim, enamel; uniform vec3 cabinLight;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        diffuseColor.rgb *= enamel.rgb*(.34+.66*trim.x);
        totalEmissiveRadiance = enamel.rgb*trim.a*(1.1+2.8*cabinLight.r);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = trim.y;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = trim.z;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float rim=1.-clamp(dot(normal,geometryViewDir),0.,1.);
        vec3 bounce=mix(cabinLight*vec3(.105,.09,.11),vec3(.27,.53,.73),rim*rim);
        reflectedLight.indirectDiffuse+=enamel.rgb*bounce*trim.x;
        reflectedLight.indirectSpecular*=trim.x;`);
  };
  const parts = twelve(shape, alloy);
  parts.castShadow = false;
  return parts;
}

/** Three folded machines hang from the upper rail. The outer two sit
 * slightly wider than the crew so all three can be seen between the ribs. */
async function dockWeavers({ height, radius }) {
  const bays = [-84, -45, -6].map(T.MathUtils.degToRad);
  const machines = await createWeavers(bays.length, { docked:true }), frame = bronze({ silt:0, wear:1.4 });
  const rail = vector(0, height + 7.2, radius - .75), dock = vector(0, height + 4.2, radius + .77);
  const arm = new T.CubicBezierCurve3(rail, rail.clone().add(vector(0, -1.4, 0)),
    dock.clone().add(vector(0, 1.8, -.48)), dock.clone().add(vector(0, 0, -.25*weaverScale)));
  copies(machines.root, new T.TubeGeometry(arm, 24, .034, 10), frame, bays.length, (pose, i) => {
    pose.rotation.y = bays[i];
  });
  copies(machines.root, new T.TorusGeometry(weaverScale, .022, 10, 52), frame, bays.length, (pose, i) => {
    pose.rotation.y = bays[i];
    pose.position.copy(dock).applyQuaternion(pose.quaternion);
    machines.pose(i, pose.position, pose.quaternion, { fold:1, pulse:.89 });
    pose.translateZ(-.44*weaverScale);
  });
  machines.finish();
  return machines.root;
}

export async function createVessel({ crew:manned = true, looksFrom, operator } = {}) {
  const shapes = await model('vessel'), { about } = shapes, root = new T.Group(), lamp = lampInside();
  const metal = grownBronze(lamp), hull = await createHull(round(about.wall.filter(([y]) => y > about.low + 2).filter((_, i, all) => i % 2 === 0 || i === all.length - 1).map(([y, r]) => [r, y]), 96), lamp, operator), fire = createFire(about.engines);
  const inside = new T.Mesh(shapes.inside, metal), glow = new T.MeshBasicMaterial({ color:0xffffff }), shell = lantern(nacre({ glow:.02, scale:2.6, envMapIntensity:.25 }));
  inside.receiveShadow = inside.castShadow = true;
  // The fine ribs are only looked at. Shadows come from the light ones, which small computers see as well.
  const fine = twelve(shapes.frame, metal), light = twelve(shapes.light, metal), shadow = twelve(shapes.light, new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false }));
  const engines = twelve(shapes.engine, metal);
  fine.castShadow = light.castShadow = false;
  root.add(fine, light, shadow, engines, fittings(shapes.fittings, lamp), inside, new T.Mesh(stem(about.bulk), glow), ...hull.meshes, fire.mesh);
  for (const tank of about.tanks) root.add(new T.Mesh(egg(tank), shell));
  // Two lamps for whatever is no metal: the crew, and the tanks from between them.
  const cabin = new T.PointLight(new T.Color(...warm), 0, 26, 1.6), below = new T.PointLight(new T.Color(...warm), 0, 22, 1.6);
  cabin.position.set(0, about.crew.height + 1.5, 0);
  below.position.set(0, about.bulk - 1.2, 0);
  inGroup(root).add(cabin, below);
  const [people, machines] = manned ? await Promise.all([createCrew(about.crew, lamp.axis, looksFrom), dockWeavers(about.crew)]) : [];
  if (people) root.add(people.root, machines);
  const drifting = createCabinWater(about, hull.uniforms);
  root.add(drifting.mesh);

  function update({ seconds, fineness = 2, lamp:bright = 1, fire:power = 0, air = 1, open = 0, close = true, manned:seen = true, glass = 1, sea = -1e9, running = 0, clear = 1, drift = 1, sun }) {
    root.updateWorldMatrix(true, false);
    lamp.axis.value.copy(root.matrixWorld).invert();
    lamp.lampLight.value.setRGB(...warm).multiplyScalar(1.5*bright);
    glow.color.setRGB(1, .60, .27).multiplyScalar(3.4*bright);
    cabin.intensity = 34*bright;
    below.intensity = 9*bright;
    // In the sea the way to the lens takes the warm colours, so the shells have to glow more.
    shell.emissiveIntensity = (sea > -1e8 && root.position.y < -20 ? .17 : .02)*bright;
    const { uniforms } = hull;
    uniforms.sea.value = Math.max(sea, -1e9);
    uniforms.seconds.value = seconds;
    uniforms.running.value = running;
    uniforms.through.value = .8*clear;
    if (sun) {
      uniforms.toSun.value.copy(sun.position).sub(sun.target.position).normalize();
      uniforms.sunLight.value.copy(sun.color).multiplyScalar(sun.intensity);
    }
    drifting.show(drift);
    fire.burn(seconds, power, air);
    hull.show(glass);
    if (people) people.root.visible = seen;
    if (seen) people?.update(seconds, open, close && fineness > 1);
    inside.castShadow = engines.castShadow = fineness > 1;
    fine.visible = fineness > 1;
    light.visible = light.castShadow = !fine.visible;
    shadow.visible = fine.visible;
  }
  update({ seconds:0 });
  return { root, update, about, crew:people, lamps:[cabin, below], light:lamp };
}

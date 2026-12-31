// The vessel in which the builders leave their sea: 90 m of clear glass on twelve grown ribs, full of softly lit water, tanks and twelve engines at its foot.
//
//   const vessel = await createVessel();            { crew:false } leaves it empty; { looksFrom:angle } draws only those of the crew finely that one sees from there
//   scene.add(vessel.root);                         metres; its middle is the origin of ROOT, its nose points along +y; put it anywhere, turn it freely
//   vessel.update({ seconds,                        a pure function of what you say here
//     fineness:2,    frame.fineness: 2 everything, 1 and 0 light models
//     lamp:1,        the light inside
//     crownLight:0,  sunlight grazing the upper brass collar, 0 to 1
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
import { crownHeight, pressureCase } from './vessel-case.mjs';
import { createCrew } from './vessel-crew.mjs';
import { createFire } from './vessel-fire.mjs';
import { createHull } from './vessel-glass.mjs';
import { createCabinWater } from './vessel-water.mjs';
import { grownBronze, lampInside } from './vessel-metal.mjs';
import { createWeavers, weaverScale } from './weaver.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave, finish, finishFor } from './surface-detail.mjs';

const warm = [1, .62, .30];

/** Smooth round shapes are not stored: [radius, height] from bottom to top is enough. */
const round = (outline, sides) => new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(Math.max(r, 1e-3), y)), sides);
function egg([middle, wide, half]) {
  const steps = opticsSize(48,128);
  return round(Array.from({ length:steps + 1 }, (_, i) => {
    const a = (i/steps - .5)*Math.PI;
    return [wide*Math.cos(a), middle + half*Math.sin(a)];
  }), opticsSize(72,240));
}
/** A stem with buds of shell. */
function stem(bulk) {
  const steps = opticsSize(259,904);
  return round(Array.from({ length:steps + 1 }, (_, i) => {
    const y = i/steps*33, bud = Math.max(...Array.from({ length:10 }, (_, k) => Math.exp(-(Math.abs((y - 1.6 - 3.35*k)/.62)**2.6))));
    return [.016 + .185*bud, bulk + 2.2 + y];
  }), opticsSize(14,48));
}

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
function fittings(shape, lamp, crown) {
  const alloy = new T.MeshStandardMaterial({ metalness:1, side:T.DoubleSide });
  alloy.onBeforeCompile = shader => {
    shader.uniforms.cabinLight = lamp.lampLight;
    shader.uniforms.crown = crown;
    // The upper brass collar meets one shaft of sunlight between the
    // towers. Use the assembled hull coordinates across all twelve bays.
    const glint = `
      vec3 p = (instanceMatrix*vec4(position,1.)).xyz;
      float hoop = 1.-smoothstep(.27,.34,abs(p.y-${crownHeight}));
      float lit = smoothstep(.50,.99,dot(p.xz,vec2(-.46,.888))/max(.01,length(p.xz)));
      sunlight = crown*hoop*lit*surface.x;
    `;
    const local = engrave('varying vec3 local;\n');
    shader.vertexShader = local + 'attribute vec4 tint, surface; varying vec4 trim, enamel; uniform float crown; varying float sunlight;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntrim = surface; enamel = tint;' + engrave('local=position;') + glint);
    shader.fragmentShader = local + finishFor('bronze') + 'varying vec4 trim, enamel; uniform vec3 cabinLight; varying float sunlight;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        diffuseColor.rgb *= enamel.rgb*(.34+.66*trim.x);
        totalEmissiveRadiance = enamel.rgb*trim.a*(1.1+2.8*cabinLight.r);
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = trim.y;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = trim.z;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + finish('bronze','local','metalnessFactor'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float rim=1.-clamp(dot(normal,geometryViewDir),0.,1.);
        vec3 bounce=mix(cabinLight*vec3(.105,.09,.11),vec3(.27,.53,.73),rim*rim);
        reflectedLight.indirectDiffuse+=enamel.rgb*bounce*trim.x;
        reflectedLight.directSpecular+=vec3(31.,14.,4.)*sunlight;
        reflectedLight.indirectSpecular*=trim.x;`);
  };
  const parts = twelve(shape, alloy);
  parts.castShadow = film.ultra;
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
  copies(machines.root, new T.TubeGeometry(arm, opticsSize(24,96), .034, opticsSize(10,32)), frame, bays.length, (pose, i) => {
    pose.rotation.y = bays[i];
  });
  copies(machines.root, new T.TorusGeometry(weaverScale, .022, opticsSize(10,32), opticsSize(52,160)), frame, bays.length, (pose, i) => {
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
  const profile = about.wall.filter(([y]) => y > about.low + 2)
    .filter((_, i, all) => film.ultra || i % 2 === 0 || i === all.length - 1).map(([y, r]) => [r, y]);
  const metal = grownBronze(lamp), hull = await createHull(round(profile, opticsSize(96,480)), lamp, operator), fire = createFire(about.engines);
  const crown = { value:0 };
  const inside = new T.Mesh(shapes.inside, metal), glow = new T.MeshBasicMaterial({ color:0xffffff }), shell = lantern(nacre({ glow:.02, scale:2.6, envMapIntensity:.25 }));
  inside.receiveShadow = inside.castShadow = true;
  // The player shadows simplified ribs. For the master use the actual lattice.
  const fine = twelve(shapes.frame, metal), light = twelve(shapes.light, metal), shadow = twelve(shapes.light, new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false }));
  const engines = twelve(shapes.engine, metal);
  fine.castShadow = film.ultra;
  light.castShadow = false;
  let trim=shapes.fittings;
  if (film.ultra) {
    const { cabinGills } = await import('./vessel-gills.mjs');
    const covers = cabinGills(trim, about.wall);
    trim = covers.trim;
    root.add(twelve(covers.plates, covers.material));
  }
  root.add(fittings(pressureCase(about.wall), lamp, crown));
  root.add(fine, light, shadow, engines, fittings(trim, lamp, crown), inside, new T.Mesh(stem(about.bulk), glow), ...hull.meshes, fire.mesh);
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

  function update({ seconds, fineness = 2, lamp:bright = 1, fire:power = 0, air = 1, open = 0, close = true, manned:seen = true, glass = 1, crownLight = 0, sea = -1e9, running = 0, clear = 1, drift = 1, sun }) {
    root.updateWorldMatrix(true, false);
    crown.value = crownLight;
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
    if (seen) people?.update(seconds, open, film.ultra || close);
    inside.castShadow = engines.castShadow = fineness > 1;
    fine.visible = fineness > 1;
    light.visible = light.castShadow = !fine.visible;
    shadow.visible = fine.visible && !film.ultra;
  }
  update({ seconds:0 });
  return { root, update, about, crew:people, lamps:[cabin, below], light:lamp };
}

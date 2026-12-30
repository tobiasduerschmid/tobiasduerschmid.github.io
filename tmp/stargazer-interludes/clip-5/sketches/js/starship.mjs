// The ship of the Listeners, from inside: an ocean in a grown skeleton of bronze and glass, and at its end the window with the star they are leaving. Built by tools/models/starship.py.
//
//   const ship = await createStarship({ renderer });
//   scene.add(ship.root);                               metres; the window lies in the plane y = 0, the nose points along +y, up in the picture is +z
//   ship.sees(night);                                   what lies outside, from js/whirl-night.mjs: then the star stands in every lens of the window. Call ship.prepare() in every update before night.paint()
//   ship.update({ seconds, fineness, camera, shines:1 });   a pure function of the moment, after the night has been painted; draws only the pieces that are in the picture. SHINES: 0 while the star is dark
//   ship.about                                          measures: pane, rim, nave, begin, bay, bays, nose
//
// One slice of twelve is stored in the levels 0, 1 and 2; the recording (film.ultra) takes a finest one from starship-master.bin as soon as starship.json says that there is one. Each slice is drawn in the coarsest level whose faults are smaller than a point of the picture.
// Slices share the points of their borders in all levels, so different levels meet without a gap.
import * as T from '/three/three.module.js';
import { answer } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';
import { createGlass } from './starship-glass.mjs';
import { grown, surroundings } from './starship-metal.mjs';

const arrays = { float32:Float32Array, int16:Int16Array, uint16:Uint16Array, uint32:Uint32Array, int8:Int8Array, uint8:Uint8Array }, turn = Math.PI/6;

/** The meshes of a file that tools/models/pack.py has written. */
async function read(name) {
  const [about, bytes] = await Promise.all([answer('/assets/models/' + name + '.json').then(r => r.json()), answer('/assets/models/' + name + '.bin').then(r => r.arrayBuffer())]), shapes = {};
  for (const { name, attributes, index } of about.meshes) {
    const shape = shapes[name] = new T.BufferGeometry(), take = ({ type, offset, count, size = 1 }) => new arrays[type](bytes, offset, count*size);
    for (const [key, part] of Object.entries(attributes)) {
      const whole = part.type !== 'float32', size = key === 'normal' ? 3 : part.size;
      shape.setAttribute(key, size === part.size ? new T.BufferAttribute(take(part), size, whole) : new T.InterleavedBufferAttribute(new T.InterleavedBuffer(take(part), part.size), size, 0, whole));
    }
    shape.setIndex(new T.BufferAttribute(take(index), 1));
    shape.computeBoundingBox();
    shape.computeBoundingSphere();
  }
  return { about, shapes };
}

/** Shapes that only throw shadows. They are there for the lamp, and gone again when the picture is drawn. */
function shadows(shape, places) {
  const mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false }), places.length);
  places.forEach((place, i) => mesh.setMatrixAt(i, place));
  mesh.castShadow = true;
  mesh.userData.solid = false; // duplicate geometry used only for shadow maps
  mesh.frustumCulled = false;
  mesh.onBeforeShadow = () => { mesh.count = places.length; };
  mesh.onBeforeRender = () => { mesh.count = 0; };
  return mesh;
}

/** One kind of slice round the axis, and that LIFTS times along it. LEVELS are its shapes from coarse to fine, FAULTS how many metres each of them may be wrong. */
function slices({ levels, faults, material, lifts = [0] }) {
  const places = lifts.flatMap(y => Array.from({ length:12 }, (_, k) => new T.Matrix4().makeRotationY(-k*turn).setPosition(0, y, 0))), root = new T.Group(), ball = new T.Sphere();
  const meshes = levels.map(shape => { const mesh = new T.InstancedMesh(shape, material, places.length); mesh.frustumCulled = false; mesh.receiveShadow = true; root.add(mesh); return mesh; });
  for (const mesh of meshes) mesh.userData.fixedInstances = true;
  const round = levels.at(-1).boundingSphere, shade = shadows(levels[film.ultra ? Math.min(2, levels.length - 1) : 0], places.filter((_, i) => lifts[Math.floor(i/12)] < 34));
  root.add(shade);
  /** EYE stands in the axes of the ship. FINE: how many points of the picture one metre is wide at a distance of one metre, for each point that a fault may be large. */
  root.userData.show = (sees, eye, fine) => {
    for (const mesh of meshes) mesh.count = 0;
    for (const place of places) {
      if (!sees(ball.copy(round).applyMatrix4(place))) continue;
      const far = Math.max(ball.center.distanceTo(eye) - ball.radius*.75, .3), level = faults.findIndex(fault => fault*fine/far < 1), mesh = meshes[level < 0 ? meshes.length - 1 : Math.min(level, meshes.length - 1)];
      mesh.setMatrixAt(mesh.count++, place);
    }
    for (const mesh of meshes) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
  };
  return root;
}

/** The radius of the glass at a height, as in tools/models/starship_plan.py. */
export const wallOf = ({ rim, nave, begin, bay, bays, nose }) => y => {
  const end = begin + bay*bays;
  return y <= begin ? rim + (nave - rim)*(1 - (1 - Math.max(y, 0)/begin)**2.2) : y <= end ? nave : nave*Math.sqrt(Math.max(1 - ((y - end)/(nose - end))**2.1, 0));
};

export async function createStarship({ renderer }) {
  const [{ about, shapes }, metal] = await Promise.all([read('starship'), grown()]), master = film.ultra && about.master ? await read('starship-master') : null, root = new T.Group(), size = new T.Vector2(), eye = new T.Vector3(), view = new T.Matrix4(), frustum = new T.Frustum();
  const glass = createGlass({ renderer, about, wall:wallOf(about) }), levels = name => [0, 1, 2].map(level => shapes[name + level]).concat(master?.shapes[name + 'master'] ?? []);
  metal.material.envMap = surroundings(renderer, glass.uniforms.toStar.value);
  const parts = ['window', 'root', 'bay'].map(name => slices({ levels:levels(name), faults:about.errors[name], material:metal.material, ...name === 'bay' && { lifts:Array.from({ length:about.bays }, (_, i) => i*about.bay) } }));
  root.add(...parts, glass.root);

  function update({ fineness = 2, camera, shines = 1 }) {
    root.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    metal.stands(root, camera);
    glass.update({ camera, ship:root, shines });
    metal.material.envMapIntensity = .12 + .88*shines;
    metal.uniforms.starLight.value.setRGB(3.2, 2.24, 1.15).multiplyScalar(shines);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(view.copy(root.matrixWorld).invert());
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrixWorld));
    const fine = renderer.getDrawingBufferSize(size).y/2*camera.projectionMatrix.elements[5]/(film.ultra ? .35 : [1.6, .9, .5][fineness]);
    for (const part of parts) part.userData.show(ball => frustum.intersectsSphere(ball), eye, fine);
  }
  return { root, update, about, metal, glass, parts, sees:glass.sees, prepare() { root.updateWorldMatrix(true, false); glass.paint(root); } };
}

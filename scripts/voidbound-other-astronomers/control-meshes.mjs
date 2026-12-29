// Translate the film's compact, scene-specific formats into the same indexed
// meshes as pack.py. Use the film's own readers so that rig and LOD data agree.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileRoot } from '../../js/voidbound/other-astronomers/file-root.mjs';

if (!process.argv[2]) throw Error('Usage: node control-meshes.mjs CACHE_DIRECTORY');
const control = resolve(process.argv[2], 'control');
await mkdir(control, { recursive:true });

globalThis.fetch = async input => {
  const url = new URL(input);
  if (!url.href.startsWith(fileRoot+'models/') || !/^[a-z0-9-]+\.(bin|json)$/.test(url.href.slice(fileRoot.length+7))) {
    throw Error('Only local model files can be decoded');
  }
  return new Response(await readFile(url));
};

async function writeFamily(name, { about = {}, ...parts }) {
  const buffers = [], meshes = [];
  let offset = 0;
  function write(values) {
    const bytes = Buffer.from(values.buffer,values.byteOffset,values.byteLength);
    const aligned = (4 - bytes.length % 4) % 4;
    const part = { type:values.constructor.name.toLowerCase().replace('array',''), offset };
    buffers.push(bytes,Buffer.alloc(aligned));
    offset += bytes.length + aligned;
    return part;
  }

  for (const [key, shape] of Object.entries(parts)) {
    const attributes = {};
    for (const [field, data] of Object.entries(shape.attributes)) {
      const point = field === 'position' || field === 'normal';
      const size = point ? 3 : data.itemSize, count = data.count;
      // The pod and the hull store xyz in padded signed, normalized vectors.
      // Attribute getters also decode octahedral normals unpacked by reef-store.
      const values = point ? new Float32Array(count*3) : data.array;
      if (point) {
        for (let i = 0; i < count; i++) {
          values[3*i] = data.getX(i);
          values[3*i+1] = data.getY(i);
          values[3*i+2] = data.getZ(i);
        }
      }
      if (values.length !== count*size || count !== shape.attributes.position.count) throw Error([name,key,field,'has the wrong number of components'].join(' '));
      attributes[field] = { ...write(values), size, count, normalized:!point && data.normalized };
    }
    const index = { ...write(shape.index.array), count:shape.index.count };
    meshes.push({ name:key, attributes, index, grades:shape.userData.grades });
  }

  const prefix = join(control,name);
  await writeFile(prefix+'.bin',Buffer.concat(buffers));
  await writeFile(prefix+'.json',JSON.stringify({ source:about, meshes }));
  console.log(name, meshes.length, 'meshes,', meshes.reduce((n,m) => n+m.index.count/3,0), 'triangles');
}

const { squeezedModel } = await import('../../js/voidbound/other-astronomers/ship-file.mjs');
const { lanternShapes } = await import('../../js/voidbound/other-astronomers/lantern-model.mjs');
const { shapes } = await import('../../js/voidbound/other-astronomers/reef-store.mjs');
const { terrainMeshes } = await import('../../js/voidbound/other-astronomers/reef-ground.mjs');
const { ground } = await import('../../js/voidbound/other-astronomers/detector-ground.mjs');
const { shell } = await import('../../js/voidbound/other-astronomers/weaver.mjs');

// The companion Blender scene shows the same hands at the midpoint of a
// stroke. Use the film's solver for every phalanx, including the half turns.
async function recordingPose() {
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { Object3D, Vector3 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const model = async name => JSON.parse(await readFile(new URL(fileRoot+'models/'+name+'.json'), 'utf8'));
  const { handle:{ x_center, depth, radius } } = await model('recording-camera');
  const { bones } = await model('builder');
  const limbs = arms(bones), operator = new Object3D(), scale = 1.18;
  const pitch = -.61, reach = .226;
  const wrist = new Vector3((x_center+radius+.020)/scale,-.185,-.920);
  operator.scale.setScalar(scale);
  operator.rotation.x = pitch;
  operator.position.set(0,0,depth+reach).sub(wrist.clone().setX(0).applyQuaternion(operator.quaternion).multiplyScalar(scale));
  operator.updateMatrix();
  limbs.pose(0, {}, {}, { wrist, pitch, offset:wrist.x-x_center/scale, depth:reach/scale, radius:radius/scale });
  return { at:operator.matrix.toArray(), joints:limbs.matrices.map(m => m.toArray()) };
}

for (const name of ['ship','ship-pod']) {
  const { about, parts } = await squeezedModel(name,name === 'ship' ? ['marks','lamps'] : []);
  await writeFamily(name,{ about, ...parts });
}
for (const [part, models] of Object.entries(await lanternShapes(async () => {}))) {
  await writeFamily('lantern-'+part,models);
}
// Only fixed structures belong in the sand's light bake. Share the film's
// placement solver so every tilt, turn and scale agrees down to the ground.
const { cityParts } = await import('../../js/voidbound/other-astronomers/city.mjs');
const { Matrix4 } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
const city = await shapes('reef-city');
const { old, foot, stem } = cityParts(city.about);
const terrain = await terrainMeshes();
terrain.about.foundations = { walls:[new Matrix4().toArray()] };
for (const [part, copies] of Object.entries({old,foot,stem})) {
  terrain.about.foundations[part+'-2'] = copies.map(copy => copy.matrix.toArray());
}
await writeFamily('reef-city',city);
await writeFamily('reef-ground',terrain);
for (const name of ['reef-road','reef-life']) await writeFamily(name,await shapes(name));
for (const name of ['deep-ceiling','deep-wall']) {
  const { about, shape } = await ground(name);
  await writeFamily(name,{ about, shape });
}
await writeFamily('solar-weaver',{ shell:await shell() });
await writeFile(join(control,'..','operator-pose.json'), JSON.stringify(await recordingPose()));

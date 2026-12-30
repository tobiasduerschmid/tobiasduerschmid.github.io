// The hall with a check: which builders near the lens cut through each other, also those that a batch draws in one go (js/film-people.mjs).
//   curl … /still?page=/lab/overlaps-hall.html?script=…&from=229.5&to=235&step=.5&at=229.5        one line `SCAN {…}` in `said`
//   &crowd=7001,7995   the numbers of those in a batch who are looked at (from, to). &least=4   millimetres that count
globalThis.everybody = [];
const T = await import('/three/three.module.js'), batches = [];
const query = new URLSearchParams(location.search), least = Number(query.get('least') ?? 4)/1000;
const [first, last] = (query.get('crowd') ?? '7001,7995').split(',').map(Number);
// Every batch passes through here when its places are written. That is where we meet it.
const write = T.InstancedMesh.prototype.setMatrixAt;
T.InstancedMesh.prototype.setMatrixAt = function(i, matrix) { if (i === 0 && this.geometry.attributes.mindOf && !batches.includes(this)) batches.push(this); return write.call(this, i, matrix); };
await import('/lab/clip5-player.mjs');
const { reader } = await import('/js/pair-overlaps.mjs'), { shape } = await import('/js/pair-builder.mjs');
while (!window.live) await new Promise(next => setTimeout(next, 50));
const read = reader({ coarse:shape.near1 }), draw = window.live.still;
const onStage = part => { for (; part; part = part.parent) if (!part.visible) return false; return true; };
const reach = 2.3, middle = (matrix, out = new T.Vector3()) => out.set(0, 0, .75).applyMatrix4(matrix), sizeOf = matrix => new T.Vector3().setFromMatrixScale(matrix).x;

/** Somebody of a batch in the form in which reader() takes a single one. */
const known = new Map();
function member(batch, i) {
  const key = batch.uuid + i;
  if (!known.has(key)) {
    const geometry = new T.InstancedBufferGeometry();
    geometry.setIndex(batch.geometry.index);
    geometry.instanceCount = 1;
    for (const [name, attribute] of Object.entries(batch.geometry.attributes)) geometry.setAttribute(name, attribute.isInstancedBufferAttribute ? new T.InstancedBufferAttribute(new Float32Array(attribute.itemSize), attribute.itemSize) : attribute);
    const mesh = new T.Mesh(geometry, { defines:{ USE_INSTANCING:1 }, userData:{ rides:true }, onBeforeCompile:batch.customDepthMaterial.onBeforeCompile });
    mesh.updateWorldMatrix = () => {};
    known.set(key, { mesh, root:{ traverse() {} }, own:new T.Matrix4() });
  }
  const one = known.get(key);
  for (const [name, attribute] of Object.entries(batch.geometry.attributes)) if (attribute.isInstancedBufferAttribute) {
    const mine = one.mesh.geometry.attributes[name];
    mine.array.set(attribute.array.subarray(i*attribute.itemSize, (i + 1)*attribute.itemSize)); mine.needsUpdate = true;
  }
  batch.getMatrixAt(i, one.own);
  one.mesh.matrixWorld.multiplyMatrices(batch.matrixWorld, one.own);
  return one;
}
function present(before) {
  const all = everybody.filter(one => onStage(one.root) && before.get(one) !== one.skin.moving.swim.value.x).map(one => ({ one, name:String(one.self.body.w), matrix:one.root.matrixWorld, single:true }));
  for (const batch of batches) {
    if (!onStage(batch) || before.get(batch) === batch.geometry.attributes.swimOf.array[0]) continue;
    batch.updateWorldMatrix(true, false);
    const { bodyOf } = batch.geometry.attributes;
    for (let i = 0; i < batch.count; i++) {
      const number = bodyOf.getW(i);
      if (number < first || number > last) continue;
      const one = member(batch, i);
      if (sizeOf(one.mesh.matrixWorld) > .3) all.push({ one, name:'crowd ' + number, matrix:one.mesh.matrixWorld });
    }
  }
  return all.map(who => ({ ...who, at:middle(who.matrix), wide:reach*sizeOf(who.matrix) })).filter(({ wide }) => wide > .5);
}
/** Everything at a second: [who and who, parts, millimetres, place]. */
async function check(seconds) {
  const before = new Map([...everybody.map(one => [one, one.skin.moving.swim.value.x]), ...batches.map(batch => [batch, batch.geometry.attributes.swimOf.array[0]])]);
  await draw(seconds + .021); await draw(seconds);
  const here = present(before), found = [];
  for (const [i, a] of here.entries()) for (const b of here.slice(0, i)) if (a.at.distanceTo(b.at) < a.wide + b.wide)
    for (const { parts, depth, at } of read.between(a.one, b.one, least).slice(0, 2)) found.push([b.name + ' and ' + a.name, parts, Math.round(1000*depth), at]);
  return { t:seconds, beings:here.length, found };
}
const from = Number(query.get('from')), to = Number(query.get('to') ?? from), step = Number(query.get('step') ?? .5);
let done;
window.live.still = async () => {
  if (done) return;
  done = true;
  const all = [];
  // Once before, so that everybody has been met.
  await draw(from + .3);
  for (let t = from; t <= to + 1e-6; t += step) all.push(await check(Number(t.toFixed(3))));
  console.warn('SCAN ' + JSON.stringify({ seen:all.length, beings:all.map(({ beings }) => beings).join(' ') }));
  for (const { t, found } of all) for (const cut of found) console.warn('CUT ' + JSON.stringify([t, ...cut]));
};

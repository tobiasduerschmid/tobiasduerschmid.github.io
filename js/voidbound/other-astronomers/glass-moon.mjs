// A film in the archive: one of the builders, in a clear skin full of water, before a stone of the library that is being cut on the grey moon. It runs while Sophia says "And even video."
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { ease, sequence } from './sea.mjs';
import { view } from './set.mjs';
import { createSuited } from './suit.mjs';

const toStar = new T.Vector3(-.86, .30, .42).normalize();

/** Grey dust with craters of every size. The small ones are far more than the large. */
function moonGround() {
  const random = sequence(88), craters = Array.from({ length:260 }, () => { const r = .22+3.6*random()**5; return [(random()-.5)*70, -36+random()*46, r]; }), shape = new T.PlaneGeometry(90, 90, 200, 200).rotateX(-Math.PI/2).translate(0, 0, -22), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i);
    let y = .16*Math.sin(x*.31+1)*Math.cos(z*.23)+.05*Math.sin(x*1.3+z*.7)+3.6*ease(26, 62, -z)*(.6+.4*Math.sin(x*.12+2));
    for (const [a, b, r] of craters) { const d = Math.hypot(x-a, z-b)/r; if (d < 1.7) y += r*(d < 1 ? .20*(d*d-1)+.055 : .055*Math.exp(-(d-1)*(d-1)*14)); }
    at.setY(i, y);
  }
  shape.computeVertexNormals();
  return shape;
}

const lot = (x, y, z) => { const v = Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453; return v-Math.floor(v); };
/** Soft noise from -1 to 1, in several sizes one over the other: broken rock. */
function broken(x, y, z) {
  let sum = 0, strong = .55;
  for (let k = 0; k < 5; k++) {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), [u, v, w] = [x-i, y-j, z-l].map(t => t*t*(3-2*t));
    let value = 0;
    for (let c = 0; c < 8; c++) { const a = c&1, b = c>>1&1, d = c>>2; value += lot(i+a, j+b, l+d)*(a ? u : 1-u)*(b ? v : 1-v)*(d ? w : 1-w); }
    // Sharp ridges between flat faces, as stone breaks.
    sum += strong*(1-2*Math.abs(2*value-1)); strong *= .52; x *= 2.07; y *= 2.03; z *= 2.11;
  }
  return sum;
}
/** The stone: straight where it has been cut, rough where it still belongs to the rock. */
function stoneOf(material) {
  const shape = new T.BoxGeometry(5.2, 11, 2.2, 64, 120, 28), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), rough = 1-ease(-3.72, -3.60, y), out = rough*(.34+.30*broken(x*.9, y*.9, z*.9)), r = Math.hypot(x/2.6, z/1.1);
    at.setXYZ(i, x*(1+out/2.6/Math.max(r, .4)), y, z*(1+out/1.1/Math.max(r, .4)));
  }
  shape.computeVertexNormals();
  return new T.Mesh(shape, material);
}

export async function createMoon({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 300), target = new T.WebGLRenderTarget(1280, 720, { type:T.HalfFloatType, samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const [suited, grain] = await Promise.all([createSuited({ seed:5, star:{ way:toStar.clone(), wide:.4, colour:new T.Color(3.4, 2.5, 1.5) } }), picture('glass-metal')]);
  scene.background = new T.Color(.0003, .0004, .0006);
  const dust = new T.MeshStandardMaterial({ color:0x6d6a68, roughness:1, bumpMap:grain, bumpScale:.6 }), ground = new T.Mesh(moonGround(), dust), stone = stoneOf(new T.MeshStandardMaterial({ color:0x4c4a4b, roughness:.9, bumpMap:grain, bumpScale:.5 }));
  dust.bumpMap.repeat.set(40, 40);
  stone.position.set(3.5, 4.2, -2.6);
  stone.rotation.y = -.34;
  const sun = new T.DirectionalLight(new T.Color(1, .78, .50), 3.6);
  sun.position.copy(toStar).multiplyScalar(24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left:-11, right:11, top:12, bottom:-6, near:1, far:60 });
  sun.shadow.bias = -.0006;
  for (const thing of [ground, stone]) thing.castShadow = thing.receiveShadow = true;
  // The great ringed planet stands over the ridge and lights the night side a little.
  const planet = new T.Mesh(new T.SphereGeometry(26, 96, 64), new T.MeshStandardMaterial({ color:0x9d7f58, roughness:1 })), ring = new T.Mesh(new T.RingGeometry(34, 58, 160, 1), new T.MeshBasicMaterial({ color:new T.Color(.40, .30, .19), side:T.DoubleSide, transparent:true, opacity:.55 }));
  planet.position.set(-46, 44, -190);
  ring.position.copy(planet.position);
  ring.rotation.set(-1.32, -.36, 0, 'ZYX');
  // Where the wire goes through the stone it glows, and the dust falls straight, because there is no air.
  const cut = new T.Mesh(new T.BoxGeometry(6.5, .022, .022), new T.MeshBasicMaterial({ color:new T.Color(14, 7, 2.2) })), heat = new T.PointLight(0xff9a4a, 9, 6, 2), random = sequence(4), many = 900, falling = new T.BufferGeometry(), starts = Float32Array.from({ length:many*3 }, () => random());
  falling.setAttribute('position', new T.BufferAttribute(new Float32Array(many*3), 3));
  const grains = new T.Points(falling, new T.PointsMaterial({ color:new T.Color(1.6, 1.1, .7), size:.028, transparent:true, opacity:.8, depthWrite:false }));
  grains.frustumCulled = false;
  const works = new T.Group();
  works.position.copy(stone.position);
  works.rotation.copy(stone.rotation);
  works.add(cut, heat, grains);
  // The wire is stretched between two slender posts that go down with it.
  for (const side of [-1, 1]) { const post = new T.Mesh(new T.CylinderGeometry(.035, .055, 9, 20), new T.MeshStandardMaterial({ color:0x7a5230, metalness:1, roughness:.35 })); post.position.set(side*3.25, 0, 1.16); post.castShadow = true; works.add(post); }
  suited.root.scale.setScalar(1.25);
  suited.mesh.castShadow = true;
  scene.add(ground, stone, sun, planet, ring, works, suited.root, new T.HemisphereLight(0x3f6cb0, 0x3a3c4c, .30));

  /** Draws the film as it is NOW, in seconds after its beginning, as large as the computer can (FINE). */
  let drawn;
  function draw(now, fine = 2) {
    // An old film may have fewer pictures in a second, where the computer is small.
    const seconds = fine < 2 ? Math.floor(now*[15, 24][fine])/[15, 24][fine] : now;
    if (drawn === seconds) return;
    drawn = seconds;
    const wide = [640, 960, 1280][fine];
    if (target.width !== wide) { target.dispose(); target.samples = fine ? 4 : 0; target.setSize(wide, wide*9/16); }
    const level = .55-.05*seconds, before = renderer.getRenderTarget(), at = falling.attributes.position;
    cut.position.set(0, level, 1.16);
    heat.position.set(0, level, 1.6);
    for (let i = 0; i < many; i++) { const [a, b, c] = starts.subarray(3*i, 3*i+3), t = (seconds+3+b*2.4)%2.4; at.setXYZ(i, (a-.5)*5.2+(c-.5)*.3*t, level-.5*1.6*t*t, 1.15+.05*c+.26*c*t); }
    at.needsUpdate = true;
    view(camera, [-1.9+.10*seconds, 1.75, 6.2-.12*seconds], [.75, 2.45, -1.4]);
    camera.updateMatrixWorld();
    suited.root.position.set(-.55+.10*seconds, 2.25+.06*Math.sin(seconds*.9), .55);
    suited.root.rotation.set(.62, -.72-.10*seconds, .16, 'YXZ');
    suited.move(20+seconds, { look:.55, left:.35, right:.95, spread:.9, energy:.12 });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
  }
  return { texture:target.texture, scene, camera, draw, dispose:() => target.dispose() };
}

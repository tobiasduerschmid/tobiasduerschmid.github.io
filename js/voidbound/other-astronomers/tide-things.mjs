// What lies and grows on the sand: worn stones, a few shells, tufts of grass that bend with the water. Every one of them has dug its own small hollow.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import { model } from './assets.mjs';
import { nacre, sand } from './materials.mjs';
import { patched } from './reef-surface.mjs';
import { sequence } from './sea.mjs';
import { swellsAt } from './tide-bed.mjs';

// Kind, x, z, size, how far it is turned, how it leans.
const lying = [
  ['stone-0', -.22,.74,.050, .4,.10], ['stone-1', -.13,.66,.021, 2.1,.2], ['stone-2', .42,.22,.085, 1.2,-.08], ['whorl', .02,.98,.046, 2.5,.12],
  ['stone-1', 1.12,-.62,.070, .2,.1], ['ribbed', -1.02,-.55,.085, 3.7,.22], ['stone-0', -1.75,-1.62,.11, 1.9,.06], ['stone-2', 1.65,.55,.060, 2.7,.1],
];
// x, z and height of a tuft.
const growing = [
  [2.55,-3.6,.30], [2.86,-3.35,.20], [-3.3,-2.9,.34], [-3.02,-3.25,.22], [-2.2,-6.4,.36],
  [5.2,-6.1,.4], [.7,-7.4,.33], [-5.8,-5.2,.4], [3.4,-9.5,.42], [-3.9,-10.4,.4],
  [4.9,-6.25,.28], [5.5,-5.9,.21], [6.1,-6.2,.48], [6.5,-6.35,.25], [4.2,-3.8,.32],
  [7.7,-2.7,.59], [7.2,-2.9,.33], [8.1,-2.75,.44], [.44,-7.28,.24], [.94,-7.08,.21],
];

/** x, z and radius of everything that digs itself into the bed. */
export const hollows = lying.map(([kind, x, z, size]) => [x, z, size*(kind === 'whorl' ? .32 : .42)]);

// The stones are granite: what the sand is made of.
function lay(scene, shapes) {
  const materials = { stone:sand({ scale:.35, color:new T.Color(.62,.60,.60) }), shell:nacre({ scale:.10, side:T.DoubleSide, color:0xf2dfc4 }) };
  for (const [kind, x, z, size, turn, lean] of lying) {
    const mesh = new T.Mesh(shapes[kind], materials[kind.startsWith('stone') ? 'stone' : 'shell']);
    mesh.position.set(x, size*(kind.startsWith('stone') ? .13 : kind === 'whorl' ? .10 : -.02) + swellsAt(x, z), z);
    mesh.rotation.set(lean, turn, lean*.6, 'YXZ');
    mesh.scale.setScalar(size);
    scene.add(mesh);
  }
}

function grass(scene, seconds) {
  const random = sequence(909), points = [], own = [], index = [];
  const edges = film.ultra ? [-1,-.14,0,.14,1] : [-1,1], step = edges.length;
  // At the far bank the tufts are narrow enough for fewer blades.
  for (const [x, z, tall] of growing) {
    const far = Math.hypot(x,z) > 6, blades = far ? 28 : 46, rows = opticsSize(far ? 6 : 9, far ? 18 : 32);
    for (let b = 0; b < blades; b++) {
      const a = random()*2*Math.PI, r = tall*.17*Math.sqrt(random()), high = tall*(.45 + .55*random()), wide = .0030 + .0030*random(), turn = a + random() - .5, out = .1 + .5*random(), lot = random();
      for (let i = 0; i <= rows; i++) for (const side of edges) {
        const t = i/rows, w = side*wide*(1 - t**3)*(.6 + .4*Math.min(1, t*5)), away = r + out*high*t*t*.8;
        // A folded cross section and the darker rib that holds it open.
        const rib=wide*(1-t*t)*(.12*(1-side*side)+(side===0 ? .12 : 0));
        const k=points.length/3;
        points.push(x + Math.cos(a)*(away+rib) - Math.sin(turn)*w, swellsAt(x, z) - .02 + high*(t - .22*out*t*t), z + Math.sin(a)*(away+rib) + Math.cos(turn)*w);
        own.push(t, lot, high, side);
        if (i && side<1) index.push(k-step,k-step+1,k,k-step+1,k+1,k);
      }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setAttribute('blade', new T.Float32BufferAttribute(own, 4));
  shape.setIndex(index);
  shape.computeVertexNormals();
  const uniforms = { swing:seconds }, declared = 'attribute vec4 blade; uniform float swing;\n';
  // The foot follows the water at once, the tip later.
  const bends = `{ float late=blade.x*1.1+.35*blade.y; vec2 push=vec2(sin(1.30900*swing-late),.25*sin(.8*swing+blade.y*6.)); float h=blade.x*blade.x*blade.z;
    transformed.xz+=push*h*.55; transformed.y-=dot(push,push)*h*.16; }`;
  const material = patched(new T.MeshStandardMaterial({ roughness:.6, side:T.DoubleSide }), 'tide grass', {
    uniforms, declare:'varying vec4 leaf;\n', vertexDeclare:declared, vertex:{ begin_vertex:bends + 'leaf=blade;' },
    fragment:{
      color_fragment:'diffuseColor.rgb=mix(vec3(.012,.050,.026),mix(vec3(.058,.18,.087),vec3(.33,.21,.045),leaf.y),leaf.x)*(.7+.6*fract(leaf.y*17.));'
        + engrave('diffuseColor.rgb*=1.-.28*(1.-smoothstep(.02,.18+fwidth(leaf.w),abs(leaf.w)));'),
      lights_fragment_begin:`
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.2,1.05,.4)*(.12+.5*pow(max(dot(-geometryViewDir,directLight.direction),0.),2.));
        #endif` },
  });
  const tufts = new T.Mesh(shape, material);
  tufts.customDepthMaterial = patched(new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking, side:T.DoubleSide }), 'tide grass depth', { uniforms, vertexDeclare:declared, vertex:{ begin_vertex:bends } });
  scene.add(tufts);
}

export async function createThings(scene) {
  const seconds = { value:0 };
  lay(scene, await model('tide-things'));
  grass(scene, seconds);
  return now => { seconds.value = now; };
}

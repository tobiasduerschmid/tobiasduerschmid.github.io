// Inside the first plate. What is a hair's breadth in the glass becomes a street: pages of writing and drawings hang behind each other, then photographs, and the last one is the first picture of the next shot.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { filmCurve } from './lens.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { track } from './glass-track.mjs';
import { ease, sequence } from './sea.mjs';

const mm = .001, pale = [.36, .66, 1.0], gold = [1.0, .66, .30];
/** Where the camera goes in: in the round map of the great drawing. */
export const entry = [-.031, .013];
/** The height of an ordinary photograph. */
const unit = .45*mm;
/** While it dives the camera sees wider. */
export const angle = 46;
const last = { z:-6.0*mm, from:.5*unit/Math.tan(angle*Math.PI/360) };

/** The six large photographs on the way: the middle of each in units from the way, its depth in millimetres, its height in units. */
const large = [
  { name:'glass-flame', at:[1.10, .04], z:.9, high:1.62 },
  { name:'glass-house', at:[-1.38, .14], z:-.15, high:1.18 },
  { name:'glass-strings', at:[1.36, -.10], z:-1.15, high:1.18 },
  { name:'glass-children', at:[-1.32, -.05], z:-2.15, high:1.12 },
  { name:'moving', at:[.98, .10], z:-3.25, high:1.40 },
];
export const photographs = large.map(({ name }) => name).filter(name => name !== 'moving');

/** Way of the camera in the glass. It keeps so far from the edge of each photograph that this leaves the picture before the camera passes it: units aside and up, then millimetres of depth, then the distance that is sharp, in millimetres. */
export const wayInside = track([
  [22.95, 0, 0, 13, 9], [23.25, 0, 0, 8.7, 3.0], [24.1, .14, .05, 5.1, 1.7], [24.85, .22, .04, 2.85, 1.75], [25.55, -.10, .03, 2.10, 1.30], [26.02, -.66, .02, .85, 1.15], [26.5, .04, .02, -.25, 1.05], [27.0, -.04, .02, -1.40, 1.05],
  [27.65, .02, .04, -2.12, 1.15], [28.18, -.34, .04, -2.62, 1.0], [28.44, -.64, .03, -3.25, 1.3], [28.70, -.34, .02, -4.05, 1.4], [29.15, 0, 0, (last.z+last.from)/mm, last.from/mm],
]);

const photoVertex = `varying vec2 at; varying float bright; varying float far; attribute vec4 piece; void main(){
  at=piece.xy+uv*piece.z; bright=piece.w; vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); far=-p.z; gl_Position=projectionMatrix*p; }`;
/** The pictures have been developed once already, so they are taken back into light here. Only the moving one still is light (RAW). */
const photoFragment = `varying vec2 at; varying float bright; varying float far; uniform sampler2D photo; uniform float light,depth,raw; ${filmCurve}
  void main(){ vec3 c=texture2D(photo,at).rgb; gl_FragColor=vec4((raw > .5 ? c : undeveloped(c))*light*bright*exp(-far*depth),1.); }`;
const print = photo => new T.ShaderMaterial({ vertexShader:photoVertex, fragmentShader:photoFragment, side:T.DoubleSide, uniforms:{ photo:{ value:photo }, light:{ value:0 }, depth:{ value:0 }, raw:{ value:0 } } });

/** Many prints of one picture. Each PLACE has its middle, its height, the piece of the picture that it shows, and how bright it is. */
function prints(photo, places) {
  const shape = new T.PlaneGeometry(16/9, 1), mesh = new T.InstancedMesh(shape, print(photo), places.length), pose = new T.Object3D();
  shape.setAttribute('piece', new T.InstancedBufferAttribute(new Float32Array(places.flatMap(({ piece = [0, 0, 1], bright = 1 }) => [...piece, bright])), 4));
  places.forEach(({ at, high, turn = 0 }, i) => {
    pose.position.set(...at);
    pose.rotation.y = turn;
    pose.scale.setScalar(high);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}
const inGlass = ([x, y], z) => [entry[0]+x*unit, entry[1]+y*unit, z];

/** The wall of small photographs at the end of the way, and some that hang beside it. SHEET holds sixteen of them, four by four; no two neighbours show the same. */
function hundreds(sheet) {
  const random = sequence(77), places = [], add = (i, at, z, high) => {
    // Each shows a piece of its picture, a little away from the border to the next one on the sheet.
    const zoom = .55+.42*random(), k = i%16;
    places.push({ at:inGlass(at, z), high:high*unit, piece:[(k%4+.01+(.98-zoom)*random())/4, (Math.floor(k/4)+.01+(.98-zoom)*random())/4, zoom/4], bright:.45+.55*random() });
  };
  for (let row = -6; row <= 6; row++) for (let column = -8; column <= 8; column++) if (row || column) add(column+17+5*(row+7), [column*1.90, row*1.10], last.z-(.02+.5*random())*mm, 1);
  for (let i = 0; i < 90; i++) {
    const a = i*2.39996, r = 3.1+3.4*random();
    add(i*3, [r*1.5*Math.cos(a), r*.8*Math.sin(a)], (1.2-6.4*i/90)*mm, .8+.5*random());
  }
  return prints(sheet, places);
}

/** Leaves out whole pieces of a page, so that one sees through it to the next, as between houses. */
function scattered(signs, seed) {
  const kept = [], cell = .9*mm, chance = (x, y) => { const v = Math.sin(x*127.1+y*311.7+seed*74.7)*43758.5453; return v-Math.floor(v); };
  for (let i = 0; i < signs.length; i += 4) if (chance(Math.floor(signs[i]/cell/1.6), Math.floor(signs[i+1]/cell)) < .46) kept.push(...signs.subarray(i, i+4));
  return new Float32Array(kept);
}

/** Pages and drawings that the camera flies through. In front of the photographs they leave the way free. */
function streets(plate, leaves) {
  const wide = 5.4*mm, high = 3.2*mm, [x, y] = entry, aisle = [x-2.5*unit, y-1.35*unit, x+2.5*unit, y+1.35*unit], made = [], frame = [x-wide, y-high, x+wide, y+high];
  for (let i = 0; i < 10; i++) made.push(plate.write(scattered(pageOfSigns(200+i, frame, (.25+.05*(i%3))*mm, i > 6 ? [aisle] : []), i), (7.6-.70*i)*mm, { ink:i%4 === 2 ? gold : pale, speck:3.2e-6, twinkle:.8 }));
  for (let i = 0; i < 5; i++) made.push(plate.write(scattered(pageOfSigns(300+i, frame, .27*mm, [aisle]), 20+i), (.4-1.2*i)*mm, { ink:pale, speck:3.2e-6, twinkle:.8 }));
  const spots = [[.75, .30, 6.9, .85], [-1.15, -.25, 6.1, .8], [1.25, -.35, 5.2, .75], [-.95, .55, 4.4, .8], [1.35, .55, 3.5, .8], [-1.25, -.35, 2.8, .7]];
  leaves.forEach((leaf, i) => {
    const [a, b, z, size] = spots[i], sheet = plate.draw(leaf, { metre:size*mm/25000, strong:1/8000, ink:gold.map(v => 2.2*v), speck:3.4e-6, twinkle:.4, offset:new T.Vector3(x+a*mm, y+b*mm, z*mm) });
    made.push(sheet);
  });
  return made;
}

/**
 * Everything inside. PLATE is written in and stands at PLACE, WORLD gets the photographs. PHOTOS are the large pictures by name, SMALL the sheet of small ones, MOVING the one that is a film already, and NEXT the first picture of the following shot in each of the three finenesses.
 */
export function createDive({ plate, place, world, leaves, photos, small, moving, next }) {
  const writing = streets(plate, leaves), root = new T.Group();
  const shown = large.map(({ name, at, z, high }) => prints(name === 'moving' ? moving : photos[name], [{ at:inGlass(at, z*mm), high:high*unit, turn:at[0] > 0 ? -.10 : .10 }]));
  shown[4].material.uniforms.raw.value = 1;
  const wall = hundreds(small), final = prints(next[2], [{ at:inGlass([0, 0], last.z), high:unit }]);
  root.add(...shown, wall, final);
  root.applyMatrix4(place);
  world.add(root);
  /** What the dive looks like at a TIME of the film. */
  return (time, fineness) => {
    final.material.uniforms.photo.value = next[fineness];
    const inside = ease(22.7, 23.2, time), pictures = ease(24.2, 25.0, time), alone = 1-ease(28.4, 29.05, time);
    root.visible = time > 23;
    for (const sheet of writing) {
      sheet.visible = time > 22.6;
      sheet.material.uniforms.flood.value.setScalar(.30*inside*alone);
      sheet.material.uniforms.murk.value = 330;
    }
    for (const one of shown) one.material.uniforms.light.value = pictures;
    wall.material.uniforms.light.value = pictures*alone*.8;
    wall.material.uniforms.depth.value = 150;
    wall.visible = alone > .02;
    final.material.uniforms.light.value = pictures*(.55+.45*ease(28.2, 29.05, time));
    // The last picture has been through the lens before. When it fills the frame, the lens must leave it as it is.
    return ease(28.4, 29.1, time);
  };
}

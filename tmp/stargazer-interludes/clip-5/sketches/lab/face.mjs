// Heads of the builders beside each other, to judge the face of js/pair-face.mjs.
//   ?set=turn       one grown one and one child from four sides: from behind as the film mostly sees them, from the side, from the front, from below
//   ?set=acting     eight times the same child, each with another feeling (&grown for a grown one)
//   ?set=one        one child alone (&from=side, &grown, &feel=wonder), for consecutive pictures of a blink and a glance
//                   &turns: from worry to joy, seconds 1 to 2.2
//                   &face={"joy":1,"tilt":.4} gives any face at all
//   ?set=film       one feeling (&feel=worry) from three sides, front three-quarter, side, behind and above; &shown turns the face to the camera as the scenes do; &wide=150: pixels a head is wide at 1920
//   ?set=spin       one head (&grown, &feel or &face) turned by &angle degrees under a hard light from the side, to find creases
//   ?set=stroke     one swimming hard with its ears folded back, from behind and above (&grown, &kind)
//   ?set=eyes       the three friends with their golden eyes, as children and grown up, and six others
//   ?set=hand       the hands, open
//   ?set=far        a school of twelve on the coarse meshes
//   &look=0.35      how far the new look goes; &kind=architects lays the colours of a group on the skin
import * as T from '/three/three.module.js';
import { lens } from '/js/lens.mjs';
import { arriving, look } from '/js/pair-face.mjs';
import { shape } from '/js/pair-builder.mjs';
import { swimmer } from '/js/film-swimmers.mjs';
import { company } from '/js/film-school.mjs';

const query = new URLSearchParams(location.search), set = query.get('set') ?? 'turn', kind = query.get('kind') ?? undefined;
const film = lens(document.getElementById('film')), scene = new T.Scene(), camera = new T.PerspectiveCamera(12, 16/9, .1, 100);
scene.background = new T.Color(.004, .010, .028);
scene.userData.look = { warmth:0, vignette:.3, shade:1, reach:.4, haze:0, lampHaze:0, bloom:.35, grain:.6, exposure:1 };
scene.add(new T.HemisphereLight(new T.Color(.30, .55, 1), new T.Color(.06, .07, .12), 1.6));
const key = new T.DirectionalLight(new T.Color(1, .72, .42), 2.2), rim = new T.DirectionalLight(new T.Color(.35, .75, 1), 2.6);
key.position.set(-3, -1.6, 5); rim.position.set(4, 5, -4);
scene.add(key, rim);

// Which way the nose and the back point while the camera looks along -Z.
// SWIMMING and RISING are how the film sees them most: their backs to us, the nose to one side or up.
const from = { swimming:[[1, .35, -.15], [.1, .25, 1]], rising:[[-.5, 1, -.1], [.1, .1, 1]], behind:[[.25, 1, 0], [0, 0, 1]], side:[[-1, .25, .10], [.1, 1, .25]], front:[[-.42, -.22, 1], [.05, 1, .30]], ahead:[[-.13, -.10, 1], [0, 1, .16]], below:[[-.3, .95, .45], [.1, .45, -1]], quarter:[[-.30, -.10, 1], [.05, 1, .22]] };
const lampAt = one => new T.Vector3(-1, -.7, .9).add(one.root.position);
/** What a stranger should be able to name. */
export const feelings = {
  rest:() => ({ still:true }),
  blink:() => ({ still:true, blink:.5 }),
  aside:one => ({ still:true, lookAt:one.root.position.clone().add(new T.Vector3(4, 0, 3.2)), head:false }),
  lamp:one => ({ still:true, lookAt:lampAt(one), tilt:.12 }),
  wonder:() => ({ still:true, wonder:1 }),
  joy:() => ({ still:true, joy:1 }),
  happy:() => ({ still:true, joy:1, wonder:.5, excite:1 }),
  love:one => ({ still:true, love:1, lookAt:lampAt(one), weight:.7 }),
  sorrow:() => ({ still:true, sorrow:1 }),
  worry:() => ({ still:true, worry:1 }),
  doubt:() => ({ still:true, doubt:1 }),
  fear:() => ({ still:true, fear:1 }),
};
/** From worry to joy and through a mixture of both, between seconds 1 and 2.2. */
const turning = t => { const k = T.MathUtils.smoothstep(t, 1, 1.55), full = T.MathUtils.smoothstep(t, 1.4, 2.1); return { worry:.9*(1 - T.MathUtils.smoothstep(t, 1.15, 1.8)), wonder:.6*k*(1 - full) + .2*full, joy:.45*k + .5*full, excite:.6*full, love:.2*full }; };
const people = [];
async function person(child, view, at, face, size = 1, number = child ? 5 : 8) {
  const [nose, back] = from[view], one = await swimmer(scene, { number, child, kind, at, nose, back, size, posture:{ energy:.15, left:.1, right:.1 }, ...!child && { scattered:1.4 } });
  // The head, not the breast, stands in the middle of its place.
  one.root.position.add(new T.Vector3(0, 0, .80*size).applyQuaternion(one.root.quaternion));
  one.root.updateMatrix();
  people.push({ one, face });
}
let high = 2;
const chosen = query.has('face') ? () => ({ still:true, ...JSON.parse(query.get('face')) }) : feelings[query.get('feel') ?? 'rest'];
if (set === 'spin') {
  const a = Number(query.get('angle') ?? 0)*Math.PI/180;
  high = .62; key.color.set(0xffffff); key.intensity = 6; key.position.set(-5, 1.2, .6); rim.intensity = 0; scene.children.find(one => one.isHemisphereLight).intensity = .5;
  from.spin = [[Math.sin(a), 0, Math.cos(a)], [0, 1, .12]];
  await person(query.has('grown') ? 0 : 1, 'spin', [0, 0, 0], chosen, query.has('grown') ? 1 : .8);
}
if (set === 'turn') for (const [row, child] of [[0, 1], [1, 0]]) for (const [i, view] of ['behind', 'side', 'front', 'below'].entries()) await person(child, view, [(i - 1.5)*.98, .48 - .98*row, 0], () => ({}));
if (set === 'acting') for (const [i, name] of ['rest', 'aside', 'wonder', 'happy', 'love', 'sorrow', 'worry', 'doubt'].entries()) await person(query.has('grown') ? 0 : 1, query.get('from') ?? 'quarter', [(i % 4 - 1.5)*.98, i < 4 ? .48 : -.50, 0], feelings[name]);
if (set === 'eyes') for (const [i, [number, young]] of [[3, 1], [8, 1], [14, 1], [21, 1], [5, 1], [3, 0], [8, 0], [14, 0], [7, 0], [33, 0], [12, 0], [40, 0]].entries()) await person(young, 'ahead', [i < 5 ? (i - 2)*.70 : (i - 8)*.50, i < 5 ? .50 : -.42, 0], () => ({ still:true }), i < 5 ? .74 : .78, number);
if (set === 'one') { high = 1; await person(query.has('grown') ? 0 : 1, query.get('from') ?? 'quarter', [0, 0, 0], query.has('turns') ? (one, seconds) => arriving(turning, seconds) : query.has('face') ? () => JSON.parse(query.get('face')) : query.has('feel') ? feelings[query.get('feel')] : () => ({})); }
if (set === 'film') {
  // A head is about .42 of half a wing span wide on a child and .30 on a grown one.
  const grown = query.has('grown'), wide = Number(query.get('wide') ?? 150), size = 1, long = grown ? .30 : .42;
  high = long*1080/wide;
  const apart = high*16/9/3, sides = query.has('shown') ? ['swimming', 'rising', 'behind'] : ['quarter', 'side', 'behind'];
  for (const [i, view] of sides.entries()) await person(grown ? 0 : 1, view, [(i - 1)*apart, 0, 0], one => ({ ...(query.has('face') ? chosen() : feelings[query.get('feel') ?? 'joy'](one)), ...query.has('shown') && { toward:camera } }), size);
}
if (set === 'stroke') { high = 1.5; from.stroke = [[.15, .80, -.45], [0, .55, 1]]; await person(query.has('grown') ? 0 : 1, 'stroke', [0, .25, 0], () => ({ still:true, ears:-.5, turn:.5, tilt:.3 }), .9); }
if (set === 'hand') { high = .62; await person(query.has('grown') ? 0 : 1, query.get('from') ?? 'below', [0, .30, 0], () => ({})); }
if (set === 'far') company(scene, kind ?? 'listeners', Array.from({ length:12 }, (_, i) => new T.Matrix4().makeRotationX(Math.PI/2).premultiply(new T.Matrix4().makeTranslation((i % 6 - 2.5)*.62, i < 6 ? .45 : -.5, 0)).scale(new T.Vector3(.28, .28, .28))), { level:Number(query.get('level') ?? 0), energy:.5 });

camera.position.set(0, 0, high/2/Math.tan(6*Math.PI/180));
const project = { scene, camera, update({ seconds }) {
  for (const { one, face } of people) { one.swim(seconds, set === 'hand' ? { energy:.1, left:.45, right:.45, spread:1, palm:1 }  : set === 'stroke' ? { energy:1, left:.3, right:.3 } : { energy:.15, left:.1, right:.1 }); one.face(face(one, seconds)); }
} };
window.live = { async still(time) { film.project(project, { name:'face', time, seconds:time, progress:0, duration:60, beats:[] }, 1); } };
await window.live.still(Number(query.get('at')) || 0);
document.title += ' · look ' + look + ' · ' + shape.near2.index.count/3;
window.ready = true;

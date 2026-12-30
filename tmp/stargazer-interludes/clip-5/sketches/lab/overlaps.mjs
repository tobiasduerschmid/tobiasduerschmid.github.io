// Takes one being through its strokes, feelings, bearings of the head and gestures, and says where its parts cut through each other. For tools/overlaps.test.mjs.
//   ?who=child or grown, &kind=architects, listeners, skeptics or none      &window: with what the three friends wear at the window      &full: every pose at every moment of the stroke
// The result is one line of the console, OVERLAPS {…}: the page has no other way to answer the picture server.
import * as T from '/three/three.module.js';
import { swimmer } from '/js/film-swimmers.mjs';
import { reader } from '/js/pair-overlaps.mjs';
import { ROUND } from '/js/pair-stroke.mjs';

const query = new URLSearchParams(location.search), child = query.get('who') === 'child', kind = query.get('kind') ?? 'none', scene = new T.Scene();
const one = await swimmer(scene, { number:child ? 5 : 8, child:+child, kind:kind === 'none' || query.has('window') ? undefined : kind, at:[0, 0, 0], nose:[0, 0, -1], back:[0, 1, 0], size:1, level:1 });
one.mesh.geometry = (await import('/js/pair-builder.mjs')).shape.near1;
if (query.has('window')) (await import('/js/film-window-actors.mjs')).identify(one, { ...{ architects:{ number:3 }, listeners:{ number:8 }, skeptics:{ number:14 } }[kind], kind, size:1 }).choose(1);
const read = reader();

const faces = {
  rest:{}, wonder:{ wonder:1 }, joy:{ joy:1, excite:1 }, glad:{ joy:.6, love:.5 }, love:{ love:1 }, sorrow:{ sorrow:1 }, worry:{ worry:.8 }, fear:{ fear:.8 }, doubt:{ doubt:1 }, 'ears back':{ ears:-1 }, 'ears up':{ ears:1 },
  'left over':{ tilt:1.1 }, 'right over':{ tilt:-1.1 }, turned:{ turn:.9 }, 'turned back':{ turn:-.9 }, up:{ lift:.8 }, down:{ lift:-.5 }, 'over and up':{ tilt:1, lift:.6, joy:.6 }, 'turned and worried':{ turn:-.8, tilt:-.5, worry:.8 },
};
const poses = { swims:{ energy:1 }, glides:{ energy:.25, left:.2, right:.2 }, reaches:{ energy:.5, left:1, right:1 }, 'one hand up':{ energy:.5, right:.55 }, curve:{ energy:.8, bank:.8 }, watches:{ energy:.3, look:.7 }, cradles:{ energy:.4, cradle:{ left:.5, right:-.5 } } };
const found = {}; let tried = 0;
function look(pose, face, t) {
  one.swim(t, poses[pose]); one.face({ still:true, posture:1, ...faces[face] }); one.root.updateWorldMatrix(true, true); tried++;
  for (const { parts, depth, at } of read.within(one, .002)) if (depth > (found[parts]?.depth ?? 0)) found[parts] = { depth:+depth.toFixed(4), at, pose, face, t:+t.toFixed(2), times:(found[parts]?.times ?? 0) + 1 }; else found[parts].times++;
}
const moments = query.has('full') ? 24 : 6;
let k = 0;
for (const pose of Object.keys(poses)) for (const face of Object.keys(faces)) for (let i = 0; i < moments; i++) if (query.has('full') || (k++ % 2 === 0) || pose === 'swims') look(pose, face, (i + .37*(k % 3)/3)*ROUND/moments);
console.warn('OVERLAPS ' + JSON.stringify({ tried, found }));
window.live = { async still() {} };
window.ready = true;

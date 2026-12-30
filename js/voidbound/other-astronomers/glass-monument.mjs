// A civic hall sculpted like a pair of unfurling fins. Its two vaulted
// galleries share a plinth, with a luminous pearl suspended between them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bronze, nacre } from './materials.mjs';
import { balconyLights } from './gathering-light.mjs';
import { nightCity } from './gathering-city.mjs';

const tau = 2*Math.PI;
const path = points => new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));

// The two rails run from the public entrance up to a common, fine tip.
// The transverse ribs and bronze trim follow the same doubly curved shell.
function gallery(add, inner, outer, skin, trim, lights) {
  const surface = (u,v,raise=0) => {
    const a = inner.getPoint(u), b = outer.getPoint(u), width = a.distanceTo(b);
    const p = a.lerp(b,v);
    p.z += width*(.38*Math.sin(v*Math.PI) + -.009*Math.cos(v*12*tau)) + raise;
    return p;
  };
  const across = 120, along = 160;
  const shell = new T.PlaneGeometry(1,1,across,along);
  const positions = shell.attributes.position;
  for (let i=0; i<positions.count; ++i) {
    const p = surface(Math.floor(i/(across+1))/along, (i%(across+1))/across);
    positions.setXYZ(i,p.x,p.y,p.z);
  }
  shell.computeVertexNormals();
  add(shell,skin);
  function rib(along, radius, material, steps) {
    const curve = new T.CatmullRomCurve3(Array.from({length:steps+1},(_,i) => along(i/steps)));
    add(new T.TubeGeometry(curve,steps,radius,8),material);
  }
  for (let i=0; i<=12; ++i) {
    const edge = i===0 || i===12;
    rib(t=>surface(t,i/12,.016),edge ? .105 : .035,trim,160);
    if (edge) rib(t=>surface(t,i/12,.11),.032,lights,160);
    if (i===12) break;
    // In each bay a pair of bronze vines encloses a line of slender leaves.
    for (const side of [-1,1]) {
      rib(t=>surface(t,(i+.5+side*.47*Math.sin(8*Math.PI*t))/12,.039),.015,trim,224);
    }
  }
  for (let i=0; i<8; ++i) {
    rib(t=>surface((i+.18*Math.sin(t*Math.PI))/8,t,.035),.036,trim,120);
  }
}

export async function monument(scene) {
  const banks = balconyLights(), city = nightCity(banks, { harbour:true });
  await city.ready;
  city.group.visible = banks.visible = true;
  scene.add(city.group,banks);
  const trim = bronze({wear:1.35}), lamps = nacre({glow:1.58});
  const shell = glow => nacre({ glow, side:T.DoubleSide, scale:3 });
  const blue = nacre({ side:T.DoubleSide, color:0x157383, emissive:0x0bafc5, glow:.26, scale:3 });
  function add(shape, material, at=[0,0,0]) {
    const mesh = new T.Mesh(shape,material);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  gallery(add,
    path([[-1,1,3],[-4.5,5.6,2],[-5.4,11,-.3],[-1,15.8,-2.5],[5.8,16,-3],[10,13.2,-2]]),
    path([[-8,1,.2],[-10.6,7,-2.2],[-8.8,15,-4],[-2.2,19.4,-4.8],[5.5,18,-4],[10,13.2,-2]]),
    shell(.16),trim,lamps);
  gallery(add,
    path([[1,1,4],[6.6,5,3.2],[7.3,9,1.3],[4.7,12.6,-.4],[.1,12.5,-.1],[-2,10.7,1]]),
    path([[8,1,.2],[11,5.7,-2],[10,11.6,-3],[5,15,-2.7],[-.4,13.8,-1.2],[-2,10.7,1]]),
    blue,trim,lamps);
  // A sweep of smaller wings carries the promenades out over the plaza.
  for (const side of [-1,1]) {
    gallery(add,
      path([[side*3,1,6],[side*8,2.4,5],[side*13,3.4,4],[side*18,6.3,1]]),
      path([[side*6,3,1],[side*9,4.4,2],[side*13,4.7,1],[side*18,6.3,1]]),
      side>0 ? shell(.11) : blue,trim,lamps);
  }
  // The plaza bells outward from the tower. The pierced colonnade lets
  // visitors enter from below and gives the great wings a sense of scale.
  const floor = new T.LatheGeometry([[0,1.34],[8.5,1.34],[8.9,1.27],[9.1,1.18],
    [8.92,1.05],[8.28,.75],[7.74,.34],[7.18,-.44],[6.91,-1.18],[6.82,-2.72],
    [7.15,-2.92],[7.42,-3.2],[6.46,-3.6],[4.84,-6.5],[3.8,-14]].map(p=>new T.Vector2(...p)),192);
  add(floor,trim);
  for (const [r,y] of [[8.94,1.24],[8.75,.98],[7.91,.42],[7.06,-.94],[7.31,-3]]) {
    add(new T.TorusGeometry(r,.052,10,192),lamps,[0,y,0]).rotation.x=Math.PI/2;
  }
  const window = shell(.46);
  for (let i=0; i<48; ++i) {
    const a=i*tau/48;
    const pane = add(new T.SphereGeometry(1,16,16),i%3 ? window : blue,
      [6.86*Math.sin(a),-1.88,6.86*Math.cos(a)]);
    pane.scale.set(.32,.83,.18);
    pane.rotation.y = a;
    const post = path([[0,-3.3,7.42],[0,-1.3,7.34],[0,.26,8.23],[0,1.16,9.13]]);
    add(new T.TubeGeometry(post,40,.064,8),trim).rotation.y = a+Math.PI/48;
  }
  const centre = [1,8.25,.5];
  const pearl = nacre({color:0x348fb9, emissive:0x22dfee, glow:.18, scale:1.6});
  add(new T.SphereGeometry(1.52,80,64),pearl,centre);
  // A pendant hangs from the underside of the smaller arch.
  add(new T.CylinderGeometry(.085,.14,1.75,24),trim,[1,11.98,.5]);
  for (const side of [-1,1]) {
    for (let i=0;i<8;i++) {
      const curve = Array.from({length:65},(_,j)=>{
        const t = j/64, r = 2.04*Math.sin(Math.PI*t), a = i*tau/8+side*1.64*(t-.5);
        return new T.Vector3(r*Math.cos(a),3.08*Math.cos(Math.PI*t),r*Math.sin(a));
      });
      add(new T.TubeGeometry(new T.CatmullRomCurve3(curve),64,.034,8),trim,centre);
    }
    for (let i=0;i<3;i++) {
      const collar = add(new T.TorusGeometry(.13+i*.19,.051,12,64),i===1?lamps:trim,
        [1,centre[1]+side*(3.08-i*.051),.5]);
      collar.rotation.x = Math.PI/2;
    }
  }
  return centre;
}

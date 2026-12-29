// "So they went every way": round the star hundreds of ships open golden fans and leave in all directions. Then along one fan and down its lines to the ship. The star is the middle, its shell has the radius 100.
import * as T from '/three/three.module.js';
import { grownTo, risingShell } from '/js/building-shell.mjs';
import { ease, fanMaterial, fanShape, halo, lots, mix, v3, way } from './draft-kit.mjs';

const R = 100, night = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(2.2)).elements;
export async function createSails({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 16/9, .1, 4000), shell = await risingShell({ renderer }), lot = lots(9), many = 420;
  scene.add(shell.sheet);
  const fans = new T.InstancedMesh(fanShape(), fanMaterial({ lit:1.5 }), many), hulls = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color:new T.Color(3, 2.2, 1.2) }), many), pose = new T.Object3D(), axis = v3(0, 0, 1);
  fans.frustumCulled = hulls.frustumCulled = false;
  scene.add(fans, hulls);
  const ways = Array.from({ length:many }, (_, i) => { const y = 1 - 2*(i + .5)/many, a = i*2.399963 + .7*lot(), r = Math.sqrt(1 - y*y); return { way:v3(r*Math.cos(a), y + .12*(lot() - .5), r*Math.sin(a)).normalize(), late:2.4*lot(), fast:7 + 13*lot(), size:6.5 + 6.5*lot()**2, roll:6.28*lot() }; });
  // The ship we fly beside, and where we see it.
  const leader = ways.filter(({ way:out, fast }) => fast > 10 && fast < 15 && Math.abs(out.y) < .35).sort((a, b) => b.way.x*.5 + b.way.z - a.way.x*.5 - a.way.z)[0]; leader.size = 12;
  const turn = new T.Quaternion(), spin = new T.Quaternion();
  function fleet(s) {
    ways.forEach(({ way:out, late, fast, size, roll }, i) => {
      const t = Math.max(0, s - late*.5), breath = .8*Math.sin(late*9)*ease(-2.6, 0, s), far = 104 + breath*(t ? 0 : 1) + fast*t + .9*t*t, opens = ease(.1, 1.9, t);
      turn.setFromUnitVectors(axis, out); spin.setFromAxisAngle(axis, roll);
      pose.quaternion.copy(turn).multiply(spin); pose.position.copy(out).multiplyScalar(far + size*1.1); pose.scale.set(size*mix(.12, 1, opens), size*mix(.5, 1, opens), 1); pose.updateMatrix(); fans.setMatrixAt(i, pose.matrix);
      pose.position.copy(out).multiplyScalar(far); pose.scale.setScalar(.42); pose.updateMatrix(); hulls.setMatrixAt(i, pose.matrix);
    });
    fans.instanceMatrix.needsUpdate = hulls.instanceMatrix.needsUpdate = true;
  }
  // One ship from near by: its fan, the lines, and the glass hull with the warm water in it.
  const near = new T.Group(), sail = new T.Mesh(fanShape(), fanMaterial({ lit:1.35, clear:.90 })), hull = new T.Mesh(new T.CapsuleGeometry(1.5, 6.5, 8, 24).rotateX(Math.PI/2), new T.MeshBasicMaterial({ color:new T.Color(.10, .26, .42), transparent:true, opacity:.5, depthWrite:false }));
  sail.scale.set(27, 27, 1); sail.position.set(0, -11, 38);
  const rings = Array.from({ length:7 }, (_, i) => { const ring = new T.Mesh(new T.TorusGeometry(1.54, .07, 6, 40), new T.MeshBasicMaterial({ color:new T.Color(1.5, .85, .25) })); ring.position.z = -3.6 + 1.2*i; return ring; }), warm = halo(new T.Color(1.6, .85, .3), 7), ends = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI*i/16; ends.push(0, 0, 4.4, 26*Math.cos(a), -11 + 26*Math.sin(a), 38); }
  const lines = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(ends, 3)), new T.LineBasicMaterial({ color:new T.Color(1.6, 1.1, .5) }));
  near.add(sail, hull, ...rings, warm, lines); near.position.set(0, 60, 520); scene.add(near);
  scene.userData.look = { warmth:0, vignette:.3, shade:0, haze:0, lampHaze:0, bloom:.45, grain:.6 };

  // The frame of the window through which one sees it count: two, three, five.
  const bars = new T.Group(), frame = new T.MeshBasicMaterial({ color:0x020305, depthTest:false }); for (const [w, h, x, y] of [[.5, 2, -.99, 0], [.5, 2, .99, 0], [2, .3, 0, .59], [2, .3, 0, -.56], [.022, 2, -.27, 0], [.022, 2, .27, 0]]) { const bar = new T.Mesh(new T.PlaneGeometry(w, h), frame); bar.position.set(x, y, -1.35); bar.renderOrder = 95; bars.add(bar); } camera.add(bars); scene.add(camera);
  const beats = [1.0, 1.8, 3.6, 4.4, 5.2, 7.0, 7.8, 8.6, 9.4, 10.2, 12.0, 12.8, 13.6, 14.4, 15.2, 16.0, 16.8], count = s => beats.reduce((sum, at) => sum + ease(at - .16, at, s)*(1 - ease(at + .16, at + .42, s)), 0);
  const right = v3(), up = v3(), ahead = v3();
  function update({ view, seconds:s, duration, time, cues }) {
    const among = view === 'among', wide = view === 'every way' || among, since = cues?.launch !== undefined ? time - cues.launch : s, gaps = view === 'gaps', counts = view === 'counting';
    fans.visible = hulls.visible = wide; near.visible = !wide && !gaps && !counts; bars.visible = counts;
    if (wide) {
      if (among) {
        // We leave with them: the sails overtake us on all sides, and the star stays behind.
        const { way:out, late, fast } = leader, t = Math.max(0, since - late*.5), r = 104 + fast*t + .9*t*t, across = v3(0, 1, 0).cross(out).normalize(), over = out.clone().cross(across), u = ease(0, duration, s);
        camera.position.copy(out).multiplyScalar(r + mix(30, 21, u)).addScaledVector(across, mix(-26, 15, u)).addScaledVector(over, mix(5, 9, u)); camera.up.copy(over).addScaledVector(across, .16); camera.lookAt(out.clone().multiplyScalar(r*.90).addScaledVector(across, mix(2, -6, u)).addScaledVector(over, 3)); camera.fov = 52;
      } else {
        const far = way([0, 186], [Math.max(.1, s - since), 174], [s - since + 2.2, 215], [duration + .4, 330])(s)[0]; camera.position.set(.34*far, .20*far, .92*far); camera.up.set(.12, 1, 0); camera.lookAt(-10*ease(-1, 2, since), 0, 0); camera.fov = 48;
      }
      fleet(since);
    } else if (counts) {
      camera.position.set(210 + 2*s, 40, 330 - 3*s); camera.up.set(.1, 1, 0); camera.lookAt(0, 6, 0); camera.fov = 40;
    } else if (gaps) {
      // Sixty years ago: the last gaps in the shell.
      camera.position.set(150 - 5*s, 52 - 3*s, 262 - 9*s); camera.up.set(.08, 1, 0); camera.lookAt(0, -4, 0); camera.fov = 46;
    } else {
      const [x, y, z, a, b, c] = way([0, 30, 74, 566, 4, 62, 548], [.45*duration, 13, 70, 556, -2, 60, 528], [duration + .6, 3.4, 61.6, 530.5, 0, 59.8, 519])(s);
      camera.position.set(x, y, z); camera.up.set(0, 1, 0); camera.lookAt(a, b, c); camera.fov = 44;
      sail.rotation.y = .03*Math.sin(s*.8);
    }
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(); camera.userData.aperture = 0;
    camera.matrixWorld.extractBasis(right, up, ahead); ahead.negate();
    shell.paint(3 + s, { eye:camera.position.toArray().map(v => v/R), look:[right, up, ahead].map(axis => axis.toArray()), focal:800/(Math.tan(camera.fov*Math.PI/360)*16/9), sky:night, calm:.94, hems:1.12, starGain:.72, grain:1.2, vignette:0, exposure:1.05, corona:.25, halo:.35, glowing:.095, ribs:1.12, ember:.37, seams:.21, shut:counts ? .95*count(s) : 0, ...gaps ? grownTo(.80, [-.45, -.25, -.9]) : {} });
  }
  return { scene, camera, update, dispose() { shell.dispose(); } };
}

// The proposal shows the entire measured spectrum on the left. The field for the new universe stays empty.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { glassLight, layHand } from './glass-hand.mjs';
import { globe } from './glass-metal.mjs';
import { roomSeenInTime, shadowOf } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { peakGroups } from './peak-groups.mjs';
import { stand, track } from './glass-track.mjs';
import { ease, sequence } from './sea.mjs';

const size = { wide:1.04, high:.58, thick:.045 }, field = { x:.255, y:.015, half:.205 }, gold = [1, .50, .13], pale = [.34, .62, 1];
/** Where the plate stands in the room, and the lamp that lights it: low at the left, a little before it. */
const at = [.4, -1.15, 1.1], lamp = [-.62, -1.60, 2.02];

const cloud = numbers => new T.InstancedBufferAttribute(new Float32Array(numbers), 4);
/** The peaks as the great glass shows them, small: many points under a curve, and brighter ones along it. */
function rows() {
  const random = sequence(31), out = [];
  const span = field.half*1.8, step = span/peakGroups.length;
  const pitch = span/Math.max(...peakGroups), high = step*.72;
  peakGroups.forEach((many, row) => {
    const foot = field.y+((peakGroups.length-1)/2-row)*step-high/2;
    for (let peak = 0; peak < many; peak++) {
      const x = -field.x+(peak-(many-1)/2)*pitch;
      for (let i = 0; i < 410; i++) {
        const f = 2*random()-1, top = Math.exp(-7*f*f), on = random() < .62, up = on ? top : top*random();
        out.push(x+f*pitch/2+(random()-.5)*.0009, foot+high*up+(random()-.5)*.0011, .004+(random()-.5)*(on ? .003 : .010), on ? 1 : .45);
      }
    }
  });
  return cloud(out);
}
/** A fine double line round each of the two places, with a mark at each twelfth. */
function frames() {
  const out = [], { x, y, half } = field;
  for (const middle of [-x, x]) for (const [r, step, strong] of [[half, .0011, .8], [half+.006, .0016, .4]]) for (let t = -r; t <= r; t += step) for (const [a, b] of [[t, r], [t, -r], [r, t], [-r, t]]) out.push(middle+a, y+b, .002, strong);
  for (const middle of [-x, x]) for (let i = 0; i <= 12; i++) for (let k = 0; k < 9; k++) out.push(middle-half+2*half*i/12, y-half-.008-k*.0009, .002, .8);
  return cloud(out);
}
/** What is in the clearest glass all the same: points without a meaning, at every depth. */
function specks() {
  const random = sequence(5), out = [];
  for (let i = 0; i < 5200; i++) out.push((random()-.5)*(size.wide-.02), (random()-.5)*(size.high-.02), (random()-.5)*(size.thick-.004), .10+random()**9*4);
  return cloud(out);
}

const way = track([
  [0, -.62, .20, 1.62, -.02, -.02, 0, 34, 11, 0], [.30, -.12, .13, 1.40, .06, -.01, 0, 34, 11, 0], [.58, .20, .06, 1.02, .19, .008, 0, 34, 10, 0],
  // As the hand lifts, pull focus from the inscription to just inside the front face.
  [.86, field.x, field.y, .36, field.x, field.y, .019, 34, 30, 0], [1, field.x, field.y, .285, field.x, field.y, .019, 34, 42, 0],
]);
/** Where the palm is over the plate, and how open the hand. It comes from the right, rests, and draws back before the camera is there. */
// Lift the wrist before curling the six fingers on the way back out.
const reach = track([
  [.08, 1.10, -.20, .34, .25], [.30, .54, -.03, .20, 1], [.40, .437, -.006, .138, 1],
  [.58, .432, -.004, .138, 1], [.68, .75, -.06, .255, 1], [.80, 1.20, -.14, .33, .4],
]);

export async function question({ renderer, room, world, panes, sparks, camera, lens, grown, glass, touched, bronze, swimmer, ahead }) {
  const desk = new T.Group(), place = new T.Matrix4().makeRotationX(-.06).setPosition(...at);
  desk.applyMatrix4(place);
  const foot = new T.Mesh(grown.stand, bronze);
  foot.castShadow = foot.receiveShadow = true;
  desk.add(foot);
  const light = new T.SpotLight(0xffb070, 10, 5, .72, .8, 2);
  light.position.set(...lamp);
  light.target.position.set(...at);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -.0005;
  const back = new T.PointLight(0x63ccff, 13.4, 3, 2);
  back.position.set(at[0]+.75, at[1]+.62, at[2]-.35);
  // The one lamp of this picture: low at the left behind the plate. It draws the edge of the glass, and later that of the hand.
  const near = new T.PointLight(0xffa04c, 1.5, 4, 2), shine = globe(0xffa552, 15, .04);
  near.position.set(at[0]-.80, at[1]-.20, at[2]-.42);
  shine.position.copy(near.position);
  desk.updateMatrixWorld();
  world.add(near, shine, desk, light, light.target, back);
  const around = await roomSeenInTime(renderer, world, at);
  const shape = glass.clean.clone().scale(size.wide/.3, size.high/.3, size.thick/.018), plate = createPlate({ lens, shape, touched, around:around.texture, size }), shadow = shadowOf(swimmer.root, lamp, at, 34);
  plate.shadeBy(shadow);
  panes.add(plate.pane);
  sparks.add(plate.sparks);
  const drawn = [plate.draw(rows(), { ink:gold, speck:.00055, twinkle:.35 }), plate.draw(frames(), { ink:pale, speck:.00035, twinkle:.2 }), plate.draw(specks(), { ink:[.8, .95, .9], speck:.00022, twinkle:.9 })];
  const words = plate.write(pageOfSigns(400, [-.49, -.272, .49, -.215], .0135), 0, { ink:pale, speck:.0003 }), look = plate.look;
  // A shallow reflective layer under the right field brings the operator
  // into view between the fingers. Its optical power is in inverse metres.
  look.fields.value.set(field.x, field.y, field.half, 2.65);
  look.rim.value.setRGB(2.05, 1.17, .38);
  look.lampLight.value.setRGB(.020, .012, .006);
  look.lampFrom.value.set(...lamp).applyMatrix4(place.clone().invert());
  drawn[0].material.uniforms.flood.value.setScalar(.75);
  drawn[1].material.uniforms.flood.value.setScalar(.49);
  words.material.uniforms.flood.value.setScalar(.36);
  const warm = new T.Color(1, .55, .2).multiplyScalar(.35), dim = new T.Color(.002, .005, .006), water = new T.Color();
  let shown = false;
  ahead.push(renderer => { if (shown) shadow.draw(renderer); });
  const palm = new T.Vector3();
  glassLight(swimmer, place, size, .80);

  function update({ progress, time }) {
    // Towards the end only the glass is left: the room behind it sinks into the dark.
    room.illuminate(warm, dim, water.setRGB(.006, .053, .126).multiplyScalar(1-.93*ease(.45, .84, progress)));
    const left = 1-.93*ease(.60, .90, progress);
    // In the end a trace of deep blue is all that hangs in the empty field.
    look.fieldLight.value.setRGB(.12*left+.012*(1-left), .22*left+.06*(1-left), .31*left+.18*(1-left));
    look.mist.value.setRGB(.030, .034, .026).multiplyScalar(left);
    drawn[2].material.uniforms.lampGlow.value.setScalar(.50+.98*ease(.62, .92, progress));
    stand(camera, way(progress), place);
    plate.stand(place, camera);
    const [x, y, z, open] = reach(progress), { root } = swimmer;
    // The warm lamp favours the palm as the fingertips come to rest.
    // Leave the unmarked half of the plate in cold light as they withdraw.
    const touch = 1-ease(.143,.27,z);
    light.intensity = 10+3.8*touch;
    back.intensity = 13.4-1.1*touch;
    // Edge light meets the fingertips and drains away with them. Only the
    // existing engraving catches it, leaving the proposed measurement blank.
    const reachLight = touch*left;
    drawn[1].material.uniforms.flood.value.setRGB(.49, .49+.42*reachLight, .49+.94*reachLight);
    drawn[0].material.uniforms.flood.value.setRGB(.75+.44*reachLight, .75+.19*reachLight, .75);
    root.visible = progress > .06 && progress < .82;
    palm.set(x, y, z).applyMatrix4(place);
    layHand(root, 'right', palm, [-1, 0, 0], [0, 0, 1]);
    swimmer.swim(time*.6, { energy:.12, glide:.6, left:0, right:open, spread:.72*open, palm:.15 });
    root.updateMatrixWorld(true);
    // How much of the room is still to be seen.
    return .7*(1-.93*ease(.45, .84, progress));
  }
  // The room behind the page goes dark, but the operator remains lit on
  // our side. Measure the gap to the front face in the plate's own frame.
  function reflection() {
    const gap = look.eye.value.z-size.thick/2;
    // The wide view and the hand's entrance are clear. Inside .96 m
    // reveal the operator and tighten the view around both grips.
    const near = 1-ease(.26, .96, gap);
    return { strength:(.52+.33*near)*near, span:2.54-.96*near, catchlight:ease(.65, 1, near) };
  }
  const parts = [desk, light, back, near, shine, plate.pane, plate.sparks];
  return { update, reflection, show(on) { shown = on; for (const part of parts) part.visible = on; }, dispose() { around.dispose(); shadow.dispose(); } };
}

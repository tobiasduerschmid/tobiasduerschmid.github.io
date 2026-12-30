// The gesture from the carving, in light. The larger swimmer
// banks back towards the smaller. They pause, then the two rise together.
// The poses use the builders' own stroke, bone hierarchy and proportions.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from '../other-astronomers/assets.mjs';
import { arms } from '../other-astronomers/builder-arms.mjs';
import { strokeTable } from '../other-astronomers/builder-stroke.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { swimmerBodies } from './archive-echo-heads.mjs';
import { echoForms, meetingLight, sparkShape } from './archive-echo-light.mjs';
import { trailingSpine } from './archive-echo-tail.mjs';
import { there } from './archive-staging.mjs';
import { smoothly } from './glass-curves.mjs';
import { herBay, inBay, swimmerSeconds } from './glass-scenes.mjs';
import { contact, larger, smaller, strokeTime, swimmingAt } from './glass-swimmers.mjs';

// Chart the turn by headings, rather than sighting along the path.
// At the pause the eyes and hands arrive a whole beat before the tail.
// Yaw, rise and roll in degrees, then the bend of the tail.
const swims = smoothly([
  [0, 32, 21, -34, .18],
  [1.47, 30, 36, -48, .04],
  [2.50, 32, 38, -63, -.22],
  [3.45, 57, 20, -73, -.63],
  [4.30, 126, -14, -104, -.74],
  [5.32, 166, -43, -116, -.26],
  [6.23, 164, -53, -103, .18],
  [7.20, 232, -16, -59, -.72],
  [8.18, 312, 10, -4, -.49],
  [9.24, 354, 31, 36, -.12],
  [11.23, 382, 38, 52, .19],
]);
const follows = smoothly([
  [0, -25, 40, 84, .30],
  [2.56, -11, 52, 104, -.14],
  [4.84, -16, 49, 75, -.16],
  [6.26, -22, 53, 72, -.11],
  [7.42, -43, 34, 88, .57],
  [8.95, -17, 24, 51, -.20],
  [11.23, 17, 37, 41, .11],
]);

function forward([yaw, rise]) {
  const angle = yaw*Math.PI/180, pitch = rise*Math.PI/180;
  return there(inBay(herBay, [Math.sin(angle)*Math.cos(pitch), Math.sin(pitch), Math.cos(angle)*Math.cos(pitch)]));
}

function swimmer(body, sparks, { young, bones, scale }) {
  const limbs = arms(bones), rootUp = new T.Vector3(0, 1, 0), look = new T.Matrix4();
  const path = young ? smaller : larger, at = t => there(inBay(herBay, path(t)));
  const heading = young ? follows : swims;
  const tail = trailingSpine(t => forward(heading(strokeTime(t))), young);
  const hue = young ? new T.Color(1,.72,.34) : new T.Color(1,.52,.14);
  const uniforms = {
    bonesOf:{ value:limbs.matrices }, strokes:{ value:strokeTable() }, spine:{ value:tail.directions },
    swim:{ value:new T.Vector4() }, nicks:{ value:new T.Vector4() }, laid:{ value:new T.Vector2() },
    build:{ value:young ? new T.Vector4(1.18,.80,1.07,1.08) : new T.Vector4(1,1,1,1) },
    hue:{ value:hue.clone() }, passage:{ value:0 }, gathered:{ value:0 }, faded:{ value:0 },
    scaleOf:{ value:scale }, pixels:{ value:1 },
  };
  const cloud = sparkShape(body, sparks), forms = echoForms(body, cloud, uniforms), { root } = forms;
  root.scale.setScalar(scale);
  return {
    ...forms,
    live(seconds, t, pixels) {
      const arrival = young ? 2.41 : -.11, away = young ? 11.1 : 10.88;
      const strength = soft(t, arrival-.49, arrival+1.15)*(1-soft(t, away-1.35, away));
      root.visible = strength > 0;
      if (!root.visible) return;
      const gather = soft(t, arrival-.12, arrival+2.46);
      const scatter = soft(t, away-2.32, away-.31);
      const motion = swimmingAt(seconds, young);
      const facing = heading(t), [, , roll, bend] = facing;
      limbs.pose(motion.phase, motion.right, motion.left);
      uniforms.swim.value.set(motion.phase, motion.energy, bend, motion.cup);
      uniforms.passage.value = seconds;
      uniforms.pixels.value = pixels;
      uniforms.gathered.value = gather;
      uniforms.faded.value = scatter;
      uniforms.hue.value.copy(hue).multiplyScalar(strength*(1.19+.37*soft(t,5.24,6.69)));
      root.position.copy(at(t));
      look.lookAt(root.position, forward(facing).add(root.position), rootUp);
      root.quaternion.setFromRotationMatrix(look);
      root.rotateZ(roll*Math.PI/180);
      tail.follow(seconds, root.quaternion, motion);
    },
    dispose() {
      forms.dispose();
      cloud.dispose();
      body.dispose();
    },
  };
}

export async function createEchoes({ renderer, fineness }) {
  const { near1, about } = await model('builder');
  const { grown, young } = await swimmerBodies(near1), sparks = [4800, 10500, 20000][fineness] ?? 20000;
  const pair = [swimmer(grown, sparks, { bones:about.bones, scale:1.91, young:false }),
    swimmer(young, sparks, { bones:about.bones, scale:.945, young:true })];
  const glint = meetingLight(), size = new T.Vector2();
  const root = new T.Group().add(...pair.map(one => one.root), glint.light);
  return {
    root,
    live(after, frame, camera) {
      const pixels = renderer.getDrawingBufferSize(size).y*.5*camera.projectionMatrix.elements[5];
      const t = swimmerSeconds(after), age = strokeTime(t);
      for (const one of pair) one.live(t, age, pixels);
      // Between the fingertips in the two posed meshes, then carried
      // away along the nearer hand. Let the shafts take over the light.
      const d = age-contact;
      const at = [.247-1.49*d, -7.674+.16*d, -10-.60*d];
      const bright = soft(t, contact-.42, contact)*(1-soft(t, contact+.09, contact+.63));
      glint.shine(there(inBay(herBay, at)), bright);
    },
    dispose() {
      for (const one of pair) one.dispose();
      glint.dispose();
    },
  };
}

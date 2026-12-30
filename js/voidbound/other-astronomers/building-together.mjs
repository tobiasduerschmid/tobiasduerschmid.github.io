// "We grew up with air around us … They grew up in water …": one picture in two halves. In the middle stands a slender girder, and right behind it
// the bare star. On the left one of us in a suit full of air, behind her our ship; on the right one of them in a suit full of water, behind it
// one of their vessels. First the light lies on her side only: a great mirror far away covers the other half of the star, and then it turns away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { createHuman, rail } from './building-human.mjs';
import { broadSun } from './building-light.mjs';
import { farPicture, turningMirror } from './building-things.mjs';
import { play } from './builder-acting.mjs';
import { alongPath } from './cosmos-path.mjs';
import { bronze } from './materials.mjs';
import { ease } from './sea.mjs';
import { copies, inGroup, vector, view } from './set.mjs';
import { stargazer } from './ship.mjs';
import { signal } from './swimmer.mjs';
import { createSuited } from './suit.mjs';
import { createVessel } from './vessel.mjs';

// Both hands lie on the near face of the girder. Her thumb meets one of
// the swimmer's pads, with the two middle fingers resting on the bronze.
const { touch, humanScale } = rail;
const fingertip = vector(-.030, touch + .1125, .04228);
const thumb = vector(.030, touch - .0255, .06628);
const visor = vector(0,0,0), noseTo = vector(0,0,0), atWork = vector(-.50,0,.80), atHer = vector(-.57,.03,.77);
/** Up the girder, where the work goes on. */
const further = vector(0, touch + .62, .04);
const pivot = thumb.clone().sub(fingertip).normalize();
// Its hand as it lies there: across it, its back, and towards the fingers, and where the wrist is.
const size = .78, wristAt = vector(.144, touch - .174, .0934).add(vector(.075,-.007,.045).multiplyScalar(size/.664)), handTurn = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  vector(.2108,.6191,-.1149).normalize(), vector(.309,-.2073,-.5499).normalize(), vector(-.5486,.1211,-.354).normalize()));
const grip = vector(.144, touch - .174, .0934);
/** How the swimmer floats: where its nose points and its back looks, and where the middle of its body is. It comes up to the girder from behind and looks across it, so one sees its face beside hers. */
const floats = { nose:vector(-.38,.26,.82), back:vector(-.2,1,.1), at:vector(.90,1.56,-.16) };
// Keep the dolly level so the swimmer's coiled tail clears the lower edge.
const course = [
  [0, [0,1.10,5.35], [0,1.10,0], 0],
  [1, [.085,1.18,4.08], [.085,1.18,0], 0],
];

export async function createTogether({ scene, renderer, light, shell }) {
  const root = inGroup(scene), full = light.star.colour.clone();
  const ours = { way:vector(.62,.06,-.78).normalize() };
  const theirStar = { way:vector(-.62,.06,-.78).normalize(), seen:vector(-.80,-.56,-.2).normalize(), skyReflection:true, wide:.20, colour:full.clone() };
  const [parts, human, builder, vessel, ship] = await Promise.all([
    model('building-girder'), createHuman({ star:ours, hand:rail.hand }),
    createSuited({ seed:3, star:theirStar, brace:{ side:'right', roll:.357 } }), createVessel({ crew:false }),
    stargazer({ renderer, sunWay:vector(.55,.20,-.60).normalize(), sunLight:new T.Color(5.2,3.6,2.1), skyLight:new T.Color(.010,.014,.030), groundLight:new T.Color(.03,.018,.008) }),
  ]);
  const girder = copies(root, parts.slim, broadSun(bronze({ silt:0, wear:1.3, scale:.25 })), 29, (pose, i) => pose.position.set(0, (i - 12)*.21, 0));
  girder.scale.set(.87, 1, .87);
  girder.castShadow = girder.receiveShadow = true;
  girder.name = 'girder';
  builder.ownSun.value = 1;
  // Both are as large in the picture as the other, so that nothing but the suits differs.
  builder.root.scale.setScalar(size);
  human.root.scale.setScalar(humanScale);
  // A warm bounce from the mirrored rail reaches the gloves ahead of the direct sunlight.
  const bounce = new T.PointLight(0xffbe72, .16, 2.4, 2);
  bounce.position.set(.02, touch + .04, .39);
  bounce.userData.noHaze = true;
  root.add(bounce);
  const mirror = turningMirror(light.star);
  // Both ships are far away and small. The light of ours is made in the frame of the scene, so she is not turned.
  const eye = vector(0,1.33,3.9), sun = way => { const lamp = new T.DirectionalLight(new T.Color(1,.80,.56), 8.5); lamp.position.copy(way); return [lamp, lamp.target]; };
  const around = { eye, environment:scene.environment, turn:new T.Euler() };
  ship.root.position.set(-3480, 1160, -8630);
  vessel.root.position.set(300, -92, -835);
  vessel.root.rotation.set(.25,.3,-.62);
  const [shine] = sun(theirStar.way);
  vessel.update({ seconds:0, fineness:2, lamp:1, air:0, open:1, sun:shine });
  const far = [await farPicture(renderer, ship.root, { ...around, lights:sun(ours.way), wide:1536 }), await farPicture(renderer, vessel.root, { ...around, lights:[shine, shine.target], wide:640 })], [ourShip, theirs] = far.map(({ mesh }) => mesh), vesselAt = theirs.position.clone();
  ship.dispose();
  root.add(human.root, builder.root, mirror.mesh, ourShip, theirs);

  const drift = new T.Vector3(), upright = new T.Matrix4(), axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()], wrist = new T.Vector3(), turn = new T.Quaternion();
  /** Lets a builder float with its nose towards NOSE and its back towards BACK, as far as that goes together. */
  function float({ root:body }, nose, back) {
    const [x, y, z] = axes;
    z.copy(nose).negate().normalize();
    y.copy(back).addScaledVector(z, -back.dot(z)).normalize();
    x.crossVectors(y, z);
    body.quaternion.setFromRotationMatrix(upright.makeBasis(x, y, z));
  }

  function draw(camera, seconds, part, crosses, fineness) {
    builder.draw(fineness);
    const [eye, target] = alongPath(course, .5*part + .5*ease(0, 1, part)), calm = (a, b) => Math.sin(a*seconds + b);
    camera.fov = 27;
    camera.updateProjectionMatrix();
    view(camera, eye, target);
    camera.userData.focus = eye[2];
    camera.userData.aperture = fineness > 0 ? .134 : 0;
    scene.userData.look.bloom = .72;
    // While she speaks of us the mirror covers their half. With "They grew up in the sea" it goes, and the light passes over to them.
    const goes = ease(crosses - .35, crosses + 1.9, seconds);
    const sunlight = .065 + .935*goes;
    bounce.intensity = .16 + 1.2*goes;
    human.root.rotation.set(.017, 0, -.039);
    human.root.rotateOnWorldAxis(pivot, .017*(1 + calm(.47, .2)));
    human.holdOn(fingertip);
    human.live(seconds, { crosses, fineness });
    // As the body floats, the loaded shoulder turns back by the same
    // amount. This keeps every finger still through the change of light.
    const sway = .02*calm(.41, 2);
    float(builder, floats.nose, floats.back);
    builder.root.rotateY(sway);
    builder.root.position.copy(floats.at);
    // The hand stays on the bronze while the body floats behind it.
    turn.copy(builder.root.quaternion).invert();
    wrist.copy(wristAt).sub(builder.root.position).applyQuaternion(turn).divide(builder.root.scale);
    turn.multiply(handTurn);
    // One pulse crosses the wings as the mirror turns.
    builder.move(seconds, {
      ...signal(seconds, crosses - .32, 0, .88, 4.5),
      hand:{ wrist, turn, out:[1,-.45,0] },
      look:.10*goes, left:.05 + .012*calm(.5, 1), right:.93, rolled:1, spread:.70, energy:.07,
      aside:{ left:-.30 + .03*calm(.36, 1) },
    });
    root.updateWorldMatrix(true, true);
    visor.copy(human.head).applyMatrix4(human.root.matrixWorld);
    // The nose points past the girder, between Sophia and us. The head follows the eyes from the hands up to her a part of the way, slowly, as in water.
    const up = ease(5.2, 6.8, seconds)*(1 - .5*ease(7.9, 8.6, seconds) + .5*ease(8.7, 9.5, seconds));
    noseTo.copy(atWork).lerp(atHer, up);
    play('building', 'builder', builder, seconds, { hand:grip, girder:further, herHand:fingertip, visor }, { noseTo });
    theirStar.colour.copy(full).multiplyScalar(sunlight);
    theirs.position.copy(vesselAt).add(drift.set(14 - 2.5*seconds, 2 - .6*seconds, 0));
    light.follow(shell, camera, seconds, {
      eye:[0,.125,3.42], built:[-.6,-.2,-.6,-1], vague:true,
      once:'together' + Math.floor(seconds*[0,15,30][fineness]),
      halo:0, corona:.47, starGain:.35, grain:.87, nights:.88, vignette:.39,
    }, human.root.position);
    light.sun.position.copy(human.root.position).addScaledVector(ours.way, 12);
    light.both(theirStar.way, builder.root.position, sunlight);
    mirror.place(camera, light.star, 0, goes);
  }
  return { root, draw, dispose() { human.dispose(); for (const picture of far) picture.dispose(); } };
}

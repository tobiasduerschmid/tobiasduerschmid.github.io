// "We grew up with air around us … They grew up in water …": one picture in two halves. In the middle stands a slender girder, and right behind it
// the bare star. On the left one of us in a suit full of air, behind her our ship; on the right one of them in a suit full of water, behind it
// one of their vessels. First the light lies on her side only: a great mirror far away covers the other half of the star, and then it turns away.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { createHuman } from './building-human.mjs';
import { farPicture, turningMirror } from './building-things.mjs';
import { alongPath } from './cosmos-path.mjs';
import { bronze } from './materials.mjs';
import { ease } from './sea.mjs';
import { copies, inGroup, vector, view } from './set.mjs';
import { stargazer } from './ship.mjs';
import { createSuited } from './suit.mjs';
import { createVessel } from './vessel.mjs';

/** So high she lays her hand on the girder, and the builder on the other side a little lower. */
const touch = 1.42;
const course = [
  [0, [0,1.03,5.60], [0,1.03,0], 0],
  [1, [0,1.00,5.05], [0,1.00,0], 0],
];

export async function createTogether({ scene, renderer, light, shell }) {
  const root = inGroup(scene), theirStar = { way:vector(-.62,.06,-.78).normalize(), wide:.20, colour:light.star.colour.clone() }, ours = { way:vector(.62,.06,-.78).normalize() }, full = theirStar.colour.clone();
  const [parts, human, builder, vessel, ship] = await Promise.all([
    model('building-girder'), createHuman({ star:ours, hand:[.70,(touch - .10)/1.08,.0] }), createSuited({ seed:3, star:theirStar }), createVessel({ crew:false }),
    stargazer({ renderer, sunWay:vector(.55,.20,-.60).normalize(), sunLight:new T.Color(5.2,3.6,2.1), skyLight:new T.Color(.010,.014,.030), groundLight:new T.Color(.03,.018,.008) }),
  ]);
  const girder = copies(root, parts.slim, bronze({ silt:0, wear:1.3, scale:.25 }), 29, (pose, i) => pose.position.set(0, (i - 12)*.21, 0));
  girder.castShadow = girder.receiveShadow = true;
  girder.name = 'girder';
  builder.ownSun.value = 1;
  // Both are as large in the picture as the other, so that nothing but the suits differs.
  builder.root.scale.setScalar(.75);
  human.root.scale.setScalar(1.08);
  const mirror = turningMirror(light.star);
  // Both ships are far away and small. The light of ours is made in the frame of the scene, so she is not turned.
  const eye = vector(0,1.33,3.9), sun = way => { const lamp = new T.DirectionalLight(new T.Color(1,.80,.56), 8.5); lamp.position.copy(way); return [lamp, lamp.target]; };
  const around = { eye, environment:scene.environment, turn:new T.Euler() };
  ship.root.position.set(-3450, 1050, -7900);
  vessel.root.position.set(232, 100, -660);
  vessel.root.rotation.set(.25,.3,-.40);
  const [shine] = sun(theirStar.way);
  vessel.update({ seconds:0, fineness:2, lamp:1, air:0, open:1, sun:shine });
  const far = [await farPicture(renderer, ship.root, { ...around, lights:sun(ours.way), wide:1536 }), await farPicture(renderer, vessel.root, { ...around, lights:[shine, shine.target], wide:640 })], [ourShip, theirs] = far.map(({ mesh }) => mesh), vesselAt = theirs.position.clone();
  ship.dispose();
  root.add(human.root, builder.root, mirror.mesh, ourShip, theirs);

  const grip = vector(.075,touch - .17,.03), drift = new T.Vector3(), upright = new T.Matrix4(), axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  /** Lets a builder hang with its head up, its breast towards BREAST. */
  function hang({ root:body }, breast, rear) {
    const [x, y, z] = axes;
    z.copy(rear).normalize();
    y.copy(breast).negate().addScaledVector(z, breast.dot(z)).normalize();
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
    camera.userData.aperture = 0;
    // While she speaks of us the mirror covers their half. With "They grew up in water" it goes, and the light passes over to them.
    const goes = ease(crosses - .15, crosses + 1.5, seconds);
    human.root.position.set(-.82, .10 + .012*calm(.6, 0), .02);
    human.root.rotation.set(.02*calm(.37, 1), .02*calm(.29, 0), -.05 + .012*calm(.41, 2));
    human.live(seconds, 1, fineness);
    // Its hand lies still on the girder, and the body moves a little, as one does in water.
    hang(builder, vector(-.55,.05,.83), vector(.10 + .015*calm(.3, 0),-1,-.10 + .015*calm(.23, 1)));
    builder.move(seconds, { look:.10*goes, left:.84 + .02*calm(.5, 1), right:.93, rolled:1, aside:{ right:1.22 + .02*calm(.41, 2), left:2.45 + .03*calm(.36, 1) }, spread:.95, energy:.07 });
    builder.holdOn('right', grip);
    theirStar.colour.copy(full).multiplyScalar(goes);
    theirs.position.copy(vesselAt).add(drift.set(14 - 2.5*seconds, 2 - .6*seconds, 0));
    light.follow(shell, camera, seconds, { eye:[0,.12,2.9], built:[-.6,-.2,-.6,-1], vague:true, once:'together' + (fineness && Math.floor(seconds*[0,15,30][fineness])), halo:0, starGain:.55, grain:1.15, nights:.75, vignette:.1 }, human.root.position);
    light.sun.position.copy(human.root.position).addScaledVector(ours.way, 12);
    light.both(theirStar.way, builder.root.position, goes);
    mirror.place(camera, light.star, 0, goes);
  }
  return { root, draw, dispose() { human.dispose(); for (const picture of far) picture.dispose(); } };
}

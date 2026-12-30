// A broad breath on the strings, a constellation on the flute, then one
// small movement on the returning bow. The school keeps swimming throughout.
import * as T from '/three/three.module.js';
import {createWhirl} from '../whirl.mjs';
import {placeOf} from '../whirl-crew.mjs';
import {choreography} from '../film-golden-cabin.mjs';
import {dolly, fade, pulse} from '../film-architect-camera.mjs';
import {reassurance} from './listener-pair.mjs';
import {glassPassage} from './glass-passage.mjs';
import {cabinReflection} from './cabin-reflection.mjs';
import {scatter} from './scatter.mjs';

function flight(camera) {
  const path = dolly(camera, [
    [379.5,[-.51,4.46,-.99],[.55,.39,-.44],30.8,2.7,.112,4.25],
    [381.8,[-.42,4.28,-1.17],[.53,.38,-.39],31.1,4,.105,4.01],
    [384.8,[.07,5.06,-.96],[.18,.44,-.28],32.7,5.9,.107,4.62],
    [386.3,[.22,5.54,-1.24],[.19,.42,-.27],32.8,7.1,.103,5.04],
    [389.6,[.95,14.82,-1.39],[-.05,.2,.05],37.71,10.1,.097,12.2],
    [393.86,[.25,25.45,-.73],[.01,.08,.18],40.18,7.23,.083,19.2],
    [395.42,[.04,25.88,-.63],[.03,.09,.16],40.25,5.9,.08,19.4],
    [398.32,[-.42,25.43,-.86],[.13,.11,.11],39.78,3.4,.084,19.2],
    [399.61,[-.62,22.93,-1.18],[.2,.15,.01],39.21,2.1,.092,18.3],
    [401.55,[-.38,9.22,-1.26],[.25,.26,-.16],35.32,-.7,.104,8.65],
    [402.84,[.19,3.41,-.99],[.38,.46,-.24],32.14,-.4,.113,3.08],
    [403.86,[.45,2.06,-.74],[.39,.45,-.241],30.94,.71,.103,1.69],
    [404.71,[.53,1.83,-.65],[.39,.45,-.24],30.59,1.7,.094,1.48],
    [406.10,[.59,1.74,-.54],[.39,.45,-.226],30.47,2.2,.093,1.37]
  ], [0,0,1]);
  const eye = new T.Vector3(), turn = new T.Quaternion();
  return time => {
    if (time <= 379.5) return;
    // Merge into the existing orbit while the viewer is watching the pair.
    eye.copy(camera.position);
    turn.copy(camera.quaternion);
    const {fov,userData:{focus, aperture}} = camera;
    path(time);
    if (time >= 381.8) return;
    const previous = 1 - fade(379.5,381.8,time);
    camera.position.lerp(eye,previous);
    camera.quaternion.slerp(turn,previous);
    camera.fov = T.MathUtils.lerp(camera.fov,fov,previous);
    camera.userData.aperture = T.MathUtils.lerp(camera.userData.aperture,aperture,previous);
    camera.userData.focus = T.MathUtils.lerp(camera.userData.focus,focus,previous);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
}

// A patch of sunlight reflected by the upper bronze rim. The window
// casts the shafts, so the swimmers break them as they pass through.
function windowLight(scene) {
  const {sun,look} = scene.userData, medium = sun.userData.water;
  const daylight = sun.color.clone(), gold = new T.Color(1.13,.81,.38);
  const reflected = new T.PointLight(0xffc477,0,17);
  reflected.position.set(3.9,.8,3.7);
  reflected.userData.noHaze = true;
  scene.add(reflected);
  const {nearColour,farColour,sharp,gold:forward} = medium;
  const amber = [2.75,1.2,.28], blue = [.075,.34,.84];
  // Keep the shared water palette untouched when scrubbing this take.
  medium.nearColour = nearColour.slice();
  medium.farColour = farColour.slice();
  return (frame,dark) => {
    const reveal = pulse(.2,2.4,5.1,frame.cues.pair-frame.from,frame.seconds)*(1-dark);
    reflected.intensity = 42*reveal;
    sun.color.copy(daylight).lerp(gold,reveal);
    for (let i=0; i<3; i++) {
      medium.nearColour[i] = T.MathUtils.lerp(nearColour[i],amber[i],reveal);
      medium.farColour[i] = T.MathUtils.lerp(farColour[i],blue[i],reveal);
    }
    medium.sharp = T.MathUtils.lerp(sharp,.17,reveal);
    medium.gold = T.MathUtils.lerp(forward,.00018,reveal);
    look.bloom = .39 + .19*dark + .025*reveal;
    return reveal;
  };
}

function together(set,star) {
  const {scene, camera, crew} = set;
  const stage = choreography(set);
  const move = flight(camera);
  const enter = glassPassage(camera);
  const illuminate = windowLight(scene);
  const respond = reassurance(set.pair);
  const touch = new T.PointLight(0xffbf73,0,1.64);
  const water = new T.PointLight(0x46bcca,0,20);
  water.position.set(-1.7,8.3,-3.1);
  touch.userData.noHaze = water.userData.noHaze = true;
  scene.add(touch,water);
  const reflect = cabinReflection(set);
  const spray = scatter(scene,crew.members.length + 2,'Light scattered from the swimmers');
  const cyan = new T.Color(.025,.69,1);
  const gold = new T.Color(1,.45,.078);
  const at = new T.Vector3(), origin = new T.Vector3(), pose = new T.Matrix4();
  return frame => {
    const act = stage(frame);
    const t = frame.time, {big,little,hands} = act.pair.gesture;
    move(t);
    enter(frame.seconds);
    reflect(act.dark);
    act.eye.copy(camera.position).sub(crew.root.position);
    // The child looks up first. The parent's answer arrives a beat later.
    const ask = pulse(360.9,362.86,364.24,367.06,t) + pulse(379.24,381.62,384.74,388.21,t);
    const answer = pulse(362.33,364.23,366.08,368.11,t) + pulse(381.88,384.71,386.53,390.2,t);
    little.lean += .132*ask;
    little.forward -= .087*ask;
    little.at[0] -= .049*ask;
    big.lean -= .114*answer;
    big.forward -= .097*answer;
    big.at[0] += .064*answer;
    // Both hands move in one coordinate system. Lift them together just as
    // the bowed note rises, keep contact and let the last movement settle.
    const lift = .33*ask + .21*answer + fade(402.13,404.39,t) - .18*fade(404.5,406.1,t);
    hands.at[2] += .037*lift;
    hands.at[1] += .021*lift;
    hands.fingers[1] -= .102*lift;
    hands.palm[1] += .141*lift;
    respond(frame,act.pair.gesture);
    touch.position.set(hands.at[0]+.28,hands.at[1]+.38,hands.at[2]+.22);
    touch.intensity = .021+.13*fade(400.47,402.84,t)+.049*answer;
    const reveal = illuminate(frame,act.dark);
    // Subdue the shell's mirror facets while the rose is small in frame.
    star.exposure = 1-.14*reveal;
    star.flash = 1-.35*reveal;
    water.intensity = 1.14 + 4.5*reveal + 12.8*act.dark + 8.55*pulse(396.82,398.06,399.27,401.14,t);
    // The same expanding wave is evaluated independently on each light organ.
    // It takes three phrases to reach the outermost swimmers, not one beat.
    act.rippleAt = frame.cues.drop - frame.from + .21;
    act.ripple = {from:little.at, speed:5.7, glows:1.91, power:.59};
    origin.fromArray(little.at);
    const since = frame.seconds - act.rippleAt;
    const crest = distance => pulse(-.13,.31,.53,3.33,since-distance/act.ripple.speed);
    const rim = pulse(383.18,389.62,394.08,395.42,t);
    crew.members.forEach(({row},i) => {
      at.setFromMatrixPosition(placeOf(row,act.swim,pose)).add(crew.root.position);
      const light = crest(at.distanceTo(origin));
      spray.set(i,at,3.1,since > 0 ? cyan : gold, .047*light + .011*rim);
    });
    spray.set(crew.members.length,origin,2.24,cyan,.146*crest(0));
    spray.set(crew.members.length+1,at.fromArray(big.at),2.74,cyan,.088*crest(1.75));
    spray.show(rim > 0 || (since > -.13 && since < 7.8));
    scene.userData.look.exposure = .93 + .17*act.dark;
    return act;
  };
}

export function cabin(tools) {
  const star = {};
  return createWhirl({...tools, choreography:set => together(set,star), try:{
    star, drift:true, water:{lanes:.0102}, look:{grain:.55, vignette:.52, clarity:.61}
  }});
}

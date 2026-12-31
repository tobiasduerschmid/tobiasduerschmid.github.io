// A broad breath on the strings, a constellation on the flute, then one
// small movement on the returning bow. The school keeps swimming throughout.
import * as T from '/three/three.module.js';
import {createWhirl} from '../whirl.mjs';
import {choreography, spreads} from '../film-golden-cabin.mjs';
import {dolly, fade, pulse} from '../film-architect-camera.mjs';
import {reassurance} from './listener-pair.mjs';
import {acting, lampsOfTheHeads, lensOpen, sharpOn, showFaces, together as converse} from '../film-cabin-story.mjs';
import {faceFocus} from '../film-face-focus.mjs';
import {freeWing} from '../film-free-wing.mjs';
import {glassPassage} from './glass-passage.mjs';
import {cabinReflection} from './cabin-reflection.mjs';
import {scatter} from './scatter.mjs';

const merge = [371,375.4];
function flight(camera, end) {
  const path = dolly(camera, [
    // On "still little" the small one hangs before the star, with the hands
    // and the grown one's head beside it. The lens creeps nearer and stays.
    [371,[1.44,7.0,.22],[.18,.46,-.13],31,-8.2,.114,6.35],
    [375,[1.16,5.75,-.34],[.22,.55,.06],31,-4,.112,5.1],
    [378.6,[1.0,4.75,-.58],[.28,.6,.09],31.4,-1,.11,4.05],
    [384.6,[.93,4.4,-.62],[.28,.6,.08],31.4,.6,.108,3.7],
    [386.9,[.75,6.3,-1.02],[.17,.5,-.05],32.6,4.4,.105,5.9],
    [389.6,[.95,14.82,-1.39],[-.05,.2,.05],37.71,10.1,.097,12.2],
    [393.2,[.25,24.6,-.73],[.01,.08,.18],40.18,7.23,.083,18.6],
    [395.42,[.0,21.6,-.63],[.05,.09,.13],39.6,5.9,.08,17.2],
    [398.32,[-.42,20.4,-.86],[.13,.11,.09],39.2,3.4,.084,17],
    [399.5,[-.5,16.6,-1.0],[.15,.2,.08],38,1.9,.092,18.3],
    // Two faces and four hands in the dark. Stay with them, then come in as the hands hold tighter.
    [400.9,[.05,8.6,-.7],[.16,.5,.12],34,.4,.104,7.9],
    [401.9,[.3,4.4,-.34],[.24,.7,.10],32,.2,.11,4.1],
    [404,[.36,3.77,-.22],[.25,.7,.15],32,.4,.106,3.3],
    [end,[.42,3.47,-.16],[.27,.6,.181],32,.9,.1,2.7]
  ], [0,0,1]);
  const eye = new T.Vector3(), turn = new T.Quaternion();
  return time => {
    if (time <= merge[0]) return;
    // Merge into the existing orbit while the viewer is watching the pair.
    eye.copy(camera.position);
    turn.copy(camera.quaternion);
    const {fov,userData:{focus, aperture}} = camera;
    path(time);
    if (time >= merge[1]) return;
    const previous = 1 - fade(...merge,time);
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

function together(set,star,live) {
  const {scene, camera, crew} = set;
  const stage = choreography(set);
  // Once the eclipsed star is down to two percent and the lens has
  // passed through the school, only the two foreground swimmers cast a
  // visible shadow. Keep both of them and the window at full precision.
  const outer = live ? crew.members.map(({builder}) => builder.mesh).filter(mesh => mesh.castShadow) : [];
  let move;
  const enter = glassPassage(camera);
  const illuminate = windowLight(scene);
  const respond = reassurance(set.pair);
  const wings = {little:freeWing(set.pair.little,'left'), big:freeWing(set.pair.big,'left')};
  const touch = new T.PointLight(0xffbf73,0,1.64);
  const water = new T.PointLight(0x46bcca,0,20);
  water.position.set(-1.7,8.3,-3.1);
  touch.userData.noHaze = water.userData.noHaze = true;
  scene.add(touch,water);
  const lightFaces = lampsOfTheHeads(scene);
  const reflect = cabinReflection(set);
  const spray = scatter(scene,crew.members.length + 2,'Light scattered from the swimmers');
  const cyan = new T.Color(.025,.69,1);
  const gold = new T.Color(1,.45,.078);
  const at = new T.Vector3(), origin = new T.Vector3();
  return frame => {
    const act = stage(frame);
    const t = frame.time, {big,little,hands} = act.pair.gesture;
    // Carry the push into the first flute note, even when the outgoing cut is trimmed.
    move ??= flight(camera, frame.from + frame.duration);
    move(t);
    enter(frame.seconds);
    reflect(act.dark);
    const inClose = act.dark > .975 && camera.position.y < 8;
    for (const mesh of outer) mesh.castShadow = !inClose;
    const {lean:answer,near} = acting(t);
    const swept = converse(act.pair.gesture,t);
    // Both hands move in one coordinate system. Lift them together just as
    // the bowed note rises, keep contact and let the last movement settle.
    const lift = .21*answer + .3*near + fade(402.13,404.205,t) - .18*fade(404.994,405.802,t);
    hands.at[2] += .037*lift;
    hands.at[1] += .021*lift;
    hands.fingers[1] -= .102*lift;
    hands.palm[1] += .141*lift;
    respond(t);
    wings.little(...swept.little);
    wings.big(...swept.big);
    act.placed = () => {
      showFaces(set.pair,t,camera.position);
      lightFaces(set.pair,camera.position,t,act.dark);
      camera.userData.focus = faceFocus(camera,sharpOn,t,set.pair);
      camera.userData.aperture *= lensOpen(t);
    };
    touch.position.set(hands.at[0]+.28,hands.at[1]+.38,hands.at[2]+.22);
    // Warm light from the adult's wing falls on their hands as the grip settles.
    touch.intensity = .021+.13*fade(400.47,402.84,t)+.049*answer+.65*lift;
    const reveal = illuminate(frame,act.dark);
    // Subdue the shell's mirror facets while the rose is small in frame.
    star.exposure = 1-.14*reveal;
    star.flash = 1-.35*reveal;
    water.intensity = 1.14 + 4.5*reveal + 12.8*act.dark + 8.55*pulse(396.82,398.06,399.27,401.14,t);
    // The same expanding wave is evaluated independently on each light organ.
    // It takes three phrases to reach the outermost swimmers, not one beat.
    act.rippleAt = frame.cues.drop - frame.from + .14;
    act.ripple = {from:little.at, speed:spreads, glows:1.91, power:.59};
    origin.fromArray(little.at);
    const since = frame.seconds - act.rippleAt;
    const crest = distance => pulse(-.13,.31,.53,3.33,since-distance/act.ripple.speed);
    const rim = pulse(383.18,389.62,394.08,395.42,t);
    crew.places(frame.seconds).forEach((place,i) => {
      at.copy(place);
      const light = crest(at.distanceTo(origin));
      spray.set(i,at,3.1,since > 0 ? cyan : gold, .047*light + .011*rim);
    });
    // Its own lights leap up with the fright: twice, like a cry. The grown one answers in gold.
    const cry = pulse(-.2,0,.06,.28,since) + .8*pulse(.16,.39,.52,.99,since);
    spray.set(crew.members.length,origin,2.24+1.3*cry,cyan,.146*crest(0)+.42*cry);
    const answered = pulse(.44,.78,1.44,2.84,since);
    spray.set(crew.members.length+1,at.fromArray(big.at),2.74,answered > crest(1.75) ? gold : cyan,Math.max(.2*answered,.088*crest(1.75)));
    spray.show(rim > 0 || (since > -.2 && since < 7.8));
    scene.userData.look.exposure = .93 + .17*act.dark;
    return act;
  };
}

export function cabin(tools) {
  const star = {};
  return createWhirl({...tools, choreography:set => together(set,star,!tools.capture), try:{
    star, drift:true, water:{lanes:.0102}, look:{grain:.55, vignette:.52, clarity:.61}
  }});
}

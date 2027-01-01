// A broad breath on the strings, a constellation on the flute, then one
// small movement on the returning bow. The school keeps swimming throughout.
import * as T from '/three/three.module.js';
import {createWhirl} from '../whirl.mjs';
import {choreography, spreads} from '../film-golden-cabin.mjs';
import {dolly, fade, glide, pulse, track} from '../film-architect-camera.mjs';
import {reassurance} from './listener-pair.mjs';
import {acting, lampsOfTheHeads, lensOpen, sharpOn, showFaces, together as converse} from '../film-cabin-story.mjs';
import {faceFocus} from '../film-face-focus.mjs';
import {freeWing} from '../film-free-wing.mjs';
import {glassPassage,passageTime} from './glass-passage.mjs';
import {cabinReflection} from './cabin-reflection.mjs';
import {scatter} from './scatter.mjs';

const merge = [364.8,366.92];
export function cabinFlight(camera, end, cues) {
  const call = cues.returnToChild ?? cues.little;
  const cut = cues.cutToPair ?? cues.drop + 7.35;
  const school = (time,roll) => [time,[0,28.38,-.63],[.05,.09,.13],57.86,roll,.075,22.4];
  // Anchor the spline to the spoken line. The first three marks share
  // the same distance and lens so the push cannot lead the first word.
  const step = (cues.first-call)/8;
  const wide = (time,roll) => [time,[.12,20.06,.01],[.03,.27,.05],70.25,roll,.049,19.13];
  const path = dolly(camera, [
    // Let the child's first look land. Open onto the school on “thirty
    // years”, looking along the ribs as the clock slows.
    [364.8,[1.15,5.92,-.92],[.10,.43,.13],32.86,-3.84,.11,5.27],
    [366.32,[1.26,6.24,-.74],[.11,.44,.09],33.6,-4.92,.105,5.64],
    [368.35,[1.19,9.42,-.46],[.11,.41,.03],43.9,-7.1,.076,8.65],
    [370.68,[.48,17.1,-.23],[.04,.28,.01],64.1,-9.2,.053,15.92],
    [372.32,[.18,19.45,-.06],[.02,.26,.03],70.25,-9.58,.049,18.54],
    // Stay with the whole school through “four years” and the silence.
    // Only the first spoken word of the next line brings us back in.
    [374.96,[.04,19.82,.08],[.02,.25,.04],70.25,-8.45,.049,18.92],
    wide(call-step,-6.59), wide(call,-6.2), wide(call+step,-5.73),
    // Ease towards the small one and settle in time for its first fright.
    [call+2*step,[.28,17,-.095],[.077,.335,.055],64.25,-5.02,.059,16.1],
    [call+3*step,[.48,13.25,-.22],[.143,.415,.073],56.2,-4.06,.072,12.46],
    [call+4*step,[.69,10.15,-.35],[.2,.49,.08],48,-3,.087,9.42],
    [call+5*step,[.875,7.65,-.475],[.25,.558,.09],40.45,-1.98,.098,6.94],
    [call+6*step,[.98,5.82,-.56],[.275,.59,.09],34.66,-1.14,.106,5.13],
    [call+7*step,[1,4.74,-.587],[.28,.6,.09],31.67,-.65,.11,4.03],
    [cues.first,[1.0,4.59,-.59],[.28,.6,.09],31.4,-.35,.11,3.88],
    [384.6,[.93,4.4,-.62],[.28,.6,.08],31.4,.6,.108,3.7],
    // Let the light travel out to the last swimmers. Keep the same
    // distance and lens through the flute, with only a gentle roll.
    [386.9,[.75,6.58,-1.02],[.17,.5,-.05],33.1,4.4,.105,5.76],
    [389.6,[.95,14.04,-1.39],[-.05,.2,.05],43.4,10.1,.097,12.2],
    [393.2,[.25,27.31,-.73],[.01,.08,.18],56.7,7.23,.076,21.6],
    school(cues.drop-2*step,6.43),
    school(cues.drop,5.9),
    school(cut,3.4)
  ], [0,0,1], keys => glide(track(keys),step,call));
  // Cut on the answering chord. The grip and the two faces move within
  // one fixed composition until the flute takes us to the garden.
  const portrait = [[.36,3.72,-.21],[.25,.70,.18],31.4,.4,.16,3.26];
  const pair = dolly(camera, [[cut,...portrait],[end,...portrait]], [0,0,1]);
  const eye = new T.Vector3(), turn = new T.Quaternion();
  return time => {
    if (time <= merge[0]) return;
    if (time >= cut) return pair(time);
    // Merge into the existing orbit while the viewer is watching the pair.
    eye.copy(camera.position);
    turn.copy(camera.quaternion);
    const {fov,userData:{focus, aperture}} = camera;
    path(time);
    if (time >= merge[1]) return;
    const previous = 1 - T.MathUtils.smootherstep(time,...merge);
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
    // Follow the flight down the aisle even if the exterior lingers.
    // Keep a real fade back to daylight before the child's first look.
    const clear = Math.max(5,frame.cues.pair+2.75-frame.arrival);
    const reveal = pulse(.2,2.4,Math.min(4.5,clear-1.6),clear,frame.time-frame.arrival)*(1-dark);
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
    // Both sides of the cut use the same performance clock.
    move ??= cabinFlight(camera, frame.from + frame.duration, frame.cues);
    move(t);
    enter(passageTime(t,frame.arrival));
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
      // Both the school and the last portrait have their own fixed focus.
      if (t < frame.cues.drop) {
        camera.userData.focus = faceFocus(camera,sharpOn,t,set.pair);
        camera.userData.aperture *= lensOpen(t);
      }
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

export async function cabin(tools) {
  const star = {};
  const set = await createWhirl({...tools, choreography:set => together(set,star,!tools.capture), try:{
    star, drift:true, water:{lanes:.0102}, look:{grain:.55, vignette:.52, clarity:.61}
  }});
  // The dissolve moved down the aisle. Keep the school, hand contact,
  // eclipse and lamp wave on the same performance clock seen through glass.
  const update = set.update;
  set.update = frame => {
    const from = frame.cues.swim ?? frame.from;
    update({...frame, arrival:frame.from, from, seconds:frame.time-from,
      duration:frame.duration+(frame.from-from)});
  };
  return set;
}

import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { hallAround, takenFrom } from './archive-around.mjs';
import { fogAt, poseAt, laidAt } from './archive-face-acting.mjs';
import { blended, lightAt, spotOf, turnedDown } from './archive-face-light.mjs';
import { card, createGlass, createPortrait, helmet, visorShape } from './archive-face-layers.mjs';
import { createOther } from './archive-face-other.mjs';
import { sideTurns } from './archive-face-moments.mjs';
import { sideOf } from './archive-face-sides.mjs';
import { createHelmets } from './archive-helmet.mjs';
import { there } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { faces } from '../crew-geometry.mjs';
import { readHeads } from './crew-heads.mjs';
import { createFaces } from '../film-faces.mjs';
import { bitmap } from '../other-astronomers/assets.mjs';
import { hangs } from './glass-lock-measures.mjs';
import { patchAt } from './archive-light.mjs';
import { larger, strokeTime } from './glass-swimmers.mjs';
import { begins, flashAt, herBay, inBay, swimmerSeconds, onReturn, scenes, when } from './glass-scenes.mjs';
import { podsInTheSky } from './archive-sky.mjs';
import { film } from '../other-astronomers/light-fineness.mjs';

// Sophia and Malik near, behind their visors: at the door, in the lock, and in the hall when the star shines in. What they do is in archive-face-acting.mjs, what lights them in archive-face-light.mjs, and what one sees through each other, from the lining of
// the helmet to the glass before their faces, in archive-face-layers.mjs. Here are the two heads as a part of the archive: where they stand, when they are painted, and the numbers that all layers share.

const degrees = Math.PI/180;
/**
 * So many pixels a portrait has, on a small computer, a usual one and a strong one, for each pixel that it covers in the picture when we are nearest, and at most so many. Pores and down need more than one, as in clip 4. It keeps this size for the whole
 * film: a canvas that changes its size is built anew, and for that the browser waits until the graphics card has done everything else.
 */
const pixels = [.6, 1, 1.5], most = [896, 1472, 3584];
/** From how far away, in metres, one still looks into a helmet. Farther away the dark visor of the suit takes over. Before that, from the second pair on, the glass mirrors more and more over the face. */
const near = [9, 12], clear = [3, 9];
/**
 * How much light the irises throw back in here, where that is not as in the rest of the film. The strong gold that dark skin needs would make dark eyes grey. The faces of the crew are one table for everybody, so somebody's place in it changes only while they are
 * painted for the archive.
 */
const irises = { pilot:.17 }, inHere = new Map();
function paintedInHere(name, paint) {
  if (!(name in irises)) return paint();
  const own = faces[name];
  if (!inHere.has(name)) inHere.set(name, Object.freeze({ ...own, irisScatter:irises[name] }));
  faces[name] = inHere.get(name);
  try { return paint(); } finally { faces[name] = own; }
}
/** From how far away on a face is painted only thirty times a second. */
const resting = 2.4;
/** The window of the vault, in three.js. */
const highUp = new T.Vector3(0, 0, 0);

// --- The head as a part of the archive ---------------------------------------------------------------------------------------------------------
/** The three ways and the place of the neck of a pose as a matrix of three.js. */
function neckOf({ head:{ frame, origin }, size }, matrix) {
  const [right, up, ahead] = frame.map(there);
  return matrix.makeBasis(right.multiplyScalar(size), up.multiplyScalar(size), ahead.multiplyScalar(-size)).setPosition(there(origin));
}
/** How brightly a lamp shines on a place: much in its beam, and a little of it everywhere. */
function shinesOn({ at, aim, power = 1 }, place) { const way = place.clone().sub(there(at)); return power*(.35+30*soft(there(aim).normalize().dot(way.normalize()), .955, .985)); }

/**
 * How long it takes to paint a face and to hand it to the renderer. Some browsers take the picture through the main memory for that, and then it costs most of the time there is. There faces have fewer pixels and are painted only thirty times a second. That
 * is found out behind the title page, so it does not change while the film runs.
 */
function createEffort(bearable = 5) {
  const took = [];
  return { note(ms) { took.push(ms); }, get slow() { return took.length > 2 && took.slice(1).sort((a, b) => a-b)[took.length-1 >> 1] > bearable; } };
}
/**
 * One head in its helmet. WHO is { name, nth, middle, strands, covers }: the name of the portrait, which of the two people it is, where the middle of the head stands in the portrait, whether warm strands of hair were painted into it, and how much of the
 * height of the picture it covers when we are nearest. ENGINE paints the portraits, AROUND is the hall as a mirror sees it.
 */
function createHead({ name, nth, middle, strands, covers }, { renderer, scene, star, stagedAt, engine, around, other, effort, helmets, relief }) {
  const root = new T.Group(), stands = new T.Matrix4(), eye = new T.Vector3(), eyes = new T.Vector3(), head = new T.Vector3(), eyesAt = new T.Vector3(), lamps = [0, 1].map(() => ({ at:new T.Vector3(), light:new T.Vector3() })), portrait = new T.CanvasTexture(document.createElement('canvas'));
  Object.assign(portrait, { colorSpace:T.SRGBColorSpace, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const shared = {
    skyLight:{ value:0 }, forelight:{ value:new T.Vector4() },
    portrait:{ value:portrait }, shown:{ value:1 }, relief:{ value:relief }, whose:{ value:nth }, ...around.shared, takenAt:{ value:new T.Vector4() }, gold:{ value:0 }, night:{ value:1 }, fogged:{ value:0 }, reached:{ value:1 }, place:{ value:2 }, stands:{ value:head }, bright:{ value:1.55 }, padding:{ value:.16 }, mouthAt:{ value:new T.Vector2(-.03, .072) },
    mirrored:{ value:0 }, veiled:{ value:0 }, lightSide:{ value:1 }, backlit:{ value:0 }, moonlit:{ value:0 }, hairFrom:{ value:.744 }, dim:{ value:0 }, closed:{ value:0 }, blinds:{ value:new T.Vector4() }, toBright:{ value:new T.Vector3(0, 1, 0) }, meets:{ value:0 }, ...other.uniforms, strands:{ value:+strands }, cardAt:{ value:new T.Vector3() }, cardWays:{ value:new T.Matrix3() }, toStar:{ value:star.way }, starLight:{ value:new T.Color(9, 5.6, 2.5) }, lampAt:{ value:lamps.map(({ at }) => at) }, lampLight:{ value:lamps.map(({ light }) => light) }, skyLamps:{ value:[new T.Vector4(), new T.Vector4()] }, spots:{ value:[new T.Vector4(), new T.Vector4()] },
  };
  // The same painting seen from its other side, for the moment in which one of them goes over into the other.
  const other_ = { ...shared, mirrored:{ value:0 }, shown:{ value:0 } }, face = createPortrait(shared), next = createPortrait(other_), glass = createGlass(visorShape(), shared), turned = new T.Matrix4();
  Object.assign(face, { renderOrder:2 });
  Object.assign(next, { renderOrder:3 });
  Object.assign(glass, { renderOrder:5 });
  root.add(face, next, glass);
  root.matrixAutoUpdate = false;
  root.name = 'face '+name;
  // Letters of light fall on them, too, see archive-letters.mjs: on the dust of the glass, and softer on the skin behind it.
  for (const { material } of [face, next, glass]) material.userData.letters = ({ light, over = '', uniforms }) => { Object.assign(material.uniforms, uniforms); material.defines = { LETTERS:1, ...over && { LETTERS_OVER:1 } }; material.fragmentShader = light+material.fragmentShader.replace('/*OVER*/', over); material.needsUpdate = true; };

  /** From how many degrees beside the way the helmet points a place in it is, to its right. */
  const asideOf = ({ x, z }) => Math.atan2(x, -z)/degrees;
  /** Turns the card with the portrait to us, as far as the neck lets it. MIRRORED shows the head from its other side, LAID is how far it is laid to the side it looks at, in degrees. */
  function turnTo(from, mirrored, laid, face_ = face) {
    const [low, high] = mirrored ? [-card.turns[1], -card.turns[0]] : card.turns, aside = Math.min(high, Math.max(low, asideOf(from)))*degrees, across = x => (mirrored ? .5-x : x-.5)*card.wide;
    face_.rotation.y = Math.PI-aside;
    face_.rotation.z = (mirrored ? 1 : -1)*laid*degrees;
    // The more a flat card turns away from us the narrower it gets. A head does not, so the card grows wider by most of that.
    face_.scale.x = 1+.8*(1/Math.max(.6, Math.cos(asideOf(from)*degrees-aside))-1);
    face_.position.set(...card.from).add(new T.Vector3(-across(middle[0]), (.5-middle[1])*card.wide, 0).applyEuler(face_.rotation));
    if (face_ !== face) return;
    shared.cardAt.value.copy(face.position);
    shared.cardWays.value.setFromMatrix4(turned.makeRotationFromEuler(face.rotation));
    eyesAt.set(across(.565), (.655-.5)*card.wide, 0).applyEuler(face.rotation).add(face.position);
    // Breath meets the glass before the mouth, wherever it has turned.
    const painted = mirrored ? -27 : 27;
    shared.mouthAt.value.set(-Math.sin(painted*degrees-aside)*helmet.radii[0]*.55-Math.sign(painted)*.030, .072);
  }
  const onSheet = new T.Vector3();
  let shown, wide, headAt;
  function draw(time, size, light) {
    const now = [size, time].join();
    if (now === shown) return;
    shown = now;
    portrait.image = paintedInHere(name, () => engine.draw(name, poseAt(name, time), size/(best === 0 ? 1 : 2), light, 1));
    if (wide !== portrait.image.width) { portrait.dispose(); wide = portrait.image.width; }
    portrait.needsUpdate = true;
    // The engine paints everybody on the same canvas, so this one has to be on the graphics card before the next one comes.
    renderer.initTexture(portrait);
  }
  // The size of a portrait changes only with the window. If it followed the fineness of the film, which steps down as soon as a computer falls behind, its canvas would have to be built anew just then, and the browser waits for the card with that for a quarter of a second. Whoever falls behind paints every other picture instead.
  const best = film.fineness, sizeNow = () => Math.min(most[best], 128*Math.ceil(pixels[best]*covers*renderer.domElement.height/128));
  /** Whether anything of a helmet so FAR away is in the picture. */
  function inPicture(camera, far) {
    const { x, y, z } = onSheet.copy(there(headAt)).project(camera), wide = .24/(far*Math.tan(camera.fov/2*degrees));
    return z < 1 && Math.abs(x) < 1+wide/camera.aspect && Math.abs(y) < 1+wide;
  }
  return {
    root, eyes, shared,
    live(seconds, frame, camera) {
      const time = begins+seconds, staged = stagedAt(seconds), { lamps:shining = [] } = staged, { pose } = staged.people[nth];
      const far = camera.getWorldPosition(eye).distanceTo(there(pose.head.origin)), from = eye.clone().applyMatrix4(neckOf(pose, stands).clone().invert()).sub(new T.Vector3(...card.from));
      // From behind and from far beside nobody looks into a helmet. And while they swim up through the hall only the window stands in their visors, so that they are like the swimmers on the monoliths.
      const swimsUp = seconds >= when.goes && seconds < when.home, opens = swimsUp ? 0 : (1-soft(far, ...near))*(1-soft(Math.abs(asideOf(from)), 78, 92));
      const inHall = seconds >= scenes.dark && staged.place !== 'case', gold = inHall ? star.goldAt(seconds) : 0;
      headAt = pose.head.origin;
      const inside = nth === 0 && Boolean(camera.userData.visor);
      helmets.live(nth, stands, { seconds, gold, inside, place:staged.place, pixels:camera.projectionMatrix.elements[5]*renderer.domElement.height/2/far });
      root.visible = !inside && inPicture(camera, far);
      if (!root.visible) return;
      face.visible = opens > 0;
      shared.closed.value = 1-opens;
      root.matrix.copy(stands);
      root.matrixWorldNeedsUpdate = true;
      const { mirrored, next:share, turned:goesOver, blinds } = sideOf(name, time), changes = share !== undefined;
      turnTo(from, mirrored, laidAt(name, time));
      next.visible = changes && opens > 0;
      if (changes) turnTo(from, !mirrored, laidAt(name, time), next);
      Object.assign(other_.mirrored, { value:+!mirrored });
      shared.shown.value = changes ? Math.min(1, 2-2*share) : 1;
      other_.shown.value = changes ? Math.min(1, 2*share) : 0;
      face.material.depthWrite = next.material.depthWrite = !changes;
      eyes.copy(eyesAt).applyMatrix4(stands);
      head.set(...helmet.middle).applyMatrix4(stands);
      shared.skyLight.value = inHall ? soft(seconds, when.inTheSky+.51, when.full) : 0;
      const leading = swimmerSeconds(seconds);
      const warmth = soft(leading, -1.96, -.21)*(1-soft(leading, 1.84, 3.13));
      if (warmth > 0) {
        const light = there(inBay(herBay, larger(strokeTime(leading)))).sub(head).normalize();
        shared.forelight.value.set(light.x, light.y, light.z, warmth);
      } else shared.forelight.value.w = 0;
      shining.slice(0, 2).forEach((one, n) => { const { at, light } = lamps[n]; at.copy(there(one.at)); light.set(.80, .91, 1).multiplyScalar(shinesOn(one, head)); });
      const now = {
        mirrored:+mirrored, veiled:.45*soft(far, ...clear)*(seconds < when.half || seconds >= when.faces), place:inHall ? 2 : seconds >= scenes.lock ? 1 : 0, reached:seconds > scenes.light && seconds < when.full+.3 ? gold : 1, gold, backlit:inHall ? gold*(seconds < when.half) : 1, hairFrom:seconds > scenes.half ? .712 : .744, moonlit:inHall ? soft(seconds, when.lampsDown, when.lampsDown+.4)*(1-gold)**2 : 0, night:.26+.34*soft(seconds-scenes.light, .12, .40), bright:inHall ? 1.55+(seconds < scenes.plate ? 1.62 : .29)*gold : 1.75, padding:inHall ? .16 : .34, fogged:Math.min(1, fogAt(name, time)), dim:underTheRim(Math.abs(Math.asin(from.y/from.length()))/degrees, far),
      };
      for (const [key, value] of Object.entries(now)) shared[key].value = value;
      if (now.place === 1) shining.slice(0, 2).forEach((one, n) => { const { at, shines } = spotOf(turnedDown(one)), { x, y, z } = there(at); shared.spots.value[n].set(x, y+hangs, z, 2.2*shines); });
      shared.blinds.value.set(blinds.across, blinds.strong, blinds.star, blinds.hides);
      const { place:takenAt, walls } = takenFrom[aroundAt(seconds)];
      shared.takenAt.value.set(...takenAt, walls);
      // What is brightest behind us is the burning wall, and when the gold has gone the window.
      if (blinds.strong > .001) shared.toBright.value.copy(gold > .3 ? there(patchAt(flashAt(seconds).rises)) : highUp).sub(head).normalize();
      // Malik stands in her visor while she turns to him in the gold.
      shared.meets.value = nth === 0 ? soft(time, sideTurns-.25, sideTurns+.35)*(1-soft(seconds, when.dims-.6, when.dims)) : 0;
      if (shared.meets.value) other.live(seconds, head);
      // The lamps of the two pods that come down out of the sky.
      const pods = podsInTheSky(seconds);
      shared.skyLamps.value.forEach((lamp, n) => { const { at = [0, 99, 0], bright = 0 } = pods[n] ?? {}, { x, y, z } = there(at).sub(head).normalize(); lamp.set(x, y, z, bright); });
      // A place of the archive as it stands in the portrait, seen from the eyes: to the right, down, and towards us. And the star, from where its light really comes on the stage.
      const back = camera.getWorldQuaternion(new T.Quaternion()).invert(), fromEyes = (at, mirrors) => { const [x, y, z] = at.sub(eyes).applyQuaternion(back); return [mirrors ? -x : x, -y, z]; }, starAt = () => star.light ? star.light.position.clone() : star.way.clone().multiplyScalar(1e3);
      const { palms } = staged.people[0].pose, palm = palms.slice(9, 12);
      // Near a face the lens is that of clip 4: clear, and without the warmth that it lays over the hall.
      const { look } = scene?.userData ?? {}, close = opens*(1-soft(far, 1.4, 2.6));
      if (look && nth === 0) Object.assign(look, { clarity:.54*close, warmth:look.warmth*(1-.85*close) });
      // From farther away nobody sees whether a face is painted for every picture. So the two take turns.
      const painted = far > resting || effort.slow || frame.fineness < best ? (Math.floor(time*30+nth/2)-nth/2)/30 : time;
      const lit = mirrors => lightAt(name, time, { lamps:shining, palm, star:fromEyes(starAt(), mirrors), wall:patchAt(flashAt(seconds).rises), window:[0, 0, 0], gold, seen:place => fromEyes(there(place), mirrors) }), light = goesOver ? blended(lit(goesOver.from), lit(!goesOver.from), goesOver.share) : lit(mirrored);
      shared.lightSide.value = light.direction[0]/(Math.hypot(...light.direction) || 1);
      if (opens > 0) draw(painted, sizeNow(), light);
    },
    /** Paints the portrait once for each of these SECONDS of the clip, so that nothing is done for the first time while the film runs. */
    async prepare(seconds, rest) {
      const light = { direction:[.7, -.2], key:[1, 1, 1], fill:[.2, .2, .2], rim:[1, 1, 1], modelled:1 };
      for (const second of seconds) {
        const began = performance.now();
        draw(second, sizeNow(), light);
        effort.note(performance.now()-began);
        await rest();
      }
    },
    dispose() { portrait.dispose(); for (const { geometry, material } of root.children) { geometry.dispose(); material.dispose(); } },
  };
}

/** How much of a face lies in the shade of its helmet, 0 to 1, when we look into it from so many DEGREES above or below, from so FAR away. Near by it never goes dark before nobody could look in any more: a visor without a face is an empty one. */
const underTheRim = (degrees, far) => Math.max(soft(degrees, 27, 41)*(.30+.70*soft(far, 1.7, 2.3)), soft(degrees, 47, 58));
/** Which panorama is around the two: that of the cleft while they are between the shelves. */
const aroundAt = seconds => seconds >= when.swims && seconds < onReturn.free ? 'cleft' : 'hall';
const crew = [{ name:'hana', nth:0, middle:[.545, .625], strands:true, covers:1.08 }, { name:'pilot', nth:1, middle:[.525, .62], strands:false, covers:.48 }];
/** The suits still bring the old helmets with them, in the two pieces that have no name, see archive-people.mjs. Nobody draws those any more, not even for a shadow. */
const withoutTheirs = people => people?.root.traverse(one => { if (one.isMesh && 'name' in one.userData && !one.userData.name) one.layers.disableAll(); });

/** The faces of both. KIT is that of archive-set.mjs: the `renderer`, `rest`, which waits for the next picture, STAGEDAT, which tells who and what is where, the STAR, and the PEOPLE of archive-people.mjs, whose visors open for their faces. */
export async function createFace(kit) {
  await readHeads(crew.map(({ name }) => name));
  const engine = createFaces({ small:film.fineness === 0 }), root = new T.Group();
  await engine.prepare(crew.map(({ name }) => name), kit.rest);
  const around = await hallAround(), other = await createOther(), relief = Object.assign(await bitmap(new URL('../../../assets/voidbound/film/first-word-archive-relief.webp', import.meta.url).href), { generateMipmaps:false, minFilter:T.LinearFilter }), effort = createEffort(), helmets = await createHelmets(kit, around), heads = crew.map(who => createHead(who, { ...kit, engine, around, other, effort, helmets, relief })), [hers] = heads;
  withoutTheirs(kit.people);
  root.name = 'face';
  root.add(helmets.root, ...heads.map(head => head.root));
  for (const head of heads) await head.prepare([scenes.door, scenes.lock, scenes.dark, scenes.light, when.speaks, scenes.plate, scenes.half, when.there].map(after => begins+after+1), kit.rest);
  return {
    root, shared:hers.shared,
    /** Where the nearer of her eyes is, for the lens. */
    eyes:hers.eyes,
    live(seconds, frame, camera) {
      around.goTo(aroundAt(seconds));
      for (const head of heads) head.live(seconds, frame, camera);
    },
    dispose() { for (const head of heads) head.dispose(); helmets.dispose(); other.dispose(); relief.dispose(); engine.dispose(); },
  };
}

// The way home, in one take: the crater of the library under us, two pods that climb out of its shade, and the Stargazer to whom they return.
// Metres, in the frame of the ship: x to her bow, y up, z to starboard.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createCrater } from './arrival-sky.mjs';
import { heavens } from './heavens.mjs';
import { ease } from './sea.mjs';
import { stargazer } from './ship.mjs';
import { surveyPods } from './ship-pods.mjs';
import { formatOf } from './light-fineness.mjs';

const degrees = Math.PI/180;
/** Compass and height to a direction. The compass counts from the bow to starboard. */
const towards = (compass, height) => new T.Vector3(Math.cos(height*degrees)*Math.cos(compass*degrees),Math.sin(height*degrees),Math.cos(height*degrees)*Math.sin(compass*degrees));

/** A soft curve through marks [second, ...values], at rest before the first and after the last unless it is told its slopes there. */
function curve(marks) {
  const last = marks.length-1, slope = (i,k) => i <= 0 || i >= last ? 0 : (marks[i+1][k]-marks[i-1][k])/(marks[i+1][0]-marks[i-1][0]);
  return t => {
    const at = Math.min(marks[last][0],Math.max(marks[0][0],t)), i = Math.min(last-1,marks.findLastIndex(mark => mark[0] <= at)), a = marks[i], b = marks[i+1], long = b[0]-a[0], u = (at-a[0])/long, u2 = u*u, u3 = u2*u;
    return a.slice(1).map((v,n) => (2*u3-3*u2+1)*v+(u3-2*u2+u)*long*slope(i,n+1)+(3*u2-2*u3)*b[n+1]+(u3-u2)*long*slope(i+1,n+1));
  };
}

/** The lane: it comes up steeply out of the crater and lies down flat before the hangar. Places on it are told by their way to the mouth. */
function lane(mouth) {
  const step = 2, places = [mouth.clone()];
  for (let far = 0; far < 700; far += step) places.push(places.at(-1).clone().addScaledVector(towards(142+10*ease(120,420,far),5-46*ease(130,350,far)),step));
  return far => { const at = Math.min(places.length-2,Math.max(0,far/step)), i = Math.floor(at); return new T.Vector3().lerpVectors(places[i],places[i+1],at-i); };
}

/** How far it still is to the mouth, for something whose speed goes softly from FAST to SLOW between two seconds, and that has LEFT so many metres at the second WHEN. */
function wayLeft(fast, slow, from, to, when, left) {
  const gone = t => { const u = Math.min(1,Math.max(0,(t-from)/(to-from))), s = u*u*u-.5*u*u*u*u; return fast*t+(slow-fast)*((to-from)*s+Math.max(0,t-to)); };
  return t => left+gone(when)-gone(t);
}

export async function flight(scene, renderer, able = 2) {
  // The blue side of the ship catches the Milky Way. The underside sees the amber floor of the library.
  const ship = await stargazer({
    renderer, boarding:true, sunWay:towards(3,13), sunLight:new T.Color(13.6,6.85,2.20),
    skyLight:new T.Color(.029,.145,.43), groundLight:new T.Color(.092,.044,.014), lampPower:1.13,
  });
  const { mouth } = ship.about, sky = heavens({ renderer, brightness:1.23, turn:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-62*degrees) }), pods = await surveyPods(ship);
  const crater = await createCrater(scene,{ heading:315, above:[1.5,10.4,-16.2], small:able < 2 }), door = new T.Vector3(.5*(mouth.along[0]+mouth.along[1]),4,mouth.face);
  const road = lane(door), ourWay = wayLeft(44,6,1.5,4.4,7.1,134), podWay = [wayLeft(60,19,2.0,6.4,7.1,8),wayLeft(54,17,2.6,5.4,4.1,ourWay(4.1))];
  // Compass, height and roll of the camera, and its lens.
  const looks = curve([[0,156,-37,-6,40],[.7,160,-33,-6,40],[1.3,178,-21,-6,41],[1.8,206,-9,-5,43],[2.3,241,-1,-4,46],[2.9,275,3.5,-2.5,49],[3.6,300,5.5,-1,51],[4.6,315,6,0,51],[6,321,5.5,0,51],[7.6,323,5,0,51]]);
  // The sky comes after everything solid, so that the card paints only what is open.
  sky.renderOrder = 50;
  scene.add(sky,ship.root,...pods.map(pod => pod.root));
  // Nobody sees her port side in this shot.
  for (const mesh of ship.root.children) if (mesh.userData.port) mesh.layers.set(1);
  await sky.ready;

  const view = new T.Frustum(), clip = new T.Matrix4();
  function podAt(i, t) {
    const far = podWay[i](t), at = road(far), next = road(far-3), before = road(far+9), aside = i ? new T.Vector3(11,-3.5,13) : new T.Vector3();
    const { root } = pods[i], nose = next.sub(at).normalize(), turning = before.sub(at).normalize().add(nose).dot(new T.Vector3(0,1,0));
    root.position.copy(at).add(aside);
    root.up.set(.10*Math.sin(.7*t+i*2)+(i ? .16 : -.12)*(1-ease(3,6,t)),1,.04*Math.sin(.9*t+i));
    root.lookAt(root.position.clone().addScaledVector(nose,-1));
    const drive = 1-.5*ease(2.9+.7*i,4.1+.7*i,t), brakes = ease(3.5,4.2,t)*(1-ease(6.2,6.9,t)), pulse = k => Math.max(0,Math.sin(t*2.1+k*1.9+i))**3;
    pods[i].burn(drive,[0,1,2,3].map(k => brakes*(.35+.65*pulse(k))+4*Math.max(0,Math.abs(turning)-.02)*pulse(k+1)).map(v => .7*v));
    pods[i].shadow(renderer,view);
  }

  /** Puts the CAMERA where it flies at the second T. We are outboard of the lane, so near that the first pod fills the picture when it overtakes us. */
  function fly(camera, t) {
    const [compass,height,roll,wide] = looks(t);
    camera.position.copy(road(ourWay(t))).add(new T.Vector3(3.6,-.4,5.4));
    camera.fov = wide;
    camera.lookAt(camera.position.clone().add(towards(compass,height)));
    camera.rotateZ(roll*degrees);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  const reachedAt = t => t/7.1;
  // A new picture of the crater whenever we have turned by seven degrees, and at least one for each second. A fast computer
  // draws it anew for every picture until the ship covers most of it.
  const moments = [], last = 7.6, step = .02, ahead = t => towards(...looks(t)), wider = 1.32;
  const { capture } = formatOf(renderer);
  for (let t = able < 2 ? 0 : 2.9; !capture && t <= last+step; t += step) {
    const before = moments.at(-1)?.seconds;
    if (before !== undefined && t < last && t-before < 1 && ahead(t).angleTo(ahead(before)) < 7*degrees) continue;
    const camera = new T.PerspectiveCamera(42,16/9,.5,4000);
    fly(camera,t); camera.fov *= wider; camera.updateProjectionMatrix();
    moments.push({ camera, seconds:t, reached:reachedAt(t) });
  }
  crater.measure([800,1280,2240][able]);
  await crater.remember(renderer,moments);
  crater.measure(capture ? capture.width : [800,1280,1920][able]);

  return Object.assign((camera, t, fineness = 2) => {
    ship.fine(fineness);
    fly(camera,t);
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    pods.forEach((_,i) => podAt(i,t));
    // While we look down into the crater, there is no sky to see.
    const [,height,,wide] = looks(t);
    sky.visible = height+.5*wide > -9;
    camera.userData.focus = 30; camera.userData.aperture = 0;
    const draw = () => crater.draw(camera,t,reachedAt(t),ease(2.6,4.6,t));
    if (!capture?.beforeSample?.(draw)) draw();
  },{ sky, ship, crater, dispose() { sky.dispose(); ship.dispose(); crater.dispose(); pods.forEach(pod => pod.dispose()); } });
}

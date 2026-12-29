// The last picture of the voyage. The shell has stopped half-way, and something rests on it.
import * as T from '/three/three.module.js';
import { hubs } from '/js/voidbound/cathedral-shape.mjs';
import { risingShell } from '/js/building-shell.mjs';
import { createBeing } from '/js/outline-being.mjs';
import { createResting } from '/js/outline-resting.mjs';

/** A place in a picture 1920 wide, counted from its corner, as the views count: 1600 wide and from the middle. */
const px = (x, y, ...high) => [(x-960)/1.2, (540-y)/1.2, ...high];
const V = (...a) => new T.Vector3(...a);
const turnedNight = angle => new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(angle)).elements;
/** At first the shell is shut, and eight lights are all there is to see. Then it opens, and stops half-way in one instant. */
const opens = (seconds, half) => { const t = Math.min(1, Math.max(0, (seconds-.5)/.4)); return .97 + (half-.97)*t*t; };

const views = {
  hidden:{
    hub:7, eye:[.55,-.62,1.55], to:[.06,-.02,0], up:[0,1,0], roll:0, focal:1200, night:4, state:{ shut:.50 }, lens:{ bloom:.3 },
    being:{ at:[-490,10], high:.12, size:.064, tilt:.20, eyes:.90, slim:.70, limbs:[
      { from:[ .35, .32,-.1], knee:[-170, 270, .17], tip:[ 215, 330] },
      { from:[ .55, .12,-.2], knee:[ 110, 185, .22], tip:[ 592,  70], ankle:[.55,.075] },
      { from:[ .55,-.12,-.3], knee:[-150, -75, .15], tip:[ 135,-260], wide:.9 },
      { from:[ .35,-.35,-.3], knee:[-330,-215, .15], tip:[-170,-420] },
      { from:[-.35, .32,-.1], knee:[-610, 260, .16], tip:[-690, 460] },
      { from:[-.55, .12,-.2], knee:[-700, 130, .17], tip:[-900,  20] },
      { from:[-.55,-.12,-.3], knee:[-680, -50, .15], tip:[-770,-300], wide:.9 },
      { from:[-.35,-.35,-.3], knee:[-570,-220, .15], tip:[-590,-440] },
    ] },
  },
  clear:{
    hub:7, eye:[.12,-.04,1.66], to:[-.05,.02,0], up:[0,1,0], roll:0, focal:1240, night:4, state:{ shut:.46 }, lens:{ bloom:.3 },
    being:{ at:[-110,70], high:.10, size:.050, tilt:.10, slim:.85, limbs:[
      { from:[ .35, .32,-.1], knee:[ 100, 300, .17], tip:[ 210, 470] },
      { from:[ .55, .12,-.2], knee:[ 330, 160, .18], tip:[ 640, 210] },
      { from:[ .55,-.12,-.3], knee:[ 230,  10, .15], tip:[ 420,-230], wide:.9 },
      { from:[ .35,-.35,-.3], knee:[  60,-210, .15], tip:[ 130,-470] },
      { from:[-.35, .32,-.1], knee:[-330, 270, .17], tip:[-460, 440] },
      { from:[-.55, .12,-.2], knee:[-520, 120, .18], tip:[-760, 130] },
      { from:[-.55,-.12,-.3], knee:[-450, -30, .15], tip:[-590,-240], wide:.9 },
      { from:[-.35,-.35,-.3], knee:[-290,-210, .15], tip:[-330,-440] },
    ] },
  },
  // It lies along the great arch, half behind it, and its limbs go over the arch and out to the hubs of the net.
  resting:{
    hub:7, eye:[.80,-.70,1.35], to:[0,0,0], up:[0,1,0], roll:0, focal:1200, night:1.9, state:{ shut:.40, closest:.3 }, lens:{ bloom:.12 },
    resting:{ body:{ at:px(768,398,.014), front:px(640,455,.045), eyesAt:.44, long:.036, thick:.0120, deep:.015 }, tilt:.35, slim:.0032, limbs:[
      { from:[ .35, 1], knee:px(1112, 140,.21), ankle:px(1430, 290,.07), tip:px(1650, 368) },
      { from:[ .15, 1], knee:px(1165, 318,.23), ankle:px(1290, 610,.07), tip:px(1318, 800), hooks:true },
      { from:[-.05, 1], knee:px(1020, 660,.18), ankle:px(1130, 840,.05), tip:px(1170, 905) },
      { from:[-.20, 1], knee:px( 640, 690,.17), ankle:px( 715, 850,.05), tip:px( 750, 910) },
      { from:[ .20,-1], knee:px( 690, 120,.18), ankle:px( 815,  50,.06), tip:px( 868,  30) },
      { from:[ .40,-1], knee:px( 590, 215,.15), ankle:px( 500, 140,.05), tip:px( 440, 105), hooks:true },
      { from:[ .60,-1], knee:px( 440, 245,.19), ankle:px( 210, 450,.06), tip:px(  90, 590), hooks:true },
      { from:[ .60, 1], knee:px( 430, 505,.18), ankle:px( 270, 690,.06), tip:px( 190, 770), hooks:true },
    ], eyes:[[-.55,-.16,1.7,6.5],[.50,.02,1.5,5.2],[-1.42,-.42,.85,2.6],[1.32,-.08,.70,1.6],[-.98,.66,.95,3.4],[.86,.80,.78,2.2],[-1.78,.24,.58,1.2],[1.72,.62,.62,1.4]] },
  },
};

export async function createOutline({ renderer, own = {} }) {
  const shell = await risingShell({ renderer }), scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 16/9, .01, 20), size = new T.Vector2();
  scene.add(shell.sheet);

  /** The camera of a view. Places are measured over the hub, in the picture of someone who stands over it: right, up, out. */
  function cameraOf({ hub, eye, to, up, roll, focal }) {
    const out = V(...hubs[hub]), above = V(...up).addScaledVector(out, -out.dot(V(...up))).normalize(), beside = above.clone().cross(out);
    const from = (x, y, z) => V().addScaledVector(beside, x).addScaledVector(above, y).addScaledVector(out, z), at = from(...eye);
    const ahead = from(...to).sub(at).normalize(), right = ahead.clone().cross(above).normalize().applyAxisAngle(ahead, roll);
    return { eye:at, look:[right, right.clone().cross(ahead), ahead], focal };
  }
  const shots = Object.values(views).map(view => {
    const whole = { ...view, ...own, state:{ ...view.state, ...own.shell } }, seen = cameraOf(whole);
    const being = view.resting ? createResting({ renderer, view:seen, ...view.resting, ...own.being }) : createBeing({ view:seen, ...view.being, ...own.being });
    scene.add(view.resting ? being.eyes : being.root);
    return { ...whole, seen, being };
  });

  function update({ time, seconds }) {
    const shot = shots[Math.floor(time/10) % shots.length], { eye, look, focal } = shot.seen;
    for (const other of shots) (other.being.root ?? other.being.eyes).visible = other === shot && !shot.empty;
    camera.fov = 2*Math.atan(450/focal)*180/Math.PI;
    shot.being.see(camera, renderer.getDrawingBufferSize(size).y, shot.bright ?? 1);
    shell.paint(3+seconds, { eye:eye.toArray(), look:look.map(a => a.toArray()), focal, sky:turnedNight(shot.night), calm:.94, hems:1.2, starGain:.72, grain:1.3, vignette:.18, exposure:1.05, corona:.25, halo:.47, glowing:.095, ribs:1.12, ember:.37, seams:.21, lamps:.25, vague:false, ...shot.state, ...shot.being.guest && !shot.empty && { guest:shot.being.guest }, shut:opens(seconds, shot.state.shut) });
    camera.position.copy(eye);
    camera.up.copy(look[1]);
    camera.lookAt(eye.clone().add(look[2]));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.userData.aperture = 0;
    scene.userData.look = { warmth:0, vignette:0, shade:0, grain:.6, bloom:0, ...shot.lens };
  }
  return { scene, camera, update, dispose() { for (const { being } of shots) being.dispose?.(); shell.dispose(); } };
}

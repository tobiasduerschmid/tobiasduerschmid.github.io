// The archive in the lantern: three plates, in each the account of one of the three schools. The one with the three ivory spots presses them home into their places, one after the other.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { glassLight, workingHand } from './glass-hand.mjs';
import { globe } from './glass-metal.mjs';
import { roomSeenInTime, shadowOf } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { stand, track } from './glass-track.mjs';
import { album } from './photos.mjs';
import { ease } from './sea.mjs';

/** Where the rack stands, how far apart its places are (glass_grown.py), and the lamp that lights it. */
const at = [-1.2, -.35, 1.6], step = .345, lamp = [-3.0, -.80, 2.2], pale = [.36, .66, 1];
/** One sees only a hand. Its head stays below the picture, with the ears laid back. */
const aside = { turn:.8, ears:-1, still:true };
/** Seconds of the shot at which each plate has come to rest, while she says "put all three accounts in the archive". Before that one sees the three alone. */
const home = [3.35, 4.45, 5.55], drawn = .085;
/** How far a plate still stands out. It goes down with the hand, and the right one is the first. */
const slide = [.95, .60, .60];
const lifted = (i, seconds) => drawn*(1-ease(home[2-i]-slide[2-i], home[2-i], seconds));

const way = track([
  [0, -.34, .30, 1.90, -.30, .06, 0, 34, 13, .015],
  [2.7, -.23, .065, 1.68, -.31, .10, 0, 34, 13, .012],
  [4.15, -.09, .018, 1.54, -.19, .07, 0, 34, 13, .009],
  [5.4, .02, .13, 1.42, -.10, .05, 0, 34, 13, .005],
  [8.6, .06, .09, 1.14, .0, .02, 0, 34, 13, 0],
]);
// Let the fingers take half the travel of the slide. Between plates the
// wrist moves back clear of the ribs before crossing to the next slot.
const palm = track([
  [0, -.68, -.45, .38], [1.22, -.34, -.32, .31], [1.95, -.035, .12, .21],
  ...home.flatMap((end, i) => {
    const x = (1-i)*step-.303;
    const tilt = i===1 ? .025 : -.020;
    return [[end-slide[i]-.075, x,.069+tilt,.11], [end+.075, x,.017+tilt,.108], [end+.25, x-.5*step,.055,.171]];
  }),
  [7.45, -step-1.2, .10, .32],
]);

// A three-point hold. Two pads keep the plate square in the guides;
// the third steadies it partway down, then lets go before it seats.
// Change which fingers lead so the next set is already reaching.
const holds = [[0,4,2],[1,5,3],[0,3,4]];
const landing = (i,role) => home[i]-slide[i]+[-.065,0,.16][role];
const grips = [[-.126,.117],[-.026,.084],[.014,.028],[.013,-.028],[-.030,-.083],[-.126,-.112]];
function guide(seconds,[x,y,z]) {
  return grips.map(([u,v],finger) => {
    const extension = ease(1+.10*finger,1.88+.08*finger,seconds)*(1-ease(5.6+.06*finger,6.33+.06*finger,seconds));
    const s = Math.sin(seconds*3.3-finger);
    // The unloaded thumb peels outward. The one on the glass holds
    // the corner while the two long fingers slide the plate home.
    const thumb = finger===0 || finger===5;
    const reach = thumb ? .037 : [.069,.049,.050,.069][finger-1];
    const pad = [x+.246+u+reach*extension+.013*s,
      y+v*(thumb ? 1.15+.29*extension : .77+.40*extension),
      z-(thumb ? .028 : .047)+.018*s+.015*extension];
    home.forEach((end,i) => {
      const near = ease(end-slide[i]-.22,end-slide[i],seconds)*(1-ease(end,end+.22,seconds));
      const up = lifted(2-i,seconds);
      // Fold the resting fingers aside so each active pad remains visible.
      const free = i===1 ? [0,0,-.014,.009,.030,0] : [0,-.029,-.011,.006,.01,0];
      pad[1]+=(up-y+free[finger])*near;
      const role = holds[i].indexOf(finger);
      if (role<0) return;
      const down = landing(i,role), release = end+[.064,.015,-.103][role];
      const load = ease(down-.17,down,seconds)*(1-ease(release,release+.17,seconds));
      if (load<=0) return;
      const target = [(1-i)*step+u, up+v, .009];
      for (let k=0;k<3;k++) pad[k]=T.MathUtils.lerp(pad[k],target[k],load);
    });
    return pad;
  });
}

export function archiveGesture(seconds) {
  const wrist = palm(seconds);
  return { wrist, tips:guide(seconds,wrist) };
}

export async function record({ renderer, room, world, panes, sparks, camera, lens, grown, glass, touched, bronze, astronomer, ahead }) {
  const place = new T.Matrix4().makeRotationY(-.10).setPosition(...at), rack = new T.Mesh(grown.rack, bronze), photos = await album('listen', 'simulation', 'tide');
  rack.applyMatrix4(place);
  rack.castShadow = rack.receiveShadow = true;
  const light = new T.SpotLight(0xffa04e, 30, 6, .85, .8, 2), glow = new T.PointLight(0xff9c48, 1.3, 5, 2), shine = globe(0xffa552, 16, .05), from = new T.PointLight(0x69d4ff, 9.2, 3.5, 2);
  light.position.set(...lamp);
  light.target.position.set(...at);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -.0005;
  // It stands low at the left behind the rack, where one can see it, so ribs, plates and wing get a golden edge.
  glow.position.set(at[0]-1.02, at[1]-.30, at[2]-.34);
  shine.position.copy(glow.position);
  from.position.set(at[0]+.75, at[1]+.70, at[2]+1.35);
  world.add(shine, from, rack, light, light.target, glow);
  const around = await roomSeenInTime(renderer, world, [at[0], at[1], at[2]+.5]), shadow = shadowOf(astronomer.root, lamp, at, 50);
  // Three accounts, and beside them two plates that have stood there for long.
  const plates = [-2, -1, 0, 1, 2].map(n => {
    const old = Math.abs(n)>1;
    const plate = createPlate({ lens, shape:old ? glass.plate : glass.clean, touched, around:around.texture, contacts:old ? 0 : 3, fineWriting:true }), look = plate.look;
    plate.shadeBy(shadow);
    look.rim.value.setRGB(2.8, 1.48, .44).multiplyScalar(old ? .5 : 1);
    look.mist.value.setRGB(.55, .30, .10);
    look.lampLight.value.setRGB(.012, .007, .004);
    const written = [plate.write(pageOfSigns(500+n, [-.138, -.140, .138, old ? .140 : -.039], .0098), 0, { ink:pale, speck:.0001 })];
    if (!old) written.push(plate.write(pageOfSigns(520+n, [-.138, .112, .138, .142], .0098), .002, { ink:pale, speck:.0001 }));
    for (const page of written) page.material.uniforms.flood.value.setScalar(old ? .12 : .69);
    const photo = old ? undefined : plate.hang(photos[n+1], [0, .038], [.268, .151], .001);
    panes.add(plate.pane);
    sparks.add(plate.sparks);
    return { n, plate, photo, written };
  });
  let shown = false;
  ahead.push(renderer => { if (shown) shadow.draw(renderer); });
  const moved = new T.Matrix4(), hand = workingHand(astronomer,place), warm = new T.Color(1, .55, .2).multiplyScalar(1.0), dim = new T.Color(.004, .009, .010), water = new T.Color(.010, .084, .202);
  // In the rough skin the three active plates merge into one soft source.
  const bank = new T.Matrix4().makeTranslation(0, drawn/2, 0).premultiply(place);
  glassLight(astronomer, bank, { wide:2*step+.30, high:.30+drawn, thick:.018 }, .66);

  function update({ seconds, time }) {
    room.illuminate(warm, dim, water);
    stand(camera, way(seconds), place);
    const { wrist, tips } = archiveGesture(seconds);
    for (const { n, plate, photo, written } of plates) {
      const i = n+1, up = photo ? lifted(i, seconds) : 0;
      moved.makeTranslation(n*step, up, 0).premultiply(place);
      plate.stand(moved, camera);
      plate.look.lampFrom.value.set(...lamp).applyMatrix4(moved.clone().invert());
      if (!photo) continue;
      holds[2-i].forEach((finger,role) => {
        const [x,y,z] = tips[finger];
        plate.contact(role,[x-n*step,y-up,z],seconds-landing(2-i,role));
      });
      // A narrow beam crosses the inscriptions as the lower edge couples
      // to the rack. The bronze contact leaves a warm edge on seated plates.
      const since = seconds-home[2-i], seat = ease(-.3, .5, since);
      const scan = ease(-.32, .67, since);
      plate.look.sheet.value.set((scan-.5)*.061, .026, .14, .0048);
      plate.look.sheetLight.value.setRGB(.22, 1.52, 3.15).multiplyScalar(4*scan*(1-scan));
      plate.look.rim.value.setRGB(2.8+1.95*seat, 1.48+.72*seat, .44+.08*seat);
      photo.material.uniforms.flood.value.setScalar(.86+.46*seat);
      for (const page of written) page.material.uniforms.flood.value.setScalar(.40+.38*seat);
    }
    hand(time,wrist,tips);
    astronomer.face(aside);
  }
  const parts = [rack, light, glow, shine, from, ...plates.flatMap(({ plate }) => [plate.pane, plate.sparks])];
  return { update, show(on) { shown = on; for (const part of parts) part.visible = on; }, dispose() { around.dispose(); shadow.dispose(); } };
}

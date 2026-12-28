// The archive in the lantern: three plates, in each the account of one of the three schools. The one with the three ivory spots presses them home into their places, one after the other.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { layHand } from './glass-hand.mjs';
import { globe } from './glass-metal.mjs';
import { roomSeenInTime, shadowOf } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { stand, track } from './glass-track.mjs';
import { album } from './photos.mjs';
import { ease } from './sea.mjs';

/** Where the rack stands, how far apart its places are (glass_grown.py), and the lamp that lights it. */
const at = [-1.2, -.35, 1.6], step = .345, lamp = [-3.0, -.80, 2.2], pale = [.36, .66, 1];
/** Seconds of the shot at which each plate has come to rest, while she says "put all three accounts in the archive". Before that one sees the three alone. */
const home = [3.35, 4.45, 5.55], drawn = .085;
/** How far a plate still stands out. It goes down with the hand, and the right one is the first. */
const slide = [.95, .60, .60];
const lifted = (i, seconds) => drawn*(1-ease(home[2-i]-slide[2-i], home[2-i], seconds));

const way = track([[0, -.34, .30, 1.90, -.30, .06, 0, 34, 13, .015], [2.7, -.46, .27, 1.74, -.44, .10, 0, 34, 13, .012], [5.4, .02, .17, 1.42, -.10, .05, 0, 34, 13, .005], [8.6, .06, .09, 1.14, .0, .02, 0, 34, 13, 0]]);
/** The middle of the palm before the rack: it goes from one plate to the next, slides down with it, and leaves to the left. */
// Centre the pads on each plate, with the palm a forefinger's length to
// the left. Lift the wrist clear of the ribs between successive presses.
const press = .08, low = press-drawn;
const palm = track([
  [0, -.68, -.45, .38], [1.40, -.27, -.34, .32], [2.04, step-.20, .15, .21],
  ...home.flatMap((end, i) => {
    const x = (1-i)*step-.30, z = [.137, .129, .125][i];
    return [[end-slide[i], x, press, z], [end, x, low, z], [end+.25, x-.5*step, press-.012, .192]];
  }),
  [8.2, -step-1.2, .10, .32],
]);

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
    const plate = createPlate({ lens, shape:Math.abs(n) > 1 ? glass.plate : glass.clean, touched, around:around.texture }), old = Math.abs(n) > 1, look = plate.look;
    plate.shadeBy(shadow);
    look.rim.value.setRGB(2.8, 1.48, .44).multiplyScalar(old ? .5 : 1);
    look.mist.value.setRGB(.55, .30, .10);
    look.lampLight.value.setRGB(.012, .007, .004);
    const written = [plate.write(pageOfSigns(500+n, [-.138, -.140, .138, old ? .140 : -.030], .0098), 0, { ink:pale, speck:.0001 })];
    if (!old) written.push(plate.write(pageOfSigns(520+n, [-.138, .112, .138, .142], .0098), .002, { ink:pale, speck:.0001 }));
    for (const page of written) page.material.uniforms.flood.value.setScalar(old ? .12 : .69);
    const photo = old ? undefined : plate.hang(photos[n+1], [0, .038], [.268, .151], .001);
    panes.add(plate.pane);
    sparks.add(plate.sparks);
    return { n, plate, photo };
  });
  let shown = false;
  ahead.push(renderer => { if (shown) shadow.draw(renderer); });
  const moved = new T.Matrix4(), hand = new T.Vector3(), warm = new T.Color(1, .55, .2).multiplyScalar(1.0), dim = new T.Color(.004, .009, .010), water = new T.Color(.010, .084, .202);

  function update({ seconds, time }) {
    room.illuminate(warm, dim, water);
    stand(camera, way(seconds), place);
    for (const { n, plate, photo } of plates) {
      const i = n+1, up = photo ? lifted(i, seconds) : 0;
      moved.makeTranslation(n*step, up, 0).premultiply(place);
      plate.stand(moved, camera);
      plate.look.lampFrom.value.set(...lamp).applyMatrix4(moved.clone().invert());
      if (!photo) continue;
      // A narrow beam crosses the inscriptions as the lower edge couples
      // to the rack. The bronze contact leaves a warm edge on seated plates.
      const since = seconds-home[2-i], seat = ease(-.3, .5, since);
      const scan = ease(-.32, .67, since);
      plate.look.sheet.value.set((scan-.5)*.061, .026, .14, .0048);
      plate.look.sheetLight.value.setRGB(.22, 1.52, 3.15).multiplyScalar(4*scan*(1-scan));
      plate.look.rim.value.setRGB(2.8+1.95*seat, 1.48+.72*seat, .44+.08*seat);
      photo.material.uniforms.flood.value.setScalar(.86+.46*seat);
    }
    const { root } = astronomer, [x, y, z] = palm(seconds);
    root.visible = true;
    hand.set(x, y, z).applyMatrix4(place);
    // It comes from the left with its back to us, so the wing with the three spots stands over the plates.
    layHand(root, 'left', hand, [1, -.06, -.04], [0, .10, 1]);
    astronomer.swim(time*.7, { energy:.15, glide:.5, left:.97, right:0, spread:.5, palm:.24 });
    root.updateMatrixWorld(true);
  }
  const parts = [rack, light, glow, shine, from, ...plates.flatMap(({ plate }) => [plate.pane, plate.sparks])];
  return { update, show(on) { shown = on; for (const part of parts) part.visible = on; }, dispose() { around.dispose(); shadow.dispose(); } };
}

import { coreAt } from './core-light.mjs';
import { lightLoss } from './count.mjs';
import { driveAt, filmAt } from './jump-drive.mjs';
import { sceneTime, timing } from './edit.mjs';
import { goldenShare, hologramLight } from './holo-cues.mjs';
import { launchLight } from './launch.mjs';
import { orbitCamera } from './orbit-shots.mjs';
import { starInPicture } from './orbit-view.mjs';
import { bridgeSun, directLoss, dockSun, skyLoss } from './scene-sun.mjs';

// Positions in the 16:9 frame, measured from the top left. The face looks
// into cabin fill. The stronger source behind it catches hair and shoulders.
const lights = {
  yard:      { x:dockSun[0]/1672, y:dockSun[1]/941, key:[1.1,.70,.32], fill:[.76,.75,.78] },
  lost:      { x:1.1, y:.42, key:[.92,.68,.43], fill:[.79,.85,.94] },
  departure: { x:.87, y:.42, key:[1,.71,.43], fill:[.83,.85,.89] },
  signal:    { x:.25, y:.17, key:[1,.68,.38], fill:[.84,.81,.8] },
  jump:      { x:.87, y:.31, key:[1,.49,.24], fill:[.85,.77,.95] },
  bridge:    { x:bridgeSun[0]/1600, y:1-bridgeSun[1]/900, key:[1,.66,.37], fill:[.76,.82,.93] },
  orders:    { x:.84, y:.37, key:[1,.66,.37], fill:[.8,.83,.9] },
  fans:      { x:.84, y:.37, key:[1,.66,.37], fill:[.8,.83,.9] },
  blackout:  { x:.18, y:.1, key:[.96,.26,.12], fill:[.78,.63,.65] },
  console:   { x:.40, y:.40, key:[.46,.86,.92], fill:[.82,.68,.55] },
  core:      { x:.48, y:.34, key:[.27,.82,1], fill:[.72,.84,.93] },
};
// Around the ship the star gives the light, wherever it stands in the picture, and the
// green ocean below throws some of it back. On the deck its lamps help, and in the shadow
// of the ringed planet nothing is left but the glow of the lava.
const bySea = [.68,.84,.84];
const outside = {
  hull:{ fill:bySea }, sweep:{ key:[1.02,.70,.40], fill:[.60,.72,.78] }, shell:{ key:[1.16,.80,.44], fill:[.86,.78,.70] }, orbit:{ fill:bySea },
  hangar:{ fill:[.84,.82,.78] }, launch:{ fill:bySea }, rings:{ fill:[.88,.66,.56], dark:[.62,.44,.42] },
};
function starlit(shot, time) {
  const { key = [1.08,.75,.43], fill, dark = fill } = outside[shot.scene];
  const view = orbitCamera(shot.scene,sceneTime(shot.id,time+timing(shot.id).lead/1000)), { free = 1 } = view;
  const [x, y] = starInPicture({ ...view, free:1 });
  return { x:x/1672, y:y/941, key:key.map(v => v*free), fill:blend(dark,fill,free) };
}

// The gold of the jump drive, as strong as the source it takes over from.
const fieldGlow = [1.05,.72,.33];
// What the one point of the scanner sheds on whoever stands before it.
const pointLight = [.72,.48,.24];
const blend = (from, to, share) => from.map((v,i) => v+share*(to[i]-v));

// The hull takes the Sun off the crew in the dock, and the sunrise brings it
// back in orbit. Between the two the cut has only one soft light to pass on.
function sourceLight(shot, time) {
  if (outside[shot.scene]) return starlit(shot,time);
  const { scene } = shot, { x, y, key, fill } = lights[scene] ?? lights.bridge;
  if (shot.id === 'shipyard') {
    const { sunlight } = launchLight(shot.id,time);
    return { x, y, key:key.map(c => c*sunlight), fill };
  }
  if (shot.id === 'preface') {
    const { sunrise, settled } = launchLight(shot.id,time);
    const dock = lights.yard;
    return { x:dock.x+settled*(x-dock.x), y:dock.y+settled*(y-dock.y),
      key:key.map(c => c*sunrise), fill:blend(dock.fill,fill,settled) };
  }
  if (shot.id === 'crossing' && shot.scene === 'jump') {
    // The rings shine in through the windows of the bridge.
    const { aft, fore } = driveAt(filmAt(time));
    return { x, y, key:blend(key,fieldGlow,.35*aft+.3*fore), fill };
  }
  if (scene === 'console') {
    // The hologram lights him: brighter while the wave runs, then less and less, and in the end only one golden point.
    const now = sceneTime(shot.id,time+timing(shot.id).lead/1000), glow = asPainted(hologramLight(now)), gold = goldenShare(now);
    return { x, y, key:blend(key.map(c => c*glow),pointLight,gold), fill:fill.map(c => c*(.6+.4*glow)) };
  }
  if (shot.id === 'kite') {
    // Until the core is on, only the lamps of the hall light her.
    const { hall } = coreAt(time);
    return { x, y, key:key.map(c => c*(.52+.48*hall)), fill:fill.map(c => c*(.9+.1*hall)) };
  }
  return { x, y, key, fill };
}

// The portraits are lit in the encoded colours of the painting, where half of
// the light is not half of the value. Without this a face would lose three
// quarters of its light when the star loses half.
const asPainted = light => light**(1/2.2);

// Match the window crop, including the shorter camera above phone captions.
// Calculate in portrait-local coordinates before the right-hand camera flips.
function lightOn(shot, time, { width, height, inset, size, anchor, mirrored }) {
  const scene = shot.scene;
  const { x, y, key, fill } = sourceLight(shot,time);
  const vertical = width <= height;
  const phone = width <= .75*height;
  const dock = phone && (scene === 'yard' || scene === 'departure');
  const framed = phone && (scene === 'lost' || scene === 'bridge');
  const close = scene === 'signal' || scene === 'blackout';
  const limit = dock ? .72*width : framed ? .96*width : height;
  const gate = vertical ? Math.min(.55*height,limit) : height;
  const scale = Math.max(width/16, gate/9);
  const focus = close ? (vertical ? .84 : .68) : scene === 'lost' ? .36
    : framed ? .53 : vertical && scene === 'jump' ? .71 : .5;
  const top = dock ? Math.max(0,Math.min(.12*height,.29*height-.31*width))
    : framed ? .20*width : vertical || close ? 0 : .4*(height-9*scale);
  const sourceX = (width-16*scale)*focus + x*16*scale;
  const dx = (mirrored ? width-sourceX : sourceX) - (inset+.51*size);
  const dy = top + y*9*scale - (anchor-.55*size);
  const distance = Math.max(1,Math.hypot(dx,dy));
  // The distant signal in the Earth shot cannot light the crew. On her orbit
  // around the star the plates take the light from their faces too.
  const shade = scene === 'bridge' || outside[scene] ? lightLoss(shot,time) : 0;
  return {
    direction:[dx/distance,dy/distance],
    key:shade ? key.map(c => c*asPainted(1-directLoss*shade)) : key,
    fill:shade ? fill.map(c => c*asPainted(1-skyLoss*shade)) : fill,
  };
}

// Earth stays in the picture after this cut and turns into the photograph of a
// front page. Somebody who stays keeps the light of the orbit until the paper
// is behind them. In seconds after the cut.
const relit = { shipyard:{ from:'lost', begins:.35, ends:2.05 } };

// The source goes around to its new place instead of fading out here and in there.
function turned([x0,y0], [x1,y1], share) {
  const from = Math.atan2(y0,x0), way = Math.atan2(y1,x1)-from;
  const angle = from+share*Math.atan2(Math.sin(way),Math.cos(way));
  return [Math.cos(angle),Math.sin(angle)];
}

/**
 * The light on a portrait. `joined` says that the person in it was already on
 * screen in the shot before.
 */
export function portraitLight(shot, time, frame, joined = false) {
  const light = lightOn(shot,time,frame);
  const change = joined && relit[shot.id];
  if (!change) return light;
  const x = (time+timing(shot.id).lead/1000-change.begins)/(change.ends-change.begins);
  if (x >= 1) return light;
  const before = lightOn({ id:change.from, scene:change.from },time,frame);
  if (x <= 0) return before;
  const share = x*x*(3-2*x);
  return {
    direction:turned(before.direction,light.direction,share),
    key:blend(before.key,light.key,share), fill:blend(before.fill,light.fill,share),
  };
}

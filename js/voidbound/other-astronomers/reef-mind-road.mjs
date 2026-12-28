// The road of moving water in the shot 'mind'. Travellers approach a fallen slab as the hoops turn to lead them around it.
// Everything is a function of the seconds of the shot. js/reef-road.mjs calls STEER, RIDE and FLOW.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { builders } from './reef-road.mjs';
import { stony } from './reef-ground.mjs';
import { ease, sequence } from './sea.mjs';

const falls = 8.5, deep = 11.8, from = 24, to = 90, block = 47, up = new T.Vector3(0,1,0);
/** The new way between the places FROM and TO. tools/models/mind_net.py leads the last line of light along the same course. */
const course = [[15,-2.6,61.5],[20,-.4,56.5],[25.5,1.3,51],[29.5,2.3,44],[31,2.4,37],[29.5,1.9,30],[25,.6,23],[18.5,-1.4,15.5]].map(p => new T.Vector3(...p));
/** Seconds of the shot: when the first hoop turns, how long each takes, and when the first travellers go on. */
const turns = 7.6, takes = 2.4, wave = 1.2, freed = 8.5, since = 7.84;

export function newRoad(line, length) {
  const built = place => { const t = T.MathUtils.clamp(place/length, 0, .9999)*(line.length-1), i = Math.floor(t); return new T.Vector3(...line[i]).lerp(new T.Vector3(...line[i+1]), t-i); };
  const curve = new T.CatmullRomCurve3([built(from-9), built(from), ...course, built(to), built(to+9)], false, 'centripetal'), parts = 400, all = curve.getSpacedPoints(parts);
  // Of the evenly spaced points only those between the two junctions are the new way.
  const nearest = p => all.reduce((best, q, i) => q.distanceToSquared(p) < all[best].distanceToSquared(p) ? i : best, 0), first = nearest(built(from)), last = nearest(built(to)), at = new T.Vector3();
  return seconds => (place, point) => {
    if (place <= from || place >= to) return;
    const part = (place-from)/(to-from), begins = turns+wave*part, turned = ease(begins, begins+takes, seconds);
    if (!turned) return;
    const t = first+part*(last-first), i = Math.min(parts-1, Math.floor(t));
    // Ease the deflection to zero at both joins. The sharper return needs a second
    // hoop's length for the swimmers to bank back onto the fixed stretch.
    const bend = ease(from, from+6, place)*(1-ease(to-12, to, place));
    point.lerp(at.lerpVectors(all[i], all[i+1], t-i), turned*bend);
  };
}

/** Those already past the rock keep going. Upstream, the current runs slowly until
 *  the hoops clear the rock, then accelerates smoothly along the new channel. */
function station(index, seconds) {
  // A stride coprime to 48 mixes the four schools even when each draws only half its members.
  const load = index >= builders, rank = load ? index-builders : (17*index) % builders;
  // Split the traffic at the rock. Interleave a load every six builders upstream, four downstream.
  const beyond = load ? 6 : 3*builders/4, downstream = rank >= beyond;
  const order = downstream ? rank-beyond : rank, interval = downstream ? 4 : 6;
  const slot = load ? order*(interval+1)+interval/2 : order+Math.floor((order+interval/2)/interval);
  if (downstream) return block+7+slot*5.6+4.6*(seconds+since);

  const approach = 1.2, clear = 8.6, ramp = 1.8, t = Math.max(0, seconds-freed);
  const run = t < ramp ? t*t/(2*ramp) : t-ramp/2;
  return block-7+approach*(seconds-freed)+(clear-approach)*run-slot*3.8;
}

export function queue(length) {
  const side = new T.Vector3(), over = new T.Vector3(), origin = new T.Vector3(), look = new T.Matrix4();
  return seconds => ({ index, pose, on }) => {
    const distance = station(index, seconds), place = T.MathUtils.clamp(distance, 0, length);
    const { at, ahead } = on(place);
    // Carry the file straight on past either end instead of stacking bodies on the end hoops.
    pose.position.copy(at).addScaledVector(ahead, distance-place);
    side.crossVectors(ahead, up).normalize();
    over.crossVectors(side, ahead);
    if (index >= builders) {
      pose.position.addScaledVector(over, -.35);
      pose.quaternion.setFromUnitVectors(up, ahead);
      return;
    }
    // Drift and bank in the local plane of the hoop. Even with wings fully out, keep
    // the whole body inside the clear opening as the tunnel swings across the city.
    const phase = index*2.4, sway = Math.sin(seconds*.63+phase);
    pose.position.addScaledVector(side, .75*Math.cos(phase+.2*sway)).addScaledVector(over, .8*Math.sin(phase)+.12*sway);
    pose.scale.setScalar(Math.min(1.16, pose.scale.x));
    pose.quaternion.setFromRotationMatrix(look.lookAt(origin, ahead, up));
    pose.rotateZ(.32*Math.sin(phase)+.12*sway);
  };
}

/** The lamps of a hoop flare up while it turns, and stay a little brighter on the new way. */
export const shine = seconds => (place, load) => {
  // The loads glow from inside as soon as they are on their way again.
  if (load) return 1+1.3*ease(freed-.4, freed+1, seconds);
  if (place < from || place > to) return 1;
  const begins = turns+wave*(place-from)/(to-from);
  return 1+3.2*ease(begins, begins+takes*.8, seconds)*(1-.45*ease(begins+takes, begins+takes+3, seconds));
};

/** The change of colour travels back through the same file as the current returns. */
export const relief = seconds => ({ index }) => {
  const place = station(index, seconds);
  const light = .32*ease(3, 5, seconds)+.58*ease(freed-.3, freed+1.2, seconds-.02*Math.abs(block-place));
  return light*(1-ease(to-14, to, place));
};

/** Still water before the slab and behind it, until the stream has found its way. */
export const stream = seconds => place => {
  const runs = ease(freed-.4, freed+1.4, seconds-.012*Math.max(0, place-from));
  return place < block-9 || place > to ? Math.max(runs, place > to ? .15 : .35) : runs;
};

/** The slab, as a function of the seconds: a piece of the basin's own wall, a bundle of basalt columns that has come down and lies between two hoops. */
export async function slab(scene, line, length, rest) {
  const random = sequence(19), columns = [], position = [], normal = [], light = [], size = .66, turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(.42, .5, 1.02)), p = new T.Vector3(), n = new T.Vector3(), t = block/length*(line.length-1), centre = new T.Vector3(...line[Math.floor(t)]).add(new T.Vector3(.2,-.5,0));
  for (let i = -4; i <= 4; i++) for (let j = -1; j <= 1; j++) if (Math.abs(i)+Math.abs(j) < 5 && !(j && random() < .12)) columns.push([(i+.5*(j&1))*size*1.74, j*size*1.52, 3.7+2.1*random()-.32*Math.abs(i), 3.4+2.2*random()-.3*Math.abs(i)]);
  for (const [x, z, high, low] of columns) {
    const shape = new T.CylinderGeometry(size*.97, size*(.93+.05*random()), high+low, 6, 9, false).toNonIndexed(), tilt = [(random()-.5)*1.1, (random()-.5)*1.1], broken = [random()*7, random()*7], drift = [(random()-.5)*.05, (random()-.5)*.05];
    const at = shape.attributes.position;
    for (let k = 0; k < at.count; k++) {
      p.fromBufferAttribute(at, k);
      const end = Math.abs(p.y)/(high+low)*2;
      // Joints of the column, and slanting broken ends.
      const joint = 1-.035*Math.pow(.5+.5*Math.cos(p.y*3.9+x*5), 8);
      p.x *= joint; p.z *= joint;
      if (end > .98) {
        // Each corner of a broken end has broken a little differently, and its middle, too.
        const corner = Math.round(Math.atan2(p.z, p.x)*3/Math.PI), rim = Math.hypot(p.x, p.z) > .1;
        p.y += p.x*tilt[0]+p.z*tilt[1]+.30*Math.sin(corner*2.4+broken[p.y > 0 ? 0 : 1])*(rim ? 1 : -1.3);
        p.x *= .90; p.z *= .90;
      }
      p.set(p.x+x+drift[0]*p.y, p.y+(high-low)/2, p.z+z+drift[1]*p.y).applyMatrix4(turn).add(centre);
      position.push(...p);
      light.push(.8, .75, 0, .5);
    }
    await rest();
    shape.setAttribute('position', new T.Float32BufferAttribute(position.slice(-at.count*3), 3));
    shape.computeVertexNormals();
    for (let k = 0; k < at.count; k++) normal.push(...n.fromBufferAttribute(shape.attributes.normal, k));
  }
  const shape = new T.BufferGeometry();
  for (const [name, values, each] of [['position', position, 3], ['normal', normal, 3], ['light', light, 4]]) shape.setAttribute(name, new T.Float32BufferAttribute(values, each));
  const mesh = new T.Mesh(shape, await stony());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'mind slab';
  // It turns about its own middle when it goes down.
  shape.translate(-centre.x, -centre.y, -centre.z);
  scene.add(mesh);
  /** The hoops held it. When they have gone it sinks to the sand. */
  return (seconds, seen) => {
    mesh.visible = seen;
    const t = Math.max(0, seconds-falls), down = Math.min(deep, t < 1.6 ? 1.1*t*t : 1.1*1.6*1.6+3.52*(t-1.6)), part = down/deep;
    mesh.position.copy(centre).y -= down;
    mesh.rotation.set(.12*part, .10*part, .38*part);
  };
}

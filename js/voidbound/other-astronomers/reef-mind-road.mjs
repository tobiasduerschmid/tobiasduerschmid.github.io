// The road of moving water in the shot 'mind': a slab has sunk across it, travellers wait, and then hoop after hoop turns until the stream runs another way.
// Everything is a function of the seconds of the shot. js/reef-road.mjs calls STEER, RIDE and FLOW.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { builders } from './reef-road.mjs';
import { stony } from './reef-ground.mjs';
import { ease, sequence } from './sea.mjs';
import { createSwimmer } from './swimmer.mjs';

const falls = 8.5, deep = 11.8, speed = 4.6, faster = 9, gathers = 2.8, from = 24, to = 90, block = 47, up = new T.Vector3(0,1,0);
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
    point.lerp(at.lerpVectors(all[i], all[i+1], t-i), turned);
  };
}

/** How the travellers wait: some lie in the hoops and look at the slab, most circle beside them. Then one after the other goes on. */
export function queue(length, { count = builders, last = count, seed = 77, lined = 8, shift = 0 } = {}) {
  const random = sequence(seed), here = new T.Vector3(), side = new T.Vector3(), over = new T.Vector3(), way = new T.Vector3(), look = new T.Matrix4(), turn = new T.Quaternion(), none = new T.Vector3();
  const waits = Array.from({ length:count+20 }, (_, i) => {
    // LINED of them lie in the hoops, by threes and well apart, and look at the slab.
    const nth = (i-1)/4, inside = Number.isInteger(nth) && nth < lined, row = Math.floor(nth/3), place = inside ? 42.4-2.7*row : 8+35*Math.pow(random(), .6);
    return { place, inside, away:inside ? 1.75 : 4.4+random()*5,
      // Nobody waits at the left, where the child and the grown one come down in the shot before, nor at the right, where the stone stands.
      angle:inside ? nth*2.094+.7*row : place < 32 ? random()*.9+.8 : -1.2+random()*3.2,
      radius:1.6+random()*2.2, pace:(random() < .5 ? -1 : 1)*(.22+random()*.16), start:random()*7, bob:random()*7 };
  });
  // On the road they swim by threes, one group well behind the other, in the order in which they have waited. Whoever is ahead is a little faster, so the row opens.
  const moving = waits.map((wait, i) => [wait, i]).filter(([, i]) => i < last && i % 4).map(([wait]) => wait).sort((a, b) => a.place-b.place), groups = Math.ceil(moving.length/3);
  moving.forEach((wait, i) => { const group = Math.floor(i/3); Object.assign(wait, { slot:4+50*(group+shift)/groups+.9*(i % 3), lane:(i % 3)*2.094+group*1.3, off:1.15+.8*((wait.bob*7.3) % 1), speed:faster*(.72+.42*group/groups) }); });
  const gone = (speed, t) => speed*(t < gathers ? t*t/(2*gathers) : t-gathers/2);
  /** ON is the road's own way of finding a place on it. Whoever brings travellers of his own needs it, too. */
  const ride = (seconds, time) => ({ place, index, pose, on }) => {
    ride.on = on;
    // Where he was at the beginning of the shot before, in which the road is already blocked.
    const load = index >= count, first = (((place-speed*(seconds+since)) % length)+length) % length, wait = waits[index];
    // Every fourth had passed the slab long ago and is on his way, until he leaves the road at its end. The others wait.
    if (load ? first > block+4 : index % 4 === 0) { if (first < block+4 || place < first) pose.scale.setScalar(0); return; }
    const goes = freed-.6+.022*Math.abs(44-wait.place)+.3*(wait.bob % 1), run = Math.max(0, seconds-goes), joins = ease(0, 1.9, run);
    // On the road he gets faster and faster, with the water.
    const { at, ahead } = on(load ? Math.min(43, 24+(index-count)*3)+gone(faster*.9, Math.max(0, seconds-freed-.2)) : wait.slot+gone(wait.speed, run));
    if (load) { pose.position.set(at.x, at.y-.5+.15*Math.sin(time*.5+wait.bob), at.z); turn.setFromUnitVectors(up, way.copy(ahead)); pose.quaternion.copy(turn); return; }
    const own = pose.quaternion.clone();
    // His place in the stream, as the road itself would have put him there.
    side.crossVectors(ahead, up).normalize(); over.crossVectors(side, ahead);
    const { lane, off } = wait, lies = here.copy(at).addScaledVector(side, Math.cos(lane)*off).addScaledVector(over, Math.sin(lane)*off).clone();
    look.lookAt(none, way.copy(ahead), up); own.setFromRotationMatrix(look).multiply(turn.setFromAxisAngle(way.set(0,0,1), .5*Math.sin(wait.bob*3)));
    // His circle beside the road as it was built.
    const spot = on(wait.place), centre = here.copy(spot.at); side.crossVectors(spot.ahead, up).normalize(); way.copy(spot.ahead);
    centre.addScaledVector(side, Math.cos(wait.angle)*wait.away).addScaledVector(up, Math.sin(wait.angle)*wait.away*.75+.3*Math.sin(time*.4+wait.bob));
    const turned = wait.start+wait.pace*time, c = Math.cos(turned), s = Math.sin(turned), sense = Math.sign(wait.pace);
    if (wait.inside) { look.lookAt(none, way, up); turn.setFromRotationMatrix(look); }
    else { centre.x += c*wait.radius; centre.z += s*wait.radius; look.lookAt(none, way.set(-s*sense, .06*Math.sin(time*.5+wait.bob), c*sense), up); turn.setFromRotationMatrix(look).multiply(new T.Quaternion().setFromAxisAngle(way.set(0,0,1), -.42*sense)); }
    pose.position.copy(centre).lerp(lies, joins);
    pose.quaternion.copy(turn).slerp(own, joins);
  };
  return ride;
}

/** The lamps of a hoop flare up while it turns, and stay a little brighter on the new way. */
export const shine = seconds => (place, load) => {
  // The loads glow from inside as soon as they are on their way again.
  if (load) return 1+1.3*ease(freed-.4, freed+1, seconds);
  if (place < from || place > to) return 1;
  const begins = turns+wave*(place-from)/(to-from);
  return 1+3.2*ease(begins, begins+takes*.8, seconds)*(1-.45*ease(begins+takes, begins+takes+3, seconds));
};

/** Whoever is free to go says so with his skin. */
export const relief = seconds => ({ place }) => place > to ? 0 : .9*ease(freed-.3+.02*Math.abs(44-place), freed+1.2, seconds);

/** More who wait. The road alone brings too few for the hour at which everybody is on his way. */
export function others(scene, length, many = 8) {
  const school = createSwimmer({ schoolSize:many, seed:61 }), pose = new T.Object3D(), ride = queue(length, { count:1000, last:many*4, seed:13, lined:0, shift:.5 });
  school.mesh.frustumCulled = false;
  school.root.name = 'mind others';
  scene.add(school.root);
  return ({ seconds, time, on, fineness }) => {
    // A small computer has enough with those of the road.
    school.root.visible = Boolean(on) && fineness > 0;
    if (!school.root.visible) return;
    school.draw(fineness === 2 ? 1 : 0);
    school.swim(time*.4, { energy:.14 });
    const place = ride(seconds, time), speaks = relief(seconds)({ place:30 });
    for (let i = 0; i < many; i++) {
      pose.scale.setScalar(1.1+.2*((i*.37) % 1));
      place({ place:0, index:i*4+1, pose, on });
      pose.updateMatrix();
      school.mesh.setMatrixAt(i, pose.matrix);
      school.say(i, speaks);
    }
    school.mesh.instanceMatrix.needsUpdate = true;
  };
}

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

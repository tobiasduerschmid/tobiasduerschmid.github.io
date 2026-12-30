import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createCast } from './archive-lock-cast.mjs';
import { createFan } from './archive-lock-fan.mjs';
import { createPanes, createPlates, petalOf } from './archive-lock-glass.mjs';
import { ceilingPanes, dustSheet, floorPanes, plateStands, seen, wallPanes } from './archive-lock-shapes.mjs';
import { pagesOf } from './archive-pages.mjs';
import { there } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { fullyOpen, hangs, lock, ring } from './glass-lock-measures.mjs';
import { gloveInTheRoom, lockTimes } from './glass-lock.mjs';
import { real } from './glass-measures.mjs';
import { begins, when } from './glass-scenes.mjs';

// The lock of the archive for clip 4's lens: a lantern of glass and bronze that hangs under the clear floor. At first we are in it, the light is hard, and nothing is in the room but the two, and dust on the floor. Then the gas comes, sweeps the dust from the floor, and with it one sees the
// light on its way. At last its floor opens like a flower, and we look up into it from the dark. The dust in the gas is in archive-dust.mjs, the beams are in archive-air.mjs, and who is where is in glass-lock.mjs and in the files of the way in.

// --- The dust on the floor -----------------------------------------------------------------------------------------------------------------
const dustLook = `
  varying vec3 vFlat; uniform float after;
  float chance_(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float soft_(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(chance_(i),chance_(i+vec2(1.,0.)),f.x),mix(chance_(i+vec2(0.,1.)),chance_(i+1.),f.x),f.y); }
  float heap(vec2 p) { return .5*soft_(p*9.)+.27*soft_(p*31.)+.14*soft_(p*120.)+.09*soft_(p*420.); }`;
const dustLies = `
  { vec2 p=vFlat.xy; float r=length(p), pixel=length(fwidth(p)), here=heap(p);
    // The gas runs in from the slots along the floor and takes the dust with it. A little stays in the corners.
    float front=${real(ring.inner)}-1.35*(1.-exp(-max(after,0.)*1.25))-.16*max(after,0.), gone=smoothstep(-.06,.09,r+.22*(here-.5)-front)*step(0.,after), covers=(1.-gone*.985)*smoothstep(.22,.46,here);
    vec2 e=vec2(.0016,0.), rises=vec2(heap(p+e.xy)-here,heap(p+e.yx)-here)/e.x*.010*covers*smoothstep(.012,.002,pixel); normal=normalize(normal-(viewMatrix*vec4(rises.x,0.,rises.y,0.)).xyz);
    // Where it lies thin one sees single grains.
    float grain=mix(chance_(floor(p*1300.)),.5,smoothstep(.0005,.0014,pixel)); diffuseColor=vec4(vec3(.33,.31,.285)*(.6+.7*here),smoothstep(-.10,.14,covers-.10-.80*grain)); if (diffuseColor.a < .01) discard; }`;
/** The dust that has come in with them, on every petal of the floor. SHARED has `turns`, how far each petal hangs down, and `after`, for how long the gas has been streaming in. */
function createDustSheet(shared) {
  const material = new T.MeshStandardMaterial({ roughness:1, transparent:true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${petalOf} varying vec3 vFlat;`).replace('#include <begin_vertex>', `vec3 transformed=onPetal(position); { float far_=lies.x*${real(ring.inner)}; vFlat=vec3(way.x*far_-way.y*lies.y,-(way.y*far_+way.x*lies.y),0.); }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${dustLook}`).replace('#include <normal_fragment_maps>', dustLies);
  };
  const mesh = new T.Mesh(dustSheet(), material);
  Object.assign(mesh, { renderOrder:4, receiveShadow:true, frustumCulled:false });
  return mesh;
}

// --- What the metal mirrors ---------------------------------------------------------------------------------------------------------------
/** Where her lamp lights the dust on the floor. That is the second light in this room: from there it goes up to everybody. */
const pool = [.30, .02, -.34];
/** What is around somebody, as bronze sees it: in the middle of the lock the bright pool on the floor, the lamp that he holds up, two white suits, and blue night; and UNDER it, at the mouth of the ring, the gas on which its light falls, both of them with their lamps, and else the dark. */
function surroundings(renderer, under = false) {
  const scene = new T.Scene(), painter = new T.PMREMGenerator(renderer);
  function lit(shape, place, strong) {
    const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ color:new T.Color(.78, .89, 1).multiplyScalar(strong), side:T.DoubleSide }));
    mesh.position.copy(there(place));
    scene.add(mesh);
  }
  scene.background = new T.Color(...(under ? [.0010, .0022, .0060] : [.0012, .0030, .0085]));
  if (under) {
    lit(new T.CircleGeometry(1.9, 32).rotateX(-Math.PI/2), [0, -3.4, 0], .17);
    for (const [x, z] of [[-.55, .50], [.62, -.30]]) { lit(new T.SphereGeometry(.05, 12, 8), [x, -1.9, z], 11); lit(new T.CylinderGeometry(.18, .15, 1.3, 12), [1.2*x, -2.3, 1.2*z], .05); }
  } else {
    lit(new T.CircleGeometry(.30, 24).rotateX(-Math.PI/2), pool, 1.3);
    lit(new T.SphereGeometry(.05, 12, 8), [.66, 1.62, .12], 14);
    for (const [x, z] of [[-.20, -.04], [.60, .56]]) lit(new T.CylinderGeometry(.17, .15, 1.2, 12), [x, .85, z], .035);
  }
  const target = painter.fromScene(scene, 0, .02, 20, { size:128, position:new T.Vector3(0, under ? -.6 : 1.1, 0) });
  painter.dispose();
  scene.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); });
  return target;
}

/** The first petal gives way where she goes through, and the others follow round the ring, each so many seconds later. So long takes the fall of one, in seconds, and so fast it still is, as a share of its way in that time, when it meets its stop. */
const firstPetal = 7, later = .033, falls = 1.15, meets = .5;
/** How far a petal hangs down, in radians, so many SECONDS after it has been let go. It is of bronze: it starts slowly, gets heavy, meets its stop, gives a little and comes to rest. */
function hangsAfter(seconds) {
  const x = seconds/falls;
  if (x <= 0) return 0;
  if (x < 1) return fullyOpen*x*x*(3-meets+(meets-2)*x);
  const since = seconds-falls, sways = 16.3;
  return fullyOpen*(1+meets/falls/sways*Math.exp(-7*since)*Math.sin(sways*since));
}
/** How strong a lamp of archive-light.mjs is when nothing dims it. */
const lampFull = 46, mix = (a, b, share) => a+(b-a)*share;
/** The lock, as a part of the archive. KIT is that of archive-set.mjs. */
export async function createLock(kit) {
  const { renderer, scene, star, lamps, gas:air } = kit, root = new T.Group(), { from, gas, opens, clears, lifts } = lockTimes(), shared = { after:{ value:-9 }, turns:{ value:new Float32Array(lock.stems) }, glows:{ value:0 }, fromRoom:{ value:new T.Vector4(0, -2.0, 0, 0) }, lampsAt:{ value:lamps.map(() => new T.Vector3()) }, lampsAim:{ value:lamps.map(() => new T.Vector3()) }, lampsOn:{ value:[0, 0] }, pages:{ value:pagesOf(renderer) } };
  const around = { inRoom:surroundings(renderer), under:surroundings(renderer, true) }, cast = await createCast(kit, shared, seen), stands = plateStands(), plates = createPlates(shared, stands), dust = createDustSheet(shared);
  const over = new T.Vector3(0, .09-hangs, 0), aside = new T.Vector3(), palm = new T.Vector3(), floorLit = there(pool).add(new T.Vector3(0, .10-hangs, 0));
  // The light in this room is one of the stage, see createStar in archive-light.mjs: the only point that shines without a haze of its own.
  const lantern = star.lantern ?? scene.children.find(one => one.isPointLight && one.userData.noHaze && one !== star.bounce);
  root.name = 'lock';
  root.position.y = -hangs;
  const walls = createPanes(wallPanes(), shared, .72, .030), corners = walls.geometry.index.count, seenPlates = stands.filter(({ n }) => seen.includes(n)).length;
  const fan = createFan(shared);
  root.add(fan.mesh, cast.root, walls, createPanes(floorPanes(), shared, .30), createPanes(ceilingPanes(), shared, .55), plates, dust);
  return {
    root,
    live(seconds) {
      const time = begins+seconds, after = time-gas;
      shared.after.value = after;
      // The first petals have begun to move before we see them from below.
      const under = time >= opens, shines = under ? 1-soft(seconds, when.lampsDown-.3, when.lampsDown+.3) : 0;
      shared.turns.value.forEach((_, n, turns) => { turns[n] = hangsAfter(time-opens+.22-later*((n-firstPetal+lock.stems)%lock.stems)); });
      cast.live({ turns:shared.turns.value, whole:under });
      // While they sink away from it their lamps and its own light still show us from where they have come.
      shared.glows.value = under ? 1 : 0;
      shared.fromRoom.value.w = 1.1*shines;
      // The gas in the room glows only so much that one still sees its walls through it.
      if (under && air) air.room = .030*shines;
      cast.mirrors(around.inRoom.texture, (under ? around.under : around.inRoom).texture);
      // What stands where our camera is comes last in every list.
      plates.count = under ? stands.length : seenPlates;
      walls.geometry.setDrawRange(0, under ? Infinity : corners*seen.length/lock.stems);
      dust.visible = !under;
      // At first our eyes are used to the dark, and the star of light is all there is. Then they get used to it, and the hall around it is black again. The light in the room goes out with their lamps.
      fan.shines(mix(.78, .20, soft(time, opens+.95, opens+2.4))*shines);
      // The one light that is in the room then hangs in its middle.
      if (under && lantern) { lantern.position.set(0, -1.32, 0); lantern.intensity *= 2.2; }
      lamps.forEach(({ light }, n) => { shared.lampsAt.value[n].copy(light.position); shared.lampsAim.value[n].copy(light.target.position).sub(light.position).normalize(); shared.lampsOn.value[n] = light.intensity/lampFull; });
      // This room has no lights of its own, or everything would have to be built anew when it appears. The spill of her lamp stands for what comes back: from the lit dust on the floor, and then from her palm in his beam. That of his lamp draws a
      // thin line around him, whom one would not see in the dark behind it.
      const [{ halo:back }, { light:his, halo:spill }] = lamps, lifted = soft(time, lifts+.35, lifts+1.25), shut = 1-soft(time, opens, opens+.6);
      if (shut > 0) {
        back.position.copy(floorLit).lerp(palm.copy(there(gloveInTheRoom(time))).add(over), lifted);
        back.intensity = shut*(.30+(.13-.30)*lifted);
        spill.position.copy(his.position).addScaledVector(aside.copy(his.target.position).sub(his.position), .03);
        spill.intensity = .06*shut;
      }
      // One sees the shadows of her fingers in his beam.
      if (air && after > 0) air.sharp = lamps[1].light;
      // Her lamp has just shone into our lens. So the first thing we see is too bright, and then our eyes find their way.
      const dazzled = 1-soft(time, from, clears);
      Object.assign(scene.userData.look, { shade:.8, warmth:.1, vignette:1, exposure:1+1.6*dazzled, bloom:1+1.5*dazzled });
    },
    dispose() { for (const one of [around.inRoom, around.under, cast]) one.dispose(); root.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); }); },
  };
}

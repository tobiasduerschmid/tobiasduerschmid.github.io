// The first plate on the reading bench of the ship, and the way into it. One camera goes from the glass into the writing and through it to the photographs: the shots `glass` and `library`.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { pictures } from './library/library-valley-pictures.mjs';
import { model, picture } from './assets.mjs';
import { angle, createDive, engravingLight, entry, moonVisible, photographs, wayInside } from './glass-dive.mjs';
import { macroLens } from './glass-lens.mjs';
import { shining, worn } from './glass-metal.mjs';
import { createMoon } from './glass-moon.mjs';
import { roomSeenInTime } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { numberAt, pageOfSigns } from './glass-signs.mjs';
import { stand, track } from './glass-track.mjs';
import { album } from './photos.mjs';
import { ease } from './sea.mjs';

const pale = [.24, .81, 1.16], gold = [1.26, .68, .21];
/** Under the drawing stand the numbers of four pictures that they had found on the stones. Kite finds them one after the other: so far from the middle, and so high. */
const row = { names:['big', 'little', 'water', 'light'], x:i => -.112+.068*i, y:-.121 };
/** How glass_drawing.py has written its numbers. */
const units = { metre:.000005, strong:1/8000 };
/** All times in this file and in glass-dive.mjs are those of one clock, on which the two shots begin like this. The film may begin them whenever it wants. */
const began = { glass:11.39, library:22.49 };
// Stop down while looking along the inscription. Adjacent rows share
// the focus band, then the iris opens again for the four index symbols.
const way = track([
  [11.30, -.128, .012, .046, -.072, .062, .005, 30, 7.9, .05],
  [14.10, -.118, -.040, .050, -.056, .012, .003, 30, 5.4, .02],
  [16.25, -.118, -.172, .094, -.086, -.114, .001, 30, 4.4, .03],
  [17.75, .040, -.176, .112, .062, -.113, .001, 30, 5.2, .01],
  [18.45, .060, -.190, .230, .026, -.085, .001, 30, 8, .02],
  [19.75, .060, -.060, .600, .030, -.004, 0, 30, 15, 0],
  [21.45, .010, -.020, .555, .022, -.001, 0, 30, 15, 0],
  [21.95, -.004, -.008, .330, .004, .003, 0, 31, 9, 0],
  [22.30, -.022, .006, .130, -.022, .010, 0, 34, 4, 0],
  [22.62, ...entry, .045, ...entry, .002, 39, 1.5, 0],
  [22.95, ...entry, .013, ...entry, .004, angle, .22, 0],
]);

/** The same row while the camera is in the glass. */
function inside(time) {
  const unit = .00045, [x, y, z, sharp] = wayInside(time), next = wayInside(time+.45), at = [entry[0]+x*unit, entry[1]+y*unit, z/1000];
  // It looks a little ahead to where it goes, as somebody does who walks through a street.
  const turn = .30*(next[0]-x)*unit, tilt = .30*(next[1]-y)*unit;
  return [...at, at[0]+turn, at[1]+tilt, at[2]-sharp/1000, angle, .055+.165*(1-ease(22.95, 23.6, time)), 0];
}

/** Points from a file, and which of them belong together. */
async function points(name) {
  const [ranges, bytes] = await Promise.all([fetch((fileRoot + 'models/')+name+'.json').then(r => r.json()), fetch((fileRoot + 'models/')+name+'.bin').then(r => r.arrayBuffer())]);
  return { ranges, cloud:([first, many]) => new T.InstancedBufferAttribute(new Int16Array(bytes, first*8, many*4), 4) };
}
async function drawing() {
  const { ranges, cloud } = await points('glass-drawing');
  return cloud(ranges.drawing);
}
async function leaves() {
  const { ranges, cloud } = await points('glass-leaves');
  return ranges.leaves.map(cloud);
}

/** The metal mirrors the room, too. */
function mirrored(renderer, world, picture) {
  const generator = new T.PMREMGenerator(renderer), before = renderer.getRenderTarget();
  world.environment = generator.fromCubemap(picture).texture;
  generator.dispose();
  renderer.setRenderTarget(before);
}

async function bench(world) {
  const [parts, marks] = await Promise.all([model('glass-bench'), picture('glass-metal')]);
  const metal = worn(marks, { envMapIntensity:.9 }), put = (shape, material, into = world) => into.add(new T.Mesh(shape, material)) && into.children.at(-1);
  for (const name of ['bench', 'room']) { const part = put(parts[name], metal); part.castShadow = name === 'bench'; part.receiveShadow = true; }
  put(parts.lights, shining(3.2));
  put(parts.far, shining(5));
  const lamp = new T.Group(), slit = shining(1);
  put(parts.lamp, metal, lamp);
  put(parts.slit, slit, lamp);
  lamp.matrixAutoUpdate = false;
  world.add(lamp);
  return { parts, lamp, slit, about:parts.about };
}

function lamps(world) {
  // The strip of lamps in the lid of the case is the light of this room. It stands behind the plate, so that everything on the bench has a bright edge towards it.
  const lid = new T.SpotLight(0xffac56, 8.4, 2.6, .95, .8, 2);
  lid.position.set(.42, .42, -1.02);
  lid.target.position.set(.16, -.20, -.25);
  lid.castShadow = true;
  lid.shadow.mapSize.set(2048, 2048);
  lid.shadow.bias = -.0004;
  lid.shadow.radius = 5;
  // Only the slim lamp moves here, and it throws no shadow that one could see.
  lid.shadow.autoUpdate = false;
  lid.shadow.needsUpdate = true;
  Object.assign(lid.shadow.camera, { near:.1, far:2.6 });
  const work = new T.SpotLight(0xffb870, 7.5, 3, .75, 1, 2);
  work.position.set(-1.05, .34, -.10);
  work.target.position.set(-.1, -.1, -.1);
  const far = new T.PointLight(0xff9a48, 1.7, 3.4, 2);
  far.position.set(-.2, .15, -1.25);
  const cold = new T.PointLight(0x5cd5ff, 3.1, 4, 2);
  cold.position.set(-1.7, .75, -1.3);
  // What the sheet of light throws back from the edges of the glass.
  const glass = new T.PointLight(0x74e1ff, 0, 1.2, 2);
  glass.position.set(-.1, 0, .05);
  world.add(lid, lid.target, work, work.target, far, cold, glass);
  return { glass, far, lid };
}

/** The other eleven plates stand in their case. They are far out of focus, so a clear box with bright edges is enough. */
function waiting(world, shape, { others, turn }) {
  const clear = new T.MeshPhysicalMaterial({ color:0x86b2dc, roughness:.03, transparent:true, opacity:.02, depthWrite:false, side:T.DoubleSide });
  clear.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 spot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nspot=position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 spot;').replace('#include <opaque_fragment>', `
      vec2 rim=.150-abs(spot.xy); float edge=1.-smoothstep(.0,.0016,min(rim.x,rim.y)), over=smoothstep(-.12,.15,spot.y);
      outgoingLight+=vec3(.14,.56,.87)*edge*(.6+.4*sin(spot.x*70.+spot.y*50.))*(.05+.95*over*over); diffuseColor.a=mix(diffuseColor.a,1.,edge*.7);
      #include <opaque_fragment>`);
  };
  others.forEach(([x, y, z], i) => {
    const plate = new T.Mesh(shape, clear);
    plate.position.set(x, y, z);
    plate.rotation.set(.012*Math.sin(i*5.1), turn, .02*Math.sin(i*2.7), 'YXZ');
    plate.renderOrder = i;
    world.add(plate);
  });
}

/** How far before the middle of the glass a page lies. */
const depthOf = i => .0074-.0016*i;
function writing(plate) {
  const inner = [-.142, -.142, .142, .142], holes = [[-.145, -.146, .145, -.114]];
  const pages = Array.from({ length:9 }, (_, i) => plate.write(pageOfSigns(40+i, inner, .0050+.0007*(i%3), holes), depthOf(i), { ink:pale, roundBokeh:true }));
  const numbers = row.names.map((name, i) => plate.write(new Float32Array(numberAt(pictures[name].number, row.x(i), row.y, .0082, .0046)), 0, { ink:pale, speck:.000057 }));
  // The writing under it goes on in the same small hand.
  const lines = plate.write(pageOfSigns(61, [-.142, -.146, .142, -.1265], .0062), 0, { ink:pale, speck:.000025, roundBokeh:true });
  return { pages, numbers, lines };
}

export async function createGlassBench({ renderer, rest }) {
  const world = new T.Scene(), panes = new T.Scene(), sparks = new T.Scene(), camera = new T.PerspectiveCamera(30, 16/9, .004, 8);
  world.background = new T.Color(.0006, .0009, .0014);
  let now = 0;
  const moon = await createMoon({ renderer, rest }), lens = macroLens({ world, panes, sparks, camera, before() { if (moonVisible(now)) moon.draw(now-26, lens.uniforms.fine.value); } });
  const [{ parts, lamp, slit, about }, glass, touched, great] = await Promise.all([bench(world), model('glass-plate'), picture('glass-touched'), drawing()]);
  waiting(world, glass.clean, about);
  const [drawn, large, taken] = await Promise.all([leaves(), album(...photographs), album('reef-0', 'reef-1', 'reef', 'small')]), solid = [...world.children];
  const { glass:thrown, far, lid } = lamps(world), ice = thrown.color.clone();
  const around = await roomSeenInTime(renderer, world, [0, 0, 0]);
  mirrored(renderer, world, around.texture);
  const plate = createPlate({ lens, shape:glass.plate, touched, around:around.texture });
  panes.add(plate.pane);
  sparks.add(plate.sparks);
  const { pages, numbers, lines } = writing(plate), picture_ = plate.draw(great, { ...units, ink:gold, speck:.000035, twinkle:.55 });
  plate.look.rim.value.setRGB(.006, .050, .091);
  plate.look.lampFrom.value.set(-.25, .32, -.35);
  plate.look.lampLight.value.setRGB(.0050, .0036, .0022);
  const moved = new T.Matrix4();
  const cool = new T.Color(...pale), warm = new T.Color(...gold), found = new T.Color(1, .42, .07);

  function light(time) {
    // The sheet goes through the layers from the front to the back. Then the slit opens, and the whole glass is full of light.
    const opens = ease(17.9, 19.5, time), at = .0082-.0118*ease(11.0, 16.2, time)*.98+.0036*ease(16.2, 17.6, time), thick = .00072+.0128*opens, strong = 2.4*(1-.55*opens);
    plate.look.sheet.value.set(at, .0065*(1-opens), .0045*(1-opens), thick);
    // A narrow cool beam isolates the writing. Opening the slit lets amber through to the drawing.
    plate.look.sheetLight.value.setRGB(.66+.30*opens, 1.16-.22*opens, 1.34-.42*opens).multiplyScalar(strong);
    lamp.matrix.copy(place).multiply(moved.makeTranslation(0, 0, at));
    lamp.matrixWorldNeedsUpdate = true;
    slit.uniforms.strength.value = 14*(1-.5*opens);
    // The matched symbols light the two steel clamps in succession. Dim the
    // case lamps as the drawing fills the plate, keeping its fine gold visible.
    const across = ease(16.30, 17.88, time);
    thrown.position.set(row.x(3*across)*(1-opens), row.y*ease(14.4, 16.0, time)*(1-opens), .05);
    thrown.color.copy(ice).lerp(found, .76*across);
    thrown.intensity = .044+.10*opens;
    far.intensity = 1.7*(1-.63*opens);
    lid.intensity = 8.4*(1-.55*opens);
    // The writing answers one plane of the light and the drawing another: turning the filter fades one and wakes the other.
    // Only the pages in or near the sheet are drawn. In the end two of them stay as a faint trace behind the drawing, on computers that can afford it.
    const fades = 1-.97*ease(17.7, 18.7, time), rich = lens.uniforms.fine.value > 1;
    pages.forEach((page, i) => {
      const gap = Math.abs(depthOf(i)-at), { ink, flood } = page.material.uniforms;
      // Fade the last spill before culling a layer, including on a backward seek.
      const spill = 1-ease(.0022,.0032,gap);
      const retained = rich && i%4 === 1;
      page.visible = time < 18.7 ? spill > 0 || opens > 0 : time < 22.7 && retained;
      const visible = retained ? 1-ease(22.45,22.7,time) : 1-ease(18.45,18.7,time);
      ink.value.copy(cool).multiplyScalar(fades*visible);
      flood.value.setScalar(.012*(1-opens)*spill);
    });
    lines.material.uniforms.flood.value.setScalar(.45*ease(15.6, 16.4, time));
    const drawingLight = 9.8*opens*(1-.76*ease(23.24, 23.74, time))*engravingLight(time);
    picture_.material.uniforms.ink.value.copy(warm).multiplyScalar(drawingLight);
    row.names.forEach((_, i) => {
      const matched = ease(16.30+.42*i, 16.62+.42*i, time);
      numbers[i].material.uniforms.ink.value.copy(cool).lerp(found, matched);
      numbers[i].material.uniforms.flood.value.setScalar(.33+1.30*matched);
    });
  }
  const place = new T.Matrix4().makeRotationX(-about.lean), dive = createDive({ plate, place, world, panes, lens, leaves:drawn, photos:Object.fromEntries(photographs.map((name, i) => [name, large[i]])), small:taken[3], moving:moon.texture, next:taken.slice(0, 3) });
  const { scene } = lens, look = scene.userData.look = { shade:0, haze:0, lampHaze:0 };
  function update({ name, seconds, fineness = 2 }) {
    const time = began[name]+seconds;
    lens.fineness(fineness);
    plate.thin([.5, .75, 1][fineness]);
    now = time;
    const dived = time > 22.95, flat = dive(time, fineness);
    stand(camera, dived ? inside(time) : way(time), place);
    light(time);
    // Reject more of the workshop reflection while reading the index.
    const polarised = ease(14.6, 16, time)*(1-ease(21.55, 22.45, time));
    plate.look.clear.value = (1-.38*polarised)*(1-ease(22.53, 22.88, time));
    plate.look.within.value = +dived;
    plate.look.nearest.value = camera.near;
    solid.forEach(part => { part.visible = time < 22.88; });
    Object.assign(look, { bloom:1-flat, vignette:1-flat, warmth:1-flat, grain:ease(17.9,19.5,time)*(1-flat), clarity:(.46+.30*ease(24,25,time))*(1-flat) });
    plate.stand(place, camera);
  }
  function dispose() { lens.dispose(); around.dispose(); moon.dispose(); }
  return { scene, inner:[...lens.inner, moon.scene], camera, update, dispose };
}

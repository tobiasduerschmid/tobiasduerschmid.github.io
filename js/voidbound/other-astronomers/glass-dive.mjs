// Inside the first plate. What is a hair's breadth in the glass becomes a street: pages of writing and drawings hang behind each other, then photographs, and the last one is the first picture of the next shot.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { travel } from './dive-timing.mjs';
import { wallSide } from './glass-contact-sheet.mjs';
import { filmCurve } from './lens.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { track } from './glass-track.mjs';
import { extraOnMoon } from './edit.mjs';
import { ease, sequence } from './sea.mjs';

const mm = .001, pale = [.26, .76, 1.14], gold = [1.16, .64, .22];
/** Where the camera goes in: in the round map of the great drawing. */
const entry = [-.031, .013];
const handoff = 22.95;
/** The height of an ordinary photograph. */
const unit = .45*mm;
/** While it dives the camera sees wider. */
const angle = 46;
const last = { z:-6.0*mm, from:.5*unit/Math.tan(angle*Math.PI/360) };

// Each pair shares a focal plane. Keep both prints sharp during a slow push,
// then let them part as the lens travels between the layers of the plate.
const first = { z:.9, arrive:23.72, leave:25.30 };
const second = { z:-1.08, arrive:25.70, leave:27.28 };
// Let the film in the plate continue at normal speed during the longer push.
const moon = { z:-3.25, light:second.leave-.35, arrive:27.68, leave:28.90+extraOnMoon };
const clear = moon.leave+.32, full = moon.leave+.53;
const reefCut = moon.leave+.61;
export const moonVisible = time => time >= moon.light && time < clear;
// Before the camera passes the midpoint of the plate the light sheet
// leaves the last engraving. The moving photograph takes over.
export const engravingLight = time => 1-ease(second.leave-.24, second.leave+.066, time);
const large = [
  { name:'glass-monument', at:[1.32, .18], layer:first },
  { name:'glass-planetarium', at:[-1.32, .04], layer:first },
  { name:'glass-sculpture', at:[1.32, .04], layer:second },
  { name:'glass-wedding', at:[-1.32, .18], layer:second },
  { name:'moving', at:[.12, .15], layer:moon },
];
export const photographs = large.map(({ name }) => name).filter(name => name !== 'moving');

// Depths in the plate are in millimetres. Space the closing stops
// by the fraction of the screen the last print (the reef) fills.
const reefDistance = fraction => (last.z+last.from/fraction)/mm;
const inPlate = [
  [23.25, 8.7, 5.7], [23.48, 4.8, 3.15],
  [first.arrive, first.z+1.74, first.z], [first.leave, first.z+1.60, first.z],
  [second.arrive, second.z+1.74, second.z], [second.leave, second.z+1.60, second.z],
  [moon.arrive, moon.z+1.16, moon.z], [moon.leave, moon.z+1.04, moon.z],
  [moon.leave+.18, -2.54, -5.4], [moon.leave+.29, reefDistance(.40), -5.94],
  [moon.leave+.37, reefDistance(.68), last.z/mm], [moon.leave+.48, reefDistance(.91), last.z/mm],
  [reefCut, reefDistance(1), last.z/mm], [reefCut+.12, reefDistance(1.12), last.z/mm],
].map(([time, eye, subject]) => {
  const opening = .055+.165*(1-ease(handoff, 23.6, time));
  return [time, ...entry, eye*mm, ...entry, subject*mm, angle, opening, 0];
});

/** Sample the bench and plate in one continuous move. Starting a second
 * track at the handoff would bring the camera to rest mid-dive. */
export const archiveCamera = track([
  // Stop down along the inscription, then open up for the index symbols.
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
  [handoff, ...entry, .013, ...entry, .004, angle, .22, 0],
  ...inPlate,
]);

const photoVertex = `varying vec2 at; varying float bright; varying float far; varying vec3 ray; attribute vec4 piece; void main(){
  at=piece.xy+uv*piece.z; bright=piece.w; mat4 view=modelViewMatrix*instanceMatrix;
  vec4 p=view*vec4(position,1.); far=-p.z; ray=-p.xyz*mat3(view); gl_Position=projectionMatrix*p; }`;
/** The pictures have been developed once already, so they are taken back into light here. Only the moving one still is light (RAW). */
const photoFragment = `varying vec2 at; varying float bright; varying float far; varying vec3 ray; uniform sampler2D photo; uniform float light,depth,raw; ${filmCurve}
  #ifdef GLASS_PRINT
  // The bevel picks up the warm and cool bench lights. Filter the
  // two narrow reflections by the pixel footprint as the print retreats.
  vec3 glint(vec3 c) {
    vec2 border = min(at, 1.-at) * vec2(16./9., 1.);
    float d = min(border.x, border.y);
    float width = max(.0015, fwidth(d));
    vec3 eye = normalize(ray);
    float amber = dot(eye, vec3(.83,.51,.18)) + .08;
    float blue = dot(eye, vec3(-.69,.58,.29)) - .11;
    vec3 lamps = vec3(1.,.55,.19) * exp(-amber*amber*12.)
               + vec3(.17,.68,1.) * exp(-blue*blue*16.);
    float rim = 1.-smoothstep(.003-width, .003+width, d);
    float line = 1.-smoothstep(0.,width,abs(d-.009));
    float glancing = 1.-smoothstep(.04,.8,eye.z);
    return c*(1.-.48*rim) + lamps*(.0026*rim/width + .00050*line/width
            + .042*exp(-110.*d) + .055*glancing);
  }
  #endif
  void main(){
    vec3 c=texture2D(photo,at).rgb;
    if(raw < .5) c=undeveloped(c);
    float cover=1.;
    #ifdef GLASS_PRINT
      c=glint(c);
      // The first hint of light develops the print. Until then the
      // unlit emulsion must not cut a black rectangle out of the writing.
      cover=smoothstep(0.,.08,light);
    #endif
    gl_FragColor=vec4(c*light*bright*exp(-far*depth),cover);
  }`;
const print = photo => new T.ShaderMaterial({ vertexShader:photoVertex, fragmentShader:photoFragment, side:T.DoubleSide, uniforms:{ photo:{ value:photo }, light:{ value:0 }, depth:{ value:0 }, raw:{ value:0 } } });

/** Many prints of one picture. Each PLACE has its middle, its height, the piece of the picture that it shows, and how bright it is. */
function prints(photo, places) {
  const shape = new T.PlaneGeometry(16/9, 1), mesh = new T.InstancedMesh(shape, print(photo), places.length), pose = new T.Object3D();
  shape.setAttribute('piece', new T.InstancedBufferAttribute(new Float32Array(places.flatMap(({ piece = [0, 0, 1], bright = 1 }) => [...piece, bright])), 4));
  places.forEach(({ at, high, turn = 0 }, i) => {
    pose.position.set(...at);
    pose.rotation.y = turn;
    pose.scale.setScalar(high);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}
const inGlass = ([x, y], z) => [entry[0]+x*unit, entry[1]+y*unit, z];

/** The eight-by-eight contact sheet repeats beyond the frame of the last wide view. */
function hundreds(sheet) {
  const side = wallSide, random = sequence(77), places = [], add = (index, at, z, high) => {
    // Each shows a piece of its picture, a little away from the border to the next one on the sheet.
    const zoom = .70+.27*random();
    const crop = () => .01+(.98-zoom)*random();
    const piece = [(index%side+crop())/side, (Math.floor(index/side)+crop())/side, zoom/side];
    const print = { at:inGlass(at, z), high:high*unit, piece, bright:.45+.55*random() };
    places.push(print);
    return print;
  };
  for (let row = -6; row <= 6; row++) for (let column = -8; column <= 8; column++) {
    if (!row && !column) continue;
    const index = (column+side)%side+side*((row+side)%side);
    const print = add(index, [column*1.90, row*1.10], last.z-(.02+.5*random())*mm, 1);
    if (row === -1 && column === 1) {
      // Flame, second column of the top row on the contact sheet. Keep the
      // burner inside the frame as the camera crops the lower-right print.
      print.piece = [1.24/side, 7.02/side, .73/side];
      print.bright = 1;
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = i*2.39996, r = 3.1+3.4*random();
    add(i*17%(side*side), [r*1.5*Math.cos(a), r*.8*Math.sin(a)], (1.2-6.4*i/90)*mm, .8+.5*random());
  }
  return prints(sheet, places);
}

/** Leaves out whole pieces of a page, so that one sees through it to the next, as between houses. */
function scattered(signs, seed) {
  const kept = [], cell = .9*mm, chance = (x, y) => { const v = Math.sin(x*127.1+y*311.7+seed*74.7)*43758.5453; return v-Math.floor(v); };
  for (let i = 0; i < signs.length; i += 4) if (chance(Math.floor(signs[i]/cell/1.6), Math.floor(signs[i+1]/cell)) < .46) kept.push(...signs.subarray(i, i+4));
  return new Float32Array(kept);
}

/** Pages and drawings that the camera flies through. In front of the photographs they leave the way free. */
function streets(plate, leaves) {
  const wide = 5.4*mm, high = 3.2*mm, [x, y] = entry, aisle = [x-2.5*unit, y-1.35*unit, x+2.5*unit, y+1.35*unit], made = [], frame = [x-wide, y-high, x+wide, y+high];
  for (let i = 0; i < 10; i++) made.push(plate.write(scattered(pageOfSigns(200+i, frame, (.25+.05*(i%3))*mm, i > 6 ? [aisle] : []), i), (7.6-.70*i)*mm, { ink:i%4 === 2 ? gold : pale, speck:3.2e-6, roundBokeh:true }));
  for (let i = 0; i < 5; i++) made.push(plate.write(scattered(pageOfSigns(300+i, frame, .27*mm, [aisle]), 20+i), (.4-1.2*i)*mm, { ink:pale, speck:3.2e-6, roundBokeh:true }));
  const spots = [[.75, .30, 6.9, .85], [-1.15, -.25, 6.1, .8], [1.25, -.35, 5.2, .75], [-.95, .55, 4.4, .8], [1.35, .55, 3.5, .8], [-1.25, -.35, 2.8, .7]];
  leaves.forEach((leaf, i) => {
    const [a, b, z, size] = spots[i], sheet = plate.draw(leaf, { metre:size*mm/25000, strong:1/8000, ink:gold.map(v => 1.8*v), speck:3.4e-6, twinkle:.16, offset:new T.Vector3(x+a*mm, y+b*mm, z*mm) });
    made.push(sheet);
  });
  return made.map(sheet => {
    const { ink, depth, offset } = sheet.material.uniforms;
    return { sheet, ink:ink.value.clone(), z:(depth?.value ?? offset.value.z)/mm };
  });
}

/**
 * Everything inside. PLATE is written in and stands at PLACE, WORLD gets the photographs. PHOTOS are the large pictures by name, SMALL the sheet of small ones, MOVING the one that is a film already, and NEXT the first picture of the following shot in each of the three finenesses.
 */
export function createDive({ plate, place, world, panes, lens, leaves, photos, small, moving, next }) {
  const writing = streets(plate, leaves), root = new T.Group();
  const shown = large.map(({ name, at, layer }) => {
    const film = name === 'moving';
    const mesh = prints(film ? moving : photos[name], [{ at:inGlass(at, layer.z*mm), high:1.40*unit, turn:-.076*Math.sign(at[0]) }]);
    mesh.material.defines.GLASS_PRINT = 1;
    mesh.material.uniforms.raw.value = +film;
    return mesh;
  });
  const wall = hundreds(small), final = prints(next[2], [{ at:inGlass([0, 0], last.z), high:unit }]);
  // Keep the wall in the first exposure. Its mipmaps must never contain
  // the focused prints, or their bright edges streak across the bokeh.
  const foreground = new T.Group();
  foreground.add(...shown);
  foreground.applyMatrix4(place);
  panes.add(foreground);
  root.add(wall, final);
  root.applyMatrix4(place);
  world.add(root);
  /** CAMERA Z is the position along the plate normal, in metres. */
  return (time, fineness, cameraZ) => {
    final.material.uniforms.photo.value = next[fineness];
    const inside = ease(22.53, 23.02, time), pictures = ease(23.24, first.arrive, time), alone = 1-ease(moon.leave, full, time);
    foreground.visible = root.visible = time > 23;
    plate.look.within.value = +(time > handoff);
    const eye = cameraZ/mm;
    // Across the gaps between prints the unfocused wall still has one
    // apparent distance. Use its plane until the final push reaches it.
    lens.uniforms.wallDistance.value = root.visible ? cameraZ-last.z : 0;
    // Let the camera pass the nearest glyphs before their defocused
    // highlights obscure the drawings on the next layer of glass.
    // As the lens enters the dense pages, shorten the distance the light
    // travels through them. Restore the reach as the photographs emerge.
    const pages = ease(22.94, 23.22, time)*(1-ease(23.22, 23.54, time));
    const murk = 105 + 225*ease(22.87, 23.2, time) + 185*pages;
    for (const { sheet, ink, z } of writing) {
      const transmission = ease(1.85, 6.3, eye-z)*engravingLight(time);
      sheet.visible = time > 22.6 && transmission > 0;
      sheet.material.uniforms.ink.value.copy(ink).multiplyScalar(transmission);
      sheet.material.uniforms.flood.value.setScalar(.25*inside*alone);
      sheet.material.uniforms.murk.value = murk;
    }
    // The foreground photographs catch the lamp. Distant prints dim through the crystal.
    shown.forEach((one, i) => {
      const { at, layer } = large[i];
      const film = layer === moon;
      // Ease into the slide for the first quarter. Coast before the lens
      // gets close enough to magnify the trailing edge's acceleration.
      const span = film ? clear-layer.leave : .40;
      const part = travel(time-layer.leave, span, 1, 0, 0, span/4, span/2);
      one.position.x = Math.sign(at[0])*unit*part*(film ? 3.2 : 1.5);
      one.material.uniforms.light.value = 1.16*(film ? ease(moon.light, second.leave, time) : pictures);
      one.visible = time < layer.leave+span;
    });
    // Keep the other prints lit for the first few frames of the push.
    const wallLight = 1-ease(moon.leave+.12, full, time);
    wall.material.uniforms.light.value = pictures*wallLight*.8;
    wall.material.uniforms.depth.value = 175;
    wall.visible = wallLight > 0;
    // Raise the framed city into the live reef camera's opening motion.
    const lift = .56*(time-reefCut)*ease(moon.leave+.25, moon.leave+.43, time);
    final.position.y = unit*lift;
    final.material.uniforms.light.value = pictures*(.55+.45*(1-alone));
    // The last picture has been through the lens before. When it fills the frame, the lens must leave it as it is.
    return 1-alone;
  };
}

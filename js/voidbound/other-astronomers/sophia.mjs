// Sophia looks through the first plate. The sheet of light in the glass is the only light that reaches her, so what she sees moves over her face.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createFaces } from '../film-faces.mjs';
import { takeOf } from './library/first-word-acting.mjs';
import { model, picture } from './assets.mjs';
import { film } from './light-fineness.mjs';
import { rests } from './light-prepare.mjs';
import { filmCurve } from './lens.mjs';
import { macroLens } from './glass-lens.mjs';
import { shining, worn } from './glass-metal.mjs';
import { roomSeenInTime } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { stand, track } from './glass-track.mjs';
import { ease } from './sea.mjs';

const who = 'hana', nothing = [0, 0, 0, .20];
/** The square of a portrait is so wide in metres that a head has its real size. */
const square = .60, finest = [760, 1250, 1600];

/** What the glass throws at her. BEAM is how far the sheet has gone through the glass, STRONG how bright it is. */
function glassLight(beam, strong) {
  const from = -.16+.34*beam, warm = [2.46, 1.03, .30];
  return {
    direction:[.62, from], key:[3.05, 3.64, 4.18].map(v => v*strong), fill:[.165, .122, .107].map(v => v*(.48+.52*strong)), rim:warm, modelled:1,
    // The bright plate with its line of light, as her eyes mirror it.
    mirrors:{ at:[.30, -.04+.20*beam, .30, .17], look:[.35, .55, -.55, -.16], colour:[.74, 1.32, 1.57].map(v => v*strong), world:nothing },
  };
}

async function reader(world) {
  const faces = createFaces({ small:film.fineness === 0 }), take = takeOf('Sophia reads the door');
  await faces.prepare([who], rests());
  const map = new T.CanvasTexture(document.createElement('canvas')), uniforms = { portrait:{ value:map }, beam:{ value:0 }, strong:{ value:0 } };
  map.colorSpace = T.SRGBColorSpace;
  // The portrait comes as a picture for the screen, so it is taken back into light before the lens of the film develops it. Over the cheek that looks at the glass go the pale traces of the writing.
  const material = new T.ShaderMaterial({ uniforms, transparent:true,
    vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec2 at; uniform sampler2D portrait; uniform float beam,strong; ${filmCurve}
      float band(float x,float wide) { return exp(-x*x/(wide*wide)); }
      void main(){
        vec4 c=texture2D(portrait,at); if (c.a < .05) discard; vec3 skin=undeveloped(c.rgb);
        float line=at.y+.10*at.x-mix(.70,.40,beam), side=smoothstep(.50,.66,at.x), rows=.5+.5*sin((at.y*1.3+at.x*.18)*260.), words=.5+.5*sin(at.x*310.+floor((at.y*1.3+at.x*.18)*41.4)*2.4);
        // The beam spreads over the cheekbone. The finer traces stay near its centre.
        line+=.022*band(at.x-.59,.064);
        float thrown=.49*band(line,.062)+band(line+.012,.021)*(.33+.62*rows*words);
        skin=mix(vec3(dot(skin,vec3(.3,.5,.2)))*vec3(1.,.8,.62),skin,c.a*c.a); skin*=1.88+1.18*strong*side*thrown*vec3(.27,1.13,1.72);
        gl_FragColor=vec4(skin,c.a);
      }` });
  const mesh = new T.Mesh(new T.PlaneGeometry(square, square), material);
  mesh.position.set(-.075, -.035, 0);
  world.add(mesh);
  let kept, painted;
  return (progress, beam, strong, fine = 2) => {
    uniforms.beam.value = beam;
    uniforms.strong.value = strong;
    // Her face is the dearest thing in this picture. A smaller computer paints it anew thirty times a second.
    const now = take.ends-5.15+4.29*progress, time = fine < 2 ? Math.round(now*30)/30 : now;
    if (time === painted && kept === map.image.width) return;
    painted = time;
    map.image = faces.draw(who, { ...take.pose(time), hairLag:take.hairLag(time), clock:time }, finest[fine]/2, glassLight(beam, strong), 1);
    // The card keeps the size of the first picture, so a smaller one needs a new place there.
    if (kept !== map.image.width) { map.dispose(); kept = map.image.width; }
    map.needsUpdate = true;
  };
}

/** The workshop behind her: dark, with the few lamps that are on. */
async function workshop(world) {
  const [parts, marks] = await Promise.all([model('glass-bench'), picture('glass-metal')]), room = new T.Group();
  room.add(new T.Mesh(parts.room, worn(marks)), new T.Mesh(parts.far, shining(6)));
  room.position.set(.84, .05, -.55);
  room.rotation.y = .16;
  const warm = new T.PointLight(0xff9146, 2.9, 3.5, 2), cold = new T.PointLight(0x62d8ff, 2.3, 4, 2);
  warm.position.set(-.55, .32, -1.45);
  cold.position.set(1.3, .5, -1.6);
  world.add(room, warm, cold);
}

const way = track([[0, .050, -.012, .985, .034, .002, 0, 22, 26, .012], [4.6, .010, .004, .860, .020, .010, 0, 22, 26, .004]]);

export async function createSophia({ renderer }) {
  const world = new T.Scene(), panes = new T.Scene(), sparks = new T.Scene(), camera = new T.PerspectiveCamera(22, 16/9, .02, 8);
  world.background = new T.Color(.0008, .0012, .0018);
  const lens = macroLens({ world, panes, sparks, camera }), [expose, glass, touched] = await Promise.all([reader(world), model('glass-plate'), picture('glass-touched'), workshop(world)]);
  expose(0, 0, .5);
  const around = await roomSeenInTime(renderer, world, [.2, 0, .3], 128);
  const plate = createPlate({ lens, shape:glass.plate, touched, around:around.texture }), pages = [];
  panes.add(plate.pane);
  sparks.add(plate.sparks);
  for (let i = 0; i < 7; i++) pages.push(plate.write(pageOfSigns(70+i, [-.142, -.142, .142, .142], .0056+.0007*(i%3)), .0070-.0022*i, { ink:[.36, .66, 1] }));
  plate.look.rim.value.setRGB(.009, .059, .093);
  plate.look.lampFrom.value.set(-.4, .2, -.4);
  plate.look.lampLight.value.setRGB(.004, .0026, .0014);
  const place = new T.Matrix4().compose(new T.Vector3(.222, .030, .285), new T.Quaternion().setFromEuler(new T.Euler(-.05, -.98, .035, 'YXZ')), new T.Vector3(1, 1, 1)), straight = new T.Matrix4();
  lens.scene.userData.look = { shade:0, haze:0, lampHaze:0, clarity:.54 };
  function update({ seconds, duration, fineness = 2 }) {
    lens.fineness(fineness);
    plate.thin([.5, .75, 1][fineness]);
    const progress = seconds/duration, beam = ease(.05, .95, progress), strong = .46+.54*ease(0, 1.5, seconds);
    expose(progress, beam, strong, fineness);
    plate.look.sheet.value.set(.0072-.0135*beam, .020, .010, .0009);
    plate.look.sheetLight.value.setRGB(.58, 1.12, 1.2).multiplyScalar(4.1*strong);
    for (const page of pages) page.material.uniforms.flood.value.setScalar(.082*strong);
    stand(camera, way(seconds), straight);
    plate.stand(place, camera);
  }
  function dispose() { lens.dispose(); around.dispose(); }
  return { scene:lens.scene, inner:lens.inner, camera, update, dispose };
}

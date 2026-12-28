// Sophia looks through the first plate. The sheet of light in the glass is the only light that reaches her, so what she sees moves over her face.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createFaces } from '../film-faces.mjs';
import { takeOf } from './library/first-word-acting.mjs';
import { trailing } from '../head-turn.mjs';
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

const who = 'hana';
/** The square of a portrait is so wide in metres that a head has its real size. */
const square = .60, finest = [896, 1472, 2112];

// She finds the next line in quick glances. The longest return is hidden in her blink.
const reading = track([
  [0, .72, .68], [.46, .73, .67], [.54, .99, .80], [.96, 1, .81],
  [1.07, .63, 1.18], [1.70, .64, 1.16], [1.78, .96, 1.28], [2.24, .97, 1.30],
  [2.34, .69, .68], [3.30, .70, .67], [3.39, .88, 1.31], [4.29, .89, 1.40],
]);
// Her head catches up more slowly and settles when she goes back to check a sign.
const following = track([
  [0, .26, .08], [.80, .31, .13], [1.57, .30, .23], [2.18, .34, .28],
  [2.85, .30, .10], [3.36, .30, .11], [4.29, .32, .25],
]);

function readingPose(take, seconds) {
  const clock = take.ends-5.15+seconds, pose = take.pose(clock);
  const [gazeX, gazeY] = reading(seconds), [turn, nod] = following(seconds);
  const release = ease(1.94, 2.35, seconds)*(1-ease(2.50, 3.14, seconds));
  const recognition = ease(2.34, 3.10, seconds)*(1-.35*ease(3.49, 4.29, seconds));
  const hairLag = [0, 1].map(axis => trailing(t => following(t)[axis], seconds));
  return {
    ...pose, clock, gazeX, gazeY, turn, nod, hairLag, follow:.91*gazeY-.03,
    jaw:pose.jaw+.066*release, mandible:pose.mandible+.042*release, press:pose.press*(1-release),
    smile:-.07+.28*recognition, asymmetry:.035+.065*recognition,
    squint:.42*pose.squint+.02, awake:.35*(pose.awake ?? 0), brow:.46*pose.brow-.035, inner:.42*pose.inner,
  };
}

/** What the glass throws at her. BEAM is how far the sheet has gone through the glass, STRONG how bright it is. */
function glassLight(beam, strong) {
  const from = -.37+.15*beam, warm = [2.04, 1.09, .54];
  return {
    direction:[.69, from], key:[3.17, 3.66, 4.17].map(v => v*strong),
    fill:[.215, .168, .153].map(v => v*(.65+.35*strong)), rim:warm, modelled:1,
    eyes:[.075, .085, .103],
    // The plate moves in the upper cornea, with a fainter reflection of the bench below.
    mirrors:{ at:[.48, -.23+.11*beam, .175, .12], look:[.38, .43, -.18, -.10], colour:[.56, .73, .84].map(v => v*strong), world:[.025, .023, .022, .30] },
  };
}

async function reader(world) {
  const small = film.fineness === 0, faces = createFaces({ small }), take = takeOf('Sophia reads the door');
  await faces.prepare([who], rests());
  const map = new T.CanvasTexture(document.createElement('canvas')), uniforms = { portrait:{ value:map }, beam:{ value:0 }, strong:{ value:0 } };
  map.colorSpace = T.SRGBColorSpace;
  // The portrait comes as a picture for the screen, so it is taken back into light before the lens of the film develops it. Over the cheek that looks at the glass go the pale traces of the writing.
  const material = new T.ShaderMaterial({ uniforms, transparent:true,
    vertexShader:`
      varying vec2 at; varying vec2 depth;
      void main(){
        at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        depth=vec2(gl_Position.w,projectionMatrix[3].z);
      }`,
    fragmentShader:`varying vec2 at,depth; uniform sampler2D portrait; uniform float beam,strong; ${filmCurve}
      float band(float x,float wide) { return exp(-x*x/(wide*wide)); }
      void main(){
        // The lens holds on the eyes. The pinned hair and nape fall behind the plane of focus.
        float back=1.-smoothstep(.25,.49,at.x), neck=1.-smoothstep(.22,.39,at.y);
        vec4 c=texture2D(portrait,at);
        if (c.a < .12) discard;
        // The workshop glimpsed between wisps must keep its blur instead of snapping into focus.
        float behind=max(.13*back,.081*neck)+.28*(1.-smoothstep(.12,.92,c.a));
        gl_FragDepth=gl_FragCoord.z+.5*depth.y*(1./(depth.x+behind)-1./depth.x);
        // Keep the photographed skin texture under the wash of light. Only boost low-contrast detail,
        // and let the warmer light diffuse a little further into the shadow side.
        vec4 local=textureLod(portrait,at,log2(float(textureSize(portrait,0).x)*.005));
        vec3 detail=c.rgb-local.rgb;
        float flesh=smoothstep(.013,.05,c.r-c.b)*smoothstep(.94,1.,local.a)*(1.-smoothstep(.03,.09,length(detail)));
        vec3 skin=undeveloped(c.rgb+flesh*detail*vec3(.04,.21,.23));
        skin*=1.+flesh*vec3(.085,.026,.012)*(1.-smoothstep(.07,.35,local.g));
        // Roll off the hard white reflection at the crown.
        skin/=1.+smoothstep(.54,.72,at.y)*.43*max(0.,skin.g-.32);
        // The bridge intercepts the beam before the cheeks. Only the narrow core carries a trace of the signs.
        float height=at.y+.10*at.x+.021*band(at.x-.60,.065)+.032*band(at.x-.65,.022)*band(at.y-.47,.048);
        float line=height-mix(.70,.40,beam), side=smoothstep(.48,.65,at.x);
        float signs=.5+.5*sin(height*308.)*sin(at.x*267.+2.*sin(height*165.));
        float thrown=.47*band(line,.071)+band(line+.012,.026)*(.31+.24*signs);
        skin=mix(vec3(dot(skin,vec3(.3,.5,.2)))*vec3(1.,.8,.62),skin,c.a*c.a);
        skin*=1.84+.77*strong*side*thrown*vec3(.31,1.06,1.62);
        gl_FragColor=vec4(skin,c.a);
      }` });
  const mesh = new T.Mesh(new T.PlaneGeometry(square, square), material);
  mesh.position.set(-.075, -.035, 0);
  world.add(mesh);
  let kept, painted, detail;
  return (progress, beam, strong, fine = 2) => {
    uniforms.beam.value = beam;
    uniforms.strong.value = strong;
    // Pose, camera and changing illumination all sample the same instant, including in a 24 fps preview.
    if (progress === painted && detail === fine) return;
    painted = progress; detail = fine;
    const pose = readingPose(take, 4.29*progress);
    map.image = faces.draw(who, pose, finest[fine]/(small ? 1 : 2), glassLight(beam, strong), 1);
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

const way = track([[0, .050, -.012, 1.073, .034, .002, 0, 22, 26, .012], [4.6, .010, .004, .955, .020, .010, 0, 22, 26, .004]]);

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

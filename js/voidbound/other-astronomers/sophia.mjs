// Sophia looks through the first plate. The sheet of light in the glass is the only light that reaches her, so what she sees moves over her face.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createFaces } from '../film-faces.mjs';
import { takeOf } from './library/first-word-acting.mjs';
import { planTurns, trailing } from '../head-turn.mjs';
import { lidFollow } from '../eye-motion.mjs';
import { model, picture } from './assets.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { rests } from './light-prepare.mjs';
import { filmCurve } from './lens.mjs';
import { macroLens } from './glass-lens.mjs';
import { defocusedSet } from './glass-backdrop.mjs';
import { shining, worn } from './glass-metal.mjs';
import { roomSeenInTime } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { pageOfSigns } from './glass-signs.mjs';
import { stand, track } from './glass-track.mjs';
import { ease } from './sea.mjs';

const who = 'hana';
/** The square of a portrait is so wide in metres that a head has its real size. */
const square = .60;

// At the end of the move the portrait spans 1.6 frame heights. Pick
// one size for the whole move so the texture stays put as she turns.
function portraitPixels(fine, height) {
  if (fine < 2) return fine ? 1472 : 896;
  return Math.min(3584, Math.max(2112, 128*Math.ceil(1.6*height/128)));
}

// Each fixation is on the plate. The lids follow the eyes and the head
// catches up on the neck. The return to the left falls inside the blink.
const reading = planTurns([
  [0,    .72, .51, .26, .08,  .12],
  [ .46, .98, .61, .32, .12,  .13],
  [1.00, .63, .88, .28, .22,  .16],
  [1.39, .69, .86, .28, .22,  .16],
  [1.72, .96, .97, .34, .25,  .15],
  [2.25, .69, .42, .28, .085, .43],
  [2.66, .74, .44, .28, .085, .43],
  [3.34, .90, .89, .32, .22,  .34],
  [3.82, .87, .85, .31, .20,  .30],
].map(([at, gazeX, gazeY, turn, nod, incline]) => ({ at, aim:{ gazeX, gazeY, turn, nod, incline } })));
const downAt = time => ({ down:reading(time).gazeY });

// She recognises the sign on the return glance. First she draws breath,
// then one corner of her mouth lifts. The cheeks catch up and linger as
// she checks the next line. Columns are attention, breath, smile, cheeks.
const recognition = track([
  [1.94, 0, 0, 0, 0], [2.23, .24, .61, 0, 0], [2.43, 1, 1, .06, 0],
  [2.68, .73, .72, .52, .21], [2.94, .37, .07, .94, .76],
  [3.12, .27, 0, 1, .97], [3.27, .23, 0, .95, 1],
  [3.63, .06, 0, .73, .88], [4.29, 0, 0, .66, .64],
]);

function readingPose(take, seconds) {
  const clock = take.ends-5.15+seconds, pose = take.pose(clock);
  const look = reading(seconds);
  const [attention, breath, smile, cheeks] = recognition(seconds);
  const hairLag = ['turn','nod'].map(axis => trailing(t => reading(t)[axis], seconds));
  return {
    ...pose, ...look, clock, hairLag, follow:.91*lidFollow(downAt,seconds,look.gazeY)-.03,
    jaw:pose.jaw+.094*breath, mandible:pose.mandible+.063*breath,
    press:(pose.press+.045*(1-smile))*(1-breath),
    smile:-.05+.33*smile, asymmetry:.025-.23*(smile-cheeks)-.054*smile,
    dimple:.073*cheeks, squint:.32*pose.squint+.125*cheeks,
    awake:.35*(pose.awake ?? 0)+.13*attention,
    brow:.36*pose.brow-.032+.14*attention, inner:.19*pose.inner+.044*attention,
    arch:pose.arch+.075*attention,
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

async function reader(world, renderer) {
  const small = film.fineness === 0, faces = createFaces({ small }), take = takeOf('Sophia reads the door');
  await faces.prepare([who], rests());
  const map = new T.CanvasTexture(document.createElement('canvas')), uniforms = { portrait:{ value:map }, beam:{ value:0 }, strong:{ value:0 } };
  map.colorSpace = T.SRGBColorSpace;
  // The portrait comes as a picture for the screen, so it is taken back into light before the lens of the film develops it. Over the cheek that looks at the glass go the pale traces of the writing.
  const material = new T.ShaderMaterial({ uniforms, transparent:true, depthFunc:T.AlwaysDepth,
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
        if (c.a < .003) discard;
        // Coverage changes how much we see of a strand, never its focal distance.
        float behind=max(.13*back,.081*neck);
        gl_FragDepth=gl_FragCoord.z+.5*depth.y*(1./(depth.x+behind)-1./depth.x);
        // Keep the fine texture of the portrait under the wash of light.
        // Let the warmer light diffuse further into the shadow side.
        vec4 local=textureLod(portrait,at,log2(float(textureSize(portrait,0).x)*.005));
        vec3 detail=c.rgb-local.rgb;
        float flesh=smoothstep(.013,.05,c.r-c.b)*smoothstep(.94,1.,local.a)*(1.-smoothstep(.03,.09,length(detail)));
        vec3 skin=undeveloped(c.rgb);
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
  let kept, painted;
  return (progress, beam, strong, fine = 2) => {
    uniforms.beam.value = beam;
    uniforms.strong.value = strong;
    // Pose, camera and changing illumination all sample the same instant, including in a 24 fps preview.
    const pixels = opticsSize(portraitPixels(fine, renderer.domElement.height),4096);
    if (progress === painted && kept === pixels) return;
    painted = progress;
    const pose = readingPose(take, 4.29*progress);
    map.image = faces.draw(who, pose, pixels/(small ? 1 : 2), glassLight(beam, strong), 1);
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
  const set = new T.Group();
  set.add(room, warm, cold);
  world.add(set);
  return set;
}

const way = track([[0, .050, -.012, 1.073, .034, .002, 0, 22, 26, .012], [4.6, .010, .004, .955, .020, .010, 0, 22, 26, .004]]);

export async function createSophia({ renderer }) {
  const world = new T.Scene(), panes = new T.Scene(), sparks = new T.Scene(), camera = new T.PerspectiveCamera(22, 16/9, .02, 8);
  world.background = new T.Color(.0008, .0012, .0018);
  const [expose, glass, touched, set] = await Promise.all([reader(world, renderer), model('glass-plate'), picture('glass-touched'), workshop(world)]);
  expose(0, 0, .5);
  // Both eyes read the same side of the glass. Keep the near edge clear
  // of her face and take the reflection from the centre of the plate.
  const centre = new T.Vector3(.263, .030, .270);
  const around = await roomSeenInTime(renderer, world, centre.toArray(), 128);
  const room = new T.Scene();
  room.background = world.background;
  room.add(set);
  const lens = macroLens({ world, panes, sparks, camera, before:device => backdrop.draw(device) });
  const backdrop = defocusedSet(room, camera, lens);
  world.add(backdrop.layer);
  const plate = createPlate({ lens, shape:glass.plate, touched, around:around.texture }), pages = [];
  panes.add(plate.pane);
  sparks.add(plate.sparks);
  for (let i = 0; i < 7; i++) pages.push(plate.write(pageOfSigns(70+i, [-.142, -.142, .142, .142], .0056+.0007*(i%3)), .0070-.0022*i, { ink:[.36, .66, 1] }));
  plate.look.rim.value.setRGB(.009, .059, .093);
  plate.look.lampFrom.value.set(-.4, .2, -.4);
  plate.look.lampLight.value.setRGB(.004, .0026, .0014);
  const place = new T.Matrix4().compose(centre, new T.Quaternion().setFromEuler(new T.Euler(-.05, -.55, .035, 'YXZ')), new T.Vector3(1, 1, 1)), straight = new T.Matrix4();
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
  function dispose() { lens.dispose(); around.dispose(); backdrop.dispose(); }
  return { scene:lens.scene, inner:[...lens.inner, room], camera, update, dispose };
}

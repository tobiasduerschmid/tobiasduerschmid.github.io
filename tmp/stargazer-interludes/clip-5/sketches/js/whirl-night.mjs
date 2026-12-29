// What lies outside their ship: the star they are leaving, in its shell, the night round it, and the ships of all the others who leave with them.
// All of it is so far away that it stands still while the camera moves through the ship. The painter of the star therefore gets a camera that only turns with ours.
//
//   const night = await createNight({ renderer, star, fleet });   the numbers of js/whirl-scene.mjs
//   scene.add(night.root);
//   night.paint(seconds, camera);                               once in every picture, when the camera stands where it will stand
import * as T from '/three/three.module.js';
import { risingShell } from '/js/building-shell.mjs';
import { parts } from '/js/voidbound/cathedral-shape.mjs';
import { sequence } from '/js/sea.mjs';

const v3 = (...p) => new T.Vector3(...p), tau = 2*Math.PI;
/** A frame that looks AHEAD with its third axis, as upright as it can. */
const frame = (ahead, up) => { const right = up.clone().cross(ahead).normalize(); return new T.Matrix4().makeBasis(right, ahead.clone().cross(right), ahead); };

/** Which side of the shell looks at us, as in the approved picture of clip 2: a rose window, and we stand a little beside and below it. */
function facing([beside, over]) {
  const rose = v3(...parts.rose[8].middle).normalize(), north = v3(0, 1, 0).addScaledVector(rose, -rose.y).normalize(), east = north.clone().cross(rose);
  return { towardsUs:rose.addScaledVector(east, beside).addScaledVector(north, over).normalize(), north };
}

// The look of the shell in clip 5: the star behind the plates keeps its grain and never burns out.
const look = { calm:.94, hems:1.12, starGain:.68, grain:1.35, vignette:0, exposure:1, corona:.22, halo:.24, glowing:.095, ribs:1.05, ember:.37, seams:.21 };

/** The others. Each of them flies straight away from the star, behind a sail that throws its light back, and so far that we see a spark: most of them small, a few near. */
function sparks({ way, half, count, seed, from, to }) {
  const random = sequence(seed), east = way.clone().cross(v3(0, 0, 1)).normalize(), north = east.clone().cross(way), places = [], own = [];
  // They left in many waves, some in companies, so they stand in loose clouds and not evenly.
  const clouds = Array.from({ length:9 }, () => [random()*tau, .2 + .8*random()]);
  while (places.length < 3*count) {
    let around = random()*tau, out = from + (to - from)*random()**1.6;
    if (random() < .45) { const [a, r] = clouds[Math.floor(random()*clouds.length)]; around = a + .5*(random() + random() - 1); out = from + .9*(to - from)*Math.max(0, r + .35*(random() + random() - 1)); }
    const far = Math.tan(half)*out, place = way.clone().addScaledVector(east, far*Math.cos(around)).addScaledVector(north, far*Math.sin(around)).normalize();
    places.push(place.x, place.y, place.z);
    // Bright ones are rare. The colour runs from pale gold for sails that face us to deep amber for those that turn away.
    own.push(random()**7, random(), random()**2);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('own', new T.Float32BufferAttribute(own, 3));
  const mesh = new T.Points(shape, new T.ShaderMaterial({
    uniforms:{ screen:{ value:1080 }, strength:{ value:1 } }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 own; varying vec3 glow; uniform float screen, strength;
      void main(){
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=.999999*gl_Position.w;
        float size=1.5+4.2*own.x; gl_PointSize=2.6*size*screen/1080.;
        glow=mix(vec3(1.,.36,.055),vec3(1.,.62,.20),own.y)*(.22+1.0*own.z+5.0*own.x)*strength;
      }`,
    fragmentShader:`varying vec3 glow; void main(){ vec2 p=2.*gl_PointCoord-1.; gl_FragColor=vec4(glow*(exp(-9.*dot(p,p))-.0001),1.); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -90;
  return mesh;
}

/** STAR and FLEET as in js/whirl-scene.mjs. SKY: how the night is turned behind the star, as Euler angles, NIGHTS: how bright its stars are. */
export async function createNight({ renderer, star, fleet:others, sky = [-.8, .9, 0], nights = .4 }) {
  const way = v3(...star.way).normalize(), half = star.halfDegrees*Math.PI/180, { from, lean } = star;
  const root = new T.Group(), shell = await risingShell({ renderer }), { towardsUs, north } = facing(from);
  // The picture has +Z above and +X at the left.
  const toShell = frame(towardsUs, north).multiply(frame(way.clone().negate(), v3(-Math.sin(lean), 0, Math.cos(lean))).transpose());
  const skyTurn = new T.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0)).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...sky)));
  const night = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeScale(1, 1, -1).multiply(skyTurn.transpose()).multiply(toShell.clone().transpose())).elements;
  const inShell = v => v.clone().transformDirection(toShell).toArray(), stands = 1/Math.sin(half), eye = inShell(way.clone().negate()).map(x => x*stands);
  // Between us and the star lie the water and the glass. TINT is what they leave of its light.
  const tint = { value:v3(1, .87, .66) };
  Object.assign(shell.sheet.material.uniforms, { tint });
  shell.sheet.material.fragmentShader = shell.sheet.material.fragmentShader.replace('uniform sampler2D picture;', 'uniform sampler2D picture; uniform vec3 tint;').replace(/vec4\(undeveloped\((.*)\),0\.\)/, 'vec4(undeveloped($1)*tint,0.)');
  const fleet = sparks({ way, half, ...others }), size = new T.Vector2();
  root.add(shell.sheet, fleet);
  const axes = [v3(), v3(), v3()];

  function paint(seconds, camera, own = {}) {
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(...axes);
    axes[2].negate();
    renderer.getDrawingBufferSize(size);
    fleet.material.uniforms.screen.value = size.y;
    shell.paint(3 + seconds, { ...look, eye, look:axes.map(inShell), focal:800*camera.projectionMatrix.elements[0], sky:night, nights, closest:(stands - 1.2)*.7, ...own });
  }
  return { root, paint, shell, fleet, dispose:() => shell.dispose() };
}

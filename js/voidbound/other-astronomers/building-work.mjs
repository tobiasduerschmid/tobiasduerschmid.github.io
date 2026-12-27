// The builders at work, from near: a girder of the shell runs away from us towards the star. First comes a lattice of wire, and on it the metal closes.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';
import { grownTo } from './building-shell.mjs';
import { breathOfIce, tether } from './building-things.mjs';
import { alongPath } from './cosmos-path.mjs';
import { bronze } from './materials.mjs';
import { copies, inGroup, vector, view } from './set.mjs';
import { createSuited } from './suit.mjs';

const bay = .95, fine = 11, many = 60;
const course = [
  [0, [-1.75,2.05,4.35], [-.85,.02,-.70], .05],
  [1, [-1.30,1.75,3.75], [-.70,.04,-.70], .0],
];

/** The skin of metal: each place appears when the seam has come to it, first along the wire and then inwards, and is still hot there. */
function closing(material, state) {
  const before = material.onBeforeCompile;
  material.side = T.DoubleSide;
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.closed = state;
    shader.vertexShader = 'attribute vec4 born; varying vec3 vBorn;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBorn = born.rgb;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float closed; varying vec3 vBorn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float grain_ = stuffWhat.b - .5, age = (closed - vBorn.r)*7. - (1. - vBorn.g)*.55 + (vBorn.b - .5)*.35 + .10*grain_;
        // In the middle of each bay a window stays open.
        float hole = vBorn.g - .42 + .03*grain_, there = smoothstep(0., .012, age)*smoothstep(0., .02, hole), fresh = exp(-max(age, 0.)*7.);
        totalEmissiveRadiance += vec3(4.6,1.5,.30)*fresh*fresh*(.35 + 1.1*exp(-max(age, 0.)*30.));
        roughnessFactor = mix(roughnessFactor, .25, .5*fresh);`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = there;');
  };
  material.customProgramCacheKey = () => 'metal that closes on a lattice';
  return material;
}

export async function createWork({ scene, light, shell }) {
  const root = inGroup(scene), { star } = light, state = { value:0 };
  const [parts, near, distant] = await Promise.all([model('building-girder'), createSuited({ seed:11, star }), createSuited({ seed:8, star })]);
  // Along its own axis the girder is upright; here it runs into the depth.
  const girder = inGroup(root, [.62,-.62,0]), wire = bronze({ silt:0, wear:1.2, scale:.5 });
  girder.rotation.set(-Math.PI/2 + .02, 0, -.10);
  // Only the bays beside us show how they have grown together.
  copies(girder, parts.wire, wire, fine, (pose, i) => pose.position.set(0, (i - 3)*bay, 0));
  copies(girder, parts.far, wire, many - fine, (pose, i) => pose.position.set(0, (i + fine - 3)*bay, 0));
  const metal = new T.Mesh(parts.metal, closing(bronze({ silt:0, wear:1, scale:.6 }), state));
  metal.position.y = 1.2;
  girder.add(metal);
  for (const thing of girder.children) thing.castShadow = thing.receiveShadow = true;
  const lines = [tether(), tether()], ice = breathOfIce(star);
  for (const { root:body } of [near, distant]) body.scale.setScalar(1.25);
  root.add(near.root, distant.root, ice.mesh, ...lines.map(({ mesh }) => mesh));

  const toStar = vector(-.50,.20,-.84).normalize(), placed = vector(-.25,.62,.74).normalize(), turns = new T.Quaternion().setFromUnitVectors(toStar, placed.clone().negate());
  const basis = new T.Matrix4(), axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  /** Lets a builder lie with its breast towards BREAST and its tail towards REAR. */
  function lies({ root:body }, breast, rear) {
    const [x, y, z] = axes;
    z.copy(rear).normalize();
    y.copy(breast).negate().addScaledVector(z, breast.dot(z)).normalize();
    body.quaternion.setFromRotationMatrix(basis.makeBasis(x.crossVectors(y, z), y, z));
  }
  function draw(camera, seconds, part, fineness) {
    for (const worker of [near, distant]) worker.draw(fineness);
    const [eye, target, lean] = alongPath(course, .15 + .7*part), calm = (a, b) => Math.sin(a*seconds + b);
    camera.fov = 38;
    camera.updateProjectionMatrix();
    view(camera, eye, target, lean);
    camera.userData.aperture = fineness > 1 ? .14 : 0;
    // The seam of hot metal runs on just before its hands.
    state.value = .455 + .035*part;
    lies(near, vector(.15,-.86,-.50), vector(-1,.42 + .02*calm(.4, 0),.30));
    near.move(20 + seconds, { left:.70, right:.78 + .02*calm(.8, 1), spread:.95, energy:.08 });
    near.holdOn('right', vector(.22,-.16,-.35));
    lies(distant, vector(-.3,-.8,.3), vector(1,.35,.25));
    distant.move(31 + seconds, { look:.1, reach:.75 });
    distant.holdOn('left', vector(.95,-.2,-5.6));
    lines[0].lay(near, vector(-3.6,1.9,-4.5), seconds);
    lines[1].lay(distant, vector(.75,-.15,-3.6), seconds);
    ice.blow(distant, seconds, 6.4);
    light.follow(shell, camera, seconds, { eye:placed.clone().multiplyScalar(1.32).toArray(), turns, ...grownTo(.42 + .03*part), detail:[.5, .8, 1.1][fineness], vague:true, once:fineness ? undefined : 'work', halo:0, starGain:.55, grain:1.1, nights:.6, vignette:.1 }, near.root.position);
  }
  return { root, draw };
}

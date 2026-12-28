import { timeline } from './times.mjs';
// The finished shell of the star. It is the one of our earlier clips, drawn by its own painter and not changed in anything; this is a way
// of the camera through it, from beside a rose window, while generations build, to the finished ball over the green planet, and its first two counts.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { parts, archEnds } from '../cathedral-shape.mjs';
import { gentle } from '../gentle-light.mjs';
import { createPlanet } from './cosmos-planet.mjs';
import { curve } from './cosmos-path.mjs';
import { grownTo, risingShell } from './building-shell.mjs';
import { ease } from './sea.mjs';
import { vector } from './set.mjs';

// Everything here is measured in the shell's own frame: the star in the middle, the radius of the shell is 1.
const rose = vector(...parts.rose[8].middle).normalize();
const north = vector(0, 1, 0).addScaledVector(rose, -rose.y).normalize(), east = north.clone().cross(rose);
/** A place over the shell: how far from its middle, and how far beside the rose window, in radii along the ground. */
const over = (far, right, up) => rose.clone().addScaledVector(east, right).addScaledVector(north, up).normalize().multiplyScalar(far);

const way = {
  far:curve([0, .12, .32, .62, 1], [1.10, 1.22, 1.85, 2.44, 2.60]),
  right:curve([0, .2, .7, 1], [-.115, -.13, -.30, -.36]),
  up:curve([0, .2, .7, 1], [-.17, -.20, -.36, -.40]),
  // From a point just beyond the window the look goes to the middle of the star.
  inwards:curve([0, .08, .42, 1], [.04, .14, .92, .97]),
  lean:curve([0, 1], [.20, -.05]),
  focal:curve([0, .7, 1], [900, 1010, 1010]),
  // How far below the middle of the picture the planet's middle lies, in degrees.
  planet:curve([.30, .66, 1], [104, 75.6, 74.8]),
};

/** What the painter of the shell needs to know about the camera: eye, [right, up, ahead] and the focal length in a picture 1600 wide. */
function cameraAt(progress) {
  const eye = over(way.far(progress), way.right(progress), way.up(progress));
  const target = over(1.02, .16, .20).lerp(vector(0, -.12, 0), way.inwards(progress));
  const ahead = target.sub(eye).normalize(), right = ahead.clone().cross(rose.clone().multiplyScalar(1-way.inwards(progress)).addScaledVector(north, .15+way.inwards(progress))).normalize();
  right.applyAxisAngle(ahead, way.lean(progress));
  return { eye:eye.toArray(), look:[right, right.clone().cross(ahead), ahead].map(axis => axis.toArray()), focal:way.focal(progress) };
}

/** How the night sky lies round the shell: blue clouds of the Milky Way stand beside the ball, and its bright rose middle is out of the picture. */
const night = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(4)).elements;

/** Where the building began: beyond the rose window, far round the star. So the last gaps close on the side that we see. */
const began = (() => {
  const towards = over(1, way.right(1), way.up(1)), ahead = towards.addScaledVector(rose, -towards.dot(rose)).normalize();
  return rose.clone().multiplyScalar(Math.cos(1.13)).addScaledVector(ahead, -Math.sin(1.13)).toArray();
})();

/** The moments of the film at which "They taught their star to count" begins and ends, if she says it. */
async function sentence() {
  const { lines } = timeline;
  return lines.find(({ words }) => words.startsWith('They taught their star to count'));
}

/** The deepest moments of the two dims, in seconds of the shot. */
const countsOf = (duration, from, said) => said ? [said.at-from+.25, Math.min(duration-.75, said.until-from)] : [duration-4.1, duration-2.7];

/** Generations pass: how much of the shell stands after this SHARE of the time until the last frame closes. */
const grownAt = share => share >= 1 ? 1 : .385+.435*share+.18*ease(.93, 1, share);
/** The state of the building, whose lights go out and whose shapes get those of the finished shell before the last frame closes. */
function growing(grown, fineness) {
  const { sparks = 0, detail = 1, ...state } = grownTo(grown, began), rest = 1-ease(.86, .99, grown);
  return { ...state, sparks:sparks*rest, detail:(1+(detail-1)*rest)*[.45, .75, 1][fineness] };
}

/** When the last frame has closed, and when the light comes back, before the FIRST dim. */
const firstTime = first => ({ closed:first-1.95, opens:first-1.8 });

/** How far the mirrors are shut. The first dim comes with the beginning of the sentence, the second with its end. Both are over before the shot is. */
function shutAt(seconds, duration, from, said) {
  const counts = countsOf(duration, from, said);
  // The finished shell shuts for the first time, is dark for a moment, and opens before it begins to count.
  const { closed, opens } = firstTime(counts[0]), opening = ease(closed-(gentle() ? 1.6 : .7), closed, seconds)*(1-ease(opens, counts[0]-.85, seconds))*(gentle() ? .45 : 1);
  if (gentle()) {
    // Less flicker: a slow shallow wave instead of a dim, as in clip 2.
    const wave = counts.reduce((sum, at) => { const s = (seconds-at)/1.4+.5; return sum+(s > 0 && s < 1 ? .3*Math.sin(Math.PI*s)**2 : 0); }, 0);
    return Math.max(opening, wave);
  }
  const dim = at => ease(at-.46, at-.06, seconds)*(1-ease(at+.12, at+.60, seconds));
  return Math.max(opening, .93*(dim(counts[0])+dim(counts[1])));
}

// This is a time lapse of the aggregate work of many assembly lines.
// The metre-scale machines have disappeared far below a pixel by now.
function assembly(seconds) {
  const front = start => archEnds.ends*(.97-2.4*ease(start,3.47+start,seconds));
  return seconds<4.6 ? [front(-.18),front(.05)] : [-1,-1];
}

export async function createStar({ renderer }) {
  const said = await sentence();
  const shell = await risingShell({ renderer });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 16/9, .1, 10);
  const planet = await createPlanet();
  planet.renderOrder = 2;
  scene.add(shell.sheet, planet);
  // The picture of the shell was approved with its own glow and its own darker corners. The lens adds nothing.
  scene.userData.look = { warmth:0, vignette:0, shade:0, bloom:0 };

  function update({ seconds, duration, from, fineness = 2 }) {
    planet.setFineness(fineness);
    // Enter with the hub already in view and hold the construction in
    // frame. Rejoin the original path before the first dim.
    const sweep = seconds + 1.01*(1-ease(1,4.7,seconds));
    const progress = Math.min(1, sweep/duration), view = cameraAt(progress), shut = shutAt(seconds, duration, from, said), near = 1-ease(.1, .5, progress);
    const counts = countsOf(duration, from, said), { closed, opens } = firstTime(counts[0]), grown = grownAt(sweep/closed);
    // When the mirrors open for the first time, the light that was shut in breaks out over the arches.
    const breaks = ease(opens, opens+.7, seconds)*(1-ease(opens+.9, opens+2.6, seconds));
    shell.paint(3+seconds, { ...view, bridge:assembly(seconds), shut, sky:night, calm:.94, hems:1.12+1.28*near, starGain:.72+.12*breaks, grain:1.3, vignette:.18, exposure:1.05+.12*breaks, corona:.25+.405*breaks, halo:.47*ease(.8, 1, grown)+.47*breaks, glowing:.095+.12*breaks, ribs:1.12+.6*breaks, ...growing(grown, fineness), ember:.37, seams:.21+2.3*near, vague:fineness < 2 });
    camera.fov = 2*Math.atan(450/view.focal)*180/Math.PI;
    camera.updateProjectionMatrix();
    camera.userData.aperture = 0;
    // The planet lies between us and the star, so its near side is in shadow and only its rim is lit.
    const { centre, sun, toPlanet, brightness } = planet.uniforms, rises = way.planet(progress)*Math.PI/180;
    planet.visible = progress > .3;
    centre.value.set(-.16, -Math.sin(rises), -Math.cos(rises)).normalize().multiplyScalar(1.22);
    sun.value.set(.08, .34, -.94).normalize();
    toPlanet.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(1.1, .4+.004*seconds, .2)));
    brightness.value = 1.10*(1-.86*shut);
  }
  return { scene, camera, update, dispose() { shell.dispose(); } };
}

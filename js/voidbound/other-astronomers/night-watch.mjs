// The discovery: one camera move from the first wing beat to the great picture, and later the second plate and the sky that goes out.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { signal } from './swimmer.mjs';
import { ease } from './sea.mjs';
import { view } from './set.mjs';
import { glassAt } from './rotunda.mjs';
import { eyeLevel } from './spectrum.mjs';

const mix = (a, b, t) => a + (b - a)*t;
/** A soft way through PLACES: [time, x, y, z …]. It has no speed at the first and at the last one. */
function way(...stops) {
  // Two identical keys are a hold. Tangents from outside the hold would
  // carry the swimmer forward through the glass and then back out again.
  const slope = stops.map((stop, i) => {
    const before = stops[i - 1], after = stops[i + 1];
    const resting = key => !key || stop.every((value, j) => !j || key[j] === value);
    if (resting(before) || resting(after)) return stop.map(() => 0);
    return stop.map((_, j) => (after[j] - before[j])/(after[0] - before[0]));
  });
  return time => {
    let i = stops.findIndex(stop => stop[0] > time); i = i < 0 ? stops.length - 1 : Math.max(1, i);
    const [a, b] = [stops[i - 1], stops[i]], long = b[0] - a[0], t = Math.min(1, Math.max(0, (time - a[0])/long)), u = t*t, w = u*t;
    return a.slice(1).map((v, j) => v*(2*w - 3*u + 1) + slope[i - 1][j + 1]*long*(w - 2*u + t) + b[j + 1]*(3*u - 2*w) + slope[i][j + 1]*long*(w - u));
  };
}

// Seconds of the film. What Sophia says stands beside them.
const eye = way(
  [108.0, 1.5, 1.0, 5.3], [112.0, 1.9, .7, 4.7], [115.4, 2.7, .2, 4.4], [119.6, 2.2, .1, 4.9], [124.6, .15, .74, 4.95],
  [136.4, 0, .72, 4.45], [138.4, 0, .70, 4.7], [146.6, 0, .05, 9.1], [151.6, 0, .0, 9.5]);
const aim = way(
  [107.6, -4.6, -.3, 3.0], [109.4, -3.6, -.4, .6], [111.8, -1.6, -.5, -2.4], [115.4, -.9, -.2, -3.2], [119.6, -.2, .05, -3.3], [124.6, 0, .82, -3.3],
  [136.4, 0, .84, -3.3], [138.4, 0, .80, -3.3], [146.6, 0, .0, -3.3], [151.6, 0, .0, -3.3]);
const opening = way([108, 39], [124.6, 40], [138.4, 40], [147, 42], [151.6, 42]);

// The wrist angles and depth put the two outstretched pads just off
// the curved front, above the raised metal around its edge.
const swimmerAt = way(
  [107.6, .45, .35, 4.9], [109.6, -.45, .05, 3.3], [111.0, -1.05, -.15, 1.9], [113.0, -2.35, -.8, -.5], [115.4, -3.13, -1.15, -1.6622], [122.6, -3.13, -1.15, -1.6622],
  [125.4, -3.5, -3.7, -.6], [138.5, -.6, -4.6, -.4], [145.5, 0, -2.74, .0], [151.6, 0, -2.82, -.05]);
const swimmerTurn = way(
  [107.6, .05, .30, -.75], [109.6, .10, .36, -.92], [111.0, .06, .34, -.70], [113.0, -.02, .26, -.10], [115.4, .08, .101, .04], [122.6, .08, .101, .04],
  [125.4, -.5, .6, .2], [138.5, .35, -.1, 0], [145.5, .98, 0, 0], [151.6, 1.02, 0, 0]);

/** Height of the picture in points for something one metre high at one metre's distance. */
const pixels = (renderer, camera) => renderer.getDrawingBufferSize(new T.Vector2()).y*camera.projectionMatrix.elements[5]*.5;

export function nightWatch({ scene, room, glass, other, sky, far, heads, keep, camera, swimmer, glassLight, plateLight:onSwimmer, renderer }) {
  const amber = new T.Color(1.31, .59, .129), water = new T.Color(.013, .235, .71), light = new T.Color(), lamp = new T.Color(), sea = new T.Color();
  // The blue window high on the far side skims the wing ridges as the
  // astronomer crosses the room. Its reflection fades with the open sea.
  const skylight = new T.PointLight(new T.Color(.12, .56, 1), 0, 11);
  skylight.position.set(-3.7, 3.6, .5);
  skylight.userData.noHaze = true;
  scene.add(skylight);
  /** NEAR and ASIDE belong to the light on whoever is close to the glass, NIGHT to the blue that comes in from outside. */
  function lit(lamps, state, near, night = 1, aside = 0) {
    const { mean, share } = glass.show(state);
    light.copy(mean).multiplyScalar(state.light*mix(1.68, 1.62, share));
    onSwimmer(light);
    skylight.intensity = 31*night;
    room.illuminate(lamp.copy(amber).multiplyScalar(lamps), light, sea.copy(water).multiplyScalar(night), near, aside); room.shafts(clock, lamps*state.haze);
  }
  function lookThrough(at, target, angle, aperture, sharp) {
    if (camera.fov !== angle) { camera.fov = angle; camera.updateProjectionMatrix(); }
    view(camera, at, target); camera.userData.aperture = aperture;
    // SHARP is [place, share]: the focus goes from that place to the target.
    if (sharp) camera.userData.focus = mix(camera.position.distanceTo(new T.Vector3(...sharp[0])), camera.userData.focus, sharp[1]);
  }

  let clock = 0;
  /** What the arms and wings do while the map is made: first both hands go to the ring, then one is laid on the glass, a wing begins to open, and at last both are wide open. */
  function gesture(time) {
    const off = 1 - ease(122.6, 124.4, time);
    return {
      // An inward double wave while testing the map. Later the open wings answer the peaks.
      ...(time < 125 ? signal(time, 109.2, 1, 1, 4.2) : signal(time, 143.3, 2, 1.34, 6.2)),
      energy:mix(.9, .35, ease(110, 115, time)), left:.86*ease(112.0, 115.2, time)*off, right:(.55*ease(112.0, 114.6, time) + .31*ease(115.3, 116.6, time))*off,
      palm:ease(113.5, 115.1, time)*(1 - ease(123.1, 124, time)), look:Math.max(.45*ease(118, 122, time)*(1 - ease(123, 125, time)), .72*ease(140, 146, time)),
    };
  }

  function discovery({ time:now, beats }) {
    // The camera used to hold here for a much slower count. Take out the
    // hold only while the display fills the frame, retaining both ends of
    // the move at their original speed. Each row follows the voice itself.
    const release = beats[4]+.69;
    const time = now + (138.14-release)*ease(124.1,release,now);
    const warm = beats.map(at => ease(at-.065, at+.135, now));
    const all = warm.reduce((a, b) => a + b)/5, full = ease(137.6, 145, time)*all;
    lit(mix(8, 11, full), {
      sort:ease(116.7, 119.7, time), sink:ease(119.8, 121.8, time), part:ease(121.2, 124.1, time), warm, strength:mix(1, 1.35, all),
      dark:mix(mix(.63, .97, ease(118.9, 122, time)), .99, full), edge:mix(1, .55, ease(121, 124, time)), light:mix(.42, 3.52, full), haze:.39*(1 - ease(115.2, 118.6, time)),
    }, mix(1, 1.5, full));
    const [px, py, pz] = swimmerAt(time), [rx, ry, rz] = swimmerTurn(time);
    lookThrough(eye(time), aim(time), opening(time)[0], mix(.7, .25, ease(121, 124, time)), [[px, py, pz], ease(112.2, 114.6, time)]);
    room.beam(1 - ease(112.6, 115.5, time), [px, py, pz]); scene.environmentIntensity = mix(1.08, .38, ease(137, 142, time));
    const pose = gesture(time);
    // The clustered bubbles just above the wrist cast blue back on the palm.
    glassLight(-2.65, -.41, glassAt, 1.15*pose.palm);
    swimmer(clock, [px, py + .03*(1 - pose.palm)*Math.sin(time*.9), pz], [rx, ry, rz], pose);
    other.group.visible = false; sky.show(.35);
  }

  /** The second plate comes in from the left, lies down on the first one and is pushed until every peak covers a peak. */
  // Keep one pad on the moving plate, then push off before turning.
  const atPlate = -1.7156;
  const plateLight = (x, y, z, power) => glassLight(-3.05+x, -.59+y, glassAt+z, power);
  function comparison({ seconds }) {
    scene.environmentIntensity = .3;
    const s = seconds, near = ease(.4, 3.6, s), over = ease(5.0, 9.4, s), x = -mix(.95, .29, near)*(1 - over);
    const y = -.10*(1 - near), z = .55*(1 - near), aligned = ease(8.4, 10.5, s);
    lit(8, { sort:1, sink:1, part:1, warm:[1, 1, 1, 1, 1], strength:1.3, dark:.99, light:1.5, edge:.45, haze:0 });
    other.group.visible = true; other.move(x, y, z); other.brightness(mix(1.34, .55, aligned));
    lookThrough([mix(-1.6, 0, ease(0, 9.5, s)), mix(1.0, eyeLevel, ease(0, 9.5, s)), mix(5.0, 5.6, ease(0, 9.5, s))], [mix(-.7, 0, ease(0, 9.5, s)), .66, glassAt], 40, .25);
    // One palm lies on the plate and takes it along.
    plateLight(x, y, z, mix(1.18, .74, aligned));
    swimmer(clock, [-4.1 + x, -1.25 + y, atPlate + z], [.06, -.10, .05], { energy:.25, left:.3, right:.9, palm:1, relax:ease(8.83, 9.2, s), ...signal(s, 6, 1, .64, 4) }); room.beam(.16, [-4.1, -1.2, -1.7]);
    sky.show(.35);
  }

  // It goes down before it comes to the middle, and then its head stays just under the feet of the eleven peaks while the camera draws back: in the middle .91 metres lower than BELOW.
  const below = -2.06;
  /** The stars of the dome go out, then the lamps. */
  function question({ seconds:s }) {
    const down = ease(0, 5.5, s), out = ease(2.8, 9.4, s), come = ease(0, 5.6, s), sinks = ease(0, 1.9, s);
    scene.environmentIntensity = mix(.30, .22, down);
    const palm = 1 - ease(.2, 2.4, s);
    plateLight(0, 0, 0, .74*palm);
    // At the end only the peaks are left, and the light that they throw on the one who looks at them.
    lit(8*(1 - out), { sort:1, sink:1, part:1, warm:[1, 1, 1, 1, 1], strength:1.3, dark:.99, light:mix(1.5, .05, out), edge:.45*(1 - .9*out), haze:0 }, mix(1, 60, out*out), 1 - .97*out, 2.2*out);
    other.group.visible = true; other.move(0, 0, 0); other.brightness(.55*(1 - .8*out));
    lookThrough([0, mix(eyeLevel, -1.6, down), mix(5.6, 6.6, down)], [0, mix(.66, .95, down), mix(glassAt, -2.6, down)], mix(40, 60, down), mix(.25, .30, down));
    const push = .043*ease(.12, .9, s)*(1 - ease(1.3, 2.5, s));
    swimmer(clock, [mix(-4.1, 0, come), mix(-1.25, below - .91*come, sinks), mix(atPlate, -.5, come) + push], [mix(.06, .98, come), -.10*(1 - come), .05*(1 - come)], { energy:mix(.25, .35, come), left:mix(.3, .2, come), right:mix(.9, .2, ease(.2, 3, s)), palm, relax:palm, look:.72*ease(3, 6, s), ...signal(s, 3.5, 2, 1.18, 5.8) });
    room.beam(.16*(1 - come), [-4.1, -1.2, -1.7]); sky.show(mix(.35, 3.25, down), out);
  }

  return frame => {
    clock = frame.time;
    (({ other:comparison, meaning:question })[frame.name] ?? discovery)(frame);
    // Points and thin things need to know how large a metre is in this picture. While somebody counts, and while somebody is in awe, nothing moves but the one who looks.
    const size = pixels(renderer, camera), { time } = frame;
    glass.fit(size); sky.fit(size); far(size); keep(Math.min(time, 121.8));
    heads.show(time, 1 - ease(121.2, 124.2, time), size, angle => .12 + .88*ease(.5, 1.0, Math.abs(Math.atan2(Math.sin(angle + 1.95), Math.cos(angle + 1.95)))));
  };
}

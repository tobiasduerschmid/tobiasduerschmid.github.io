import { glassOutline, shutterCrops } from './scene-sun.mjs';
import { drawDrift } from './drift.mjs';
import { earthFallback } from './earth-fallback.mjs';
import { jumpFlight } from './jump-flight.mjs';
import { flightClock } from './flight-clock.mjs';
import { rescueFlight } from './rescue-flight.mjs';
import { yardCanvas } from './yard-arm-canvas.mjs';
import { alarm, pops, wireEnd } from './bay-light.mjs';
import { launchAt } from './launch.mjs';
import { dockTrack } from './scene-sun.mjs';

export { prepareJump } from './jump-flight.mjs';

// The software camera paints an opaque sky over the CSS blackout.
// Draw the timer in screen space before darkening the entire picture.
export function jumpOverlay(ctx, voiceTime, darkness) {
  flightClock(ctx, voiceTime);
  if (darkness <= 0) return;
  ctx.save();
  ctx.globalAlpha = darkness;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

// Lighting, particles and perspective are drawn in the coordinate space of the cinematic plates.
const tau = Math.PI * 2;
const fraction = value => value - Math.floor(value);
const noise = seed => fraction(Math.sin(seed * 895.7 + 1.51) * 3285.318);
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

function glow(ctx, x, y, radius, color, intensity, height = radius) {
  if (intensity <= 0 || radius <= 0 || height <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, height);
  ctx.globalAlpha *= Math.min(1, intensity);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function sun(ctx, x, y, strength) {
  glow(ctx, x, y, 195, '#ff9c4c', strength * 0.38);
  glow(ctx, x, y, 525, '#ffb98c', strength * 0.65, 3.5);
  glow(ctx, x, y, 410, '#ffb971', strength * 0.22, 16);
  for (const [distance, size] of [[0.32, 12], [0.37, 28], [0.9, 75], [1.33, 37]]) {
    glow(ctx, x + (800 - x) * distance, y + (450 - y) * distance, size, '#74deff', strength * 0.14);
  }
}

// The departure plate is the first frame of the orbit, seen with the yard's
// camera at the end of its track. The three nozzles were surveyed in the berth
// from the middle of it, on this 1600 x 900 gate. They lie at the focal
// distance, where a unit of the dock is as large as a pixel of the film.
const berthedBells = [[450,331], [487,400], [414,385]];
const atCut = launchAt('departure',0);
const shifted = [-dockTrack[0], dockTrack[1]+atCut.trim-atCut.gain];
const departureBells = berthedBells.map(bell => bell.map((v,i) => v+shifted[i]*900/941));
function engines(ctx, time) {
  const launch = launchAt('departure',time);
  const throttle = launch.engines * (0.8 + 0.13 * Math.sin(time * 2) + 0.07 * Math.sin(time * 5.2));
  for (const [x, y] of departureBells) {
    ctx.save();
    ctx.translate(x,y);
    glow(ctx, 0, 0, 58, '#179cff', throttle * 0.32);
    glow(ctx, -75, 0, 152, '#65eaff', throttle * 0.26, 6);
    for (let i = 0; i < 16; i++) {
      const d = fraction(time * (0.86 + noise(i)) + i * 0.62);
      const offset = (noise(i * 3) - 0.5) * (14 + d * 16);
      glow(ctx, -240 * d, offset, 30, '#9ceaff', 0.19 * (1 - d), 1.8);
    }
    ctx.restore();
  }
  const limb = 383;
  const sunrise = launch.sunrise * (0.4 + 0.36 * smooth(time / 31));
  sun(ctx, 1334, limb, sunrise);
  glow(ctx, 1334, limb - 6, 20, '#fff1dc', 2 * sunrise);
}

function shipyard(ctx, time, berthed) {
  yardCanvas(ctx, time, glow, berthed);
}

function compute(ctx, time) {
  const pulse = 0.54 + Math.sin(time * 2.8) * 0.2;
  glow(ctx, 800, 250, 165, '#25faff', pulse * 0.72);
  glow(ctx, 800, 250, 392, '#6ffff8', pulse, 3);
  glow(ctx, 800, 715, 90, '#11f7ff', pulse * 0.35, 158);
  // A soft sweep along the tilted brass rings follows the contour of the spherical processor.
  for (const [rx, ry, y, speed] of [[284, 52, 304, 0.58], [345, 275, 281, -0.36], [87, 87, 250, 0.8]]) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = ry === 87 ? '#6bffff' : '#ffe2a1';
    for (let j = 0; j < 2; j++) {
      const a = time * speed + j * Math.PI;
      for (let i = 0; i < 20; i++) {
        const t = a - Math.sign(speed) * i * 0.019;
        if (ry === 52 && Math.sin(t) < 0) continue;
        ctx.globalAlpha = (1 - i / 20) * 0.7;
        ctx.beginPath();
        ctx.ellipse(800, y, rx, ry, 0, t, t + 0.018);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 74; i++) {
    const p = fraction(noise(i) + time * (0.08 + noise(i * 2) * 0.08));
    const x = (i % 2 ? 1215 : 385) + (i % 2 ? -1 : 1) * 24 * p + 13 * Math.sin(i + p * 10);
    glow(ctx, x, 570 * (1 - p), 2 + noise(i) * 3, '#82ffff', Math.sin(p * Math.PI) * 0.6);
  }
}

function reunion(ctx, time) {
  sun(ctx, 946, 34, 0.54 + 0.27 * Math.sin(time * 0.57));
  for (let i = 0; i < 84; i++) {
    const depth = noise(i + 22);
    const p = fraction(noise(i) + time * (depth + 0.33) * 0.034);
    const x = 555 + noise(i * 5 + 23) * 470 + Math.sin(time * 0.48 + i) * 28;
    glow(ctx, x, 545 - 561 * p, 1 + depth ** 3 * 7, '#ffe6a8', Math.sin(p * Math.PI) * 0.56);
  }
}

// The bridge displays the orbital track of the survey buoy.
function search(ctx, time, gpu) {
  ctx.fillStyle = gpu ? '#02112670' : '#021126c9';
  ctx.fillRect(-1, -1, 1602, 902);
  ctx.globalCompositeOperation = 'lighter';
  const target = [921, 241];
  const origin = [668, 378];
  const plotted = smooth((time - 1.4) / 4);
  ctx.lineWidth = 1.5;
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.ellipse(800, 313, i * 102, i * 33, -0.19, 0, tau);
    ctx.strokeStyle = '#83eeff57';
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const p = fraction(time / 4.3 + i * 0.25);
    ctx.beginPath();
    ctx.arc(...target, 11 + p * 124, 0, tau);
    ctx.globalAlpha = (1 - p) * 0.78;
    ctx.strokeStyle = '#ffbc60';
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < plotted * 33; i++) {
    const p = i / 33;
    glow(ctx, origin[0] + 253 * p, origin[1] - 137 * p - 43 * Math.sin(p * Math.PI), 3.8, '#9eefff', 0.85);
  }
  for (const [pos, tint] of [[origin, '#64faff'], [target, '#ffa03d']]) {
    glow(ctx, ...pos, 52, tint, 0.58);
    glow(ctx, ...pos, 12, '#ffffff', 1);
    glow(ctx, ...pos, 68, tint, 0.8, 2);
  }
}

function receiver(ctx, time) {
  const phase = fraction(time / 2.7);
  const x = 555 * phase;
  sun(ctx, 407, 157, 0.32 + 0.2 * Math.cos(time * 1.6));
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#6af6ff';
  ctx.beginPath();
  for (let i = 0; i < 550; i += 2) {
    const weight = Math.exp(-Math.pow((i - x) / 69, 2));
    const signal = 28 * Math.sin(i / 9 + time * 4) * Math.sin(i / 3 + time * 8);
    ctx.lineTo(i, 493 + i * 0.028 + weight * signal);
  }
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  glow(ctx, x, 496, 100, '#00fff7', 0.46, 56);
  glow(ctx, 1260, 221, 20, '#30fff7', 0.22 + 0.15 * Math.sin(time * 4));
}

function emergency(ctx, time) {
  const lamps = 0.12 + 0.5 * alarm(time);
  glow(ctx, 1300, 98, 600, '#ff371a', lamps * 0.5);
  glow(ctx, 355, 524, 270, '#ff3618', lamps * 0.42, 86);
  ctx.lineCap = 'round';
  // Whenever the torn cable spits, a handful of drops falls from its end.
  for (const [n, { at, size }] of pops.entries()) for (let i = 0; i < 60 * size; i++) {
    const seed = 97 * n + i, t = time - at, life = 0.4 + 0.7 * noise(seed * 4);
    if (t < 0 || t > life) continue;
    const vx = 260 * (noise(seed + 93) - 0.5), vy = -130 * noise(seed);
    const x = wireEnd[0] + vx * t / (1 + t * 0.5), y = wireEnd[1] + vy * t + 470 * t * t;
    ctx.globalAlpha = (1 - smooth(t / life)) * 0.78;
    ctx.strokeStyle = i % 3 ? '#ffbb62' : '#fff4cd';
    ctx.lineWidth = 0.7 + noise(seed * 6) * 1.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - vx / 56, y - (vy + 940 * t) / 56);
    ctx.stroke();
  }
}

const windowView = new Image();
const sunlightLoss = new Image();
const glass = new Path2D(glassOutline);
const shutterViews = { lost: new Image(), bridge: new Image() };

// The software player uses small, registered crops from the same renderer.
// Interpolate by aperture, so seeking and reversing a closure need no timer.
export function prepareShutter(scene, refresh) {
  const image = shutterViews[scene];
  if (!image || image.src) return;
  image.onload = refresh;
  image.src = new URL('../../assets/voidbound/flight/' + scene + '-shutter.webp', import.meta.url).href;
  if (scene === 'bridge') {
    sunlightLoss.onload = refresh;
    sunlightLoss.src = new URL('../../assets/voidbound/flight/bridge-light.webp', import.meta.url).href;
  }
}

function shutter(ctx, scene, count) {
  if (!count) return;
  const image = shutterViews[scene];
  if (!image.naturalWidth) return;
  const { x, y, width, height, grid } = shutterCrops[scene];
  const pose = count * (grid*grid - 1);
  const first = Math.floor(pose);
  function draw(i) {
    ctx.drawImage(image, i%grid*width, Math.floor(i/grid)*height, width, height, x, y, width, height);
  }
  ctx.save();
  draw(first);
  if (pose > first) {
    ctx.globalAlpha = pose - first;
    draw(first + 1);
  }
  ctx.restore();
}

export function prepareWindow(refresh) {
  if (windowView.src) return;
  if (refresh) windowView.onload = refresh;
  windowView.src = new URL('../../assets/voidbound/builders.webp', import.meta.url).href;
}

function bridge(ctx, time, count) {
  // Interview frames can open directly, without a film preload.
  prepareWindow();
  ctx.save();
  // The same outline excludes the chair and instruments in both players.
  ctx.scale(1600/1672, 900/941);
  ctx.clip(glass);
  if (windowView.complete && windowView.naturalWidth) {
    ctx.drawImage(windowView, 0, 0, 1672, 941);
  }
  ctx.restore();
  // Apply the same exposure change as WebGL to the moon, ocean and
  // cockpit. Paint the moving banks and rocks over it in their own light.
  ctx.save();
  if (count && sunlightLoss.naturalWidth) {
    ctx.globalAlpha = count;
    ctx.drawImage(sunlightLoss, 0, 0, 1600, 900);
    ctx.globalAlpha = 1;
  }
  ctx.scale(1600/1672, 900/941);
  ctx.clip(glass);
  ctx.scale(1672/1600, 941/900);
  shutter(ctx, 'bridge', count);
  if (windowView.naturalWidth) drawDrift(ctx, time, count);
  ctx.restore();
}

const narrowShot = matchMedia('(max-aspect-ratio: 1/1)');
const phoneShot = matchMedia('(max-aspect-ratio: 3/4)');
export function lightPlate(ctx, width, height, scene, time, opening, gpu = false, rotateEarth = true, count, berthed = false) {
  if (gpu) return;
  const portrait = opening && narrowShot.matches;
  const framed = portrait && phoneShot.matches && (scene === 'bridge' || scene === 'lost');
  const gate = framed ? Math.min(.55*height, .96*width) : .55*height;
  const scale = portrait ? Math.max(gate / 900, width / 1600) : Math.max(width / 1600, height / 900);
  const close = scene === 'signal' || scene === 'blackout';
  const anchor = close ? (portrait ? 0.84 : 0.68)
    : portrait && scene === 'jump' ? 0.94 : scene === 'lost' ? .36 : framed ? .53 : .5;
  const left = (width - scale * 1600) * anchor;
  const top = framed ? .20*width : (height - scale * 900) * (portrait || close ? 0 : opening ? 0.4 : 0.5);
  ctx.translate(left, top);
  ctx.scale(scale, scale);
  if (framed) {
    ctx.beginPath();
    ctx.rect(0, 0, 1600, 900);
    ctx.clip();
  }
  if (scene === 'bridge') {
    if (!opening) prepareShutter(scene);
    return bridge(ctx, time, count ?? 0);
  }
  if (scene === 'lost') return shutter(ctx, scene, count);
  if (scene === 'departure' && rotateEarth) {
    ctx.save();
    ctx.scale(1600 / 1672, 900 / 941);
    earthFallback(ctx, time);
    ctx.restore();
  }
  if (scene === 'jump') return jumpFlight(ctx, time, width / scale * 1672 / 1600);
  if (scene === 'pioneer' || scene === 'rescue') return rescueFlight(ctx, scene, time, opening);
  if (scene === 'orders') return search(ctx, time, gpu);
  ctx.globalCompositeOperation = 'lighter';
  if (scene === 'departure') engines(ctx, time);
  else if (scene === 'yard') shipyard(ctx, time, berthed);
  else if (scene === 'core') compute(ctx, time);
  else if (scene === 'reunion') reunion(ctx, time);
  else if (scene === 'signal') receiver(ctx, time);
  else if (scene === 'blackout') emergency(ctx, time);
}

import { coast } from './flight-time.mjs';

// The Pioneer's departure. All poses, light levels and particle positions are functions
// of the narration clock, including the empty sky after the jump.
const turn = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
function ramp(start, end, time) {
  const x = clamp((time - start) / (end - start));
  return x * x * (3 - 2 * x);
}

function randomSequence(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

function bloom(ctx, x, y, width, height, color, intensity) {
  if (intensity <= 0 || width <= 0 || height <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= intensity;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, color);
  glow.addColorStop(0.18, color + '90');
  glow.addColorStop(0.5, color + '30');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function surface(width, height) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  return Object.assign(document.createElement('canvas'), { width, height });
}

// Bilinear noise on a repeating grid. Fold the same field at several scales to
// form wisps in the nebula and bands of clouds foreshortened by the horizon.
const noiseGrid = Float32Array.from({ length: 65536 }, randomSequence(37));
function noise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const a = (j & 255) << 8;
  const b = ((j + 1) & 255) << 8;
  const left = i & 255;
  const right = (i + 1) & 255;
  const u = x - i;
  const v = y - j;
  return (noiseGrid[a + left] * (1 - u) + noiseGrid[a + right] * u) * (1 - v)
    + (noiseGrid[b + left] * (1 - u) + noiseGrid[b + right] * u) * v;
}

function clouds(x, y) {
  let value = 0;
  let weight = 0.48;
  for (let layer = 0; layer < 6; layer++) {
    value += weight * noise(x, y);
    [x, y] = [1.65 * x - 1.53 * y, 1.53 * x + 1.65 * y];
    weight *= 0.53;
  }
  return value;
}

function horizon(x) {
  return 0.47 + 2.6 - Math.sqrt(2.6 ** 2 - (x - 1.02) ** 2);
}

function paintOrbit(width, height) {
  const orbit = surface(width, height);
  const ctx = orbit.getContext('2d');
  const pixels = ctx.createImageData(width, height);
  const random = randomSequence(231);
  for (let row = 0; row < height; row++) {
    const y = row / height;
    for (let column = 0; column < width; column++) {
      const x = column / width;
      const distance = (y - horizon(x)) * height / width;
      const light = 0.2 + 0.8 * ramp(0.05, 0.94, x);
      const dither = random() * 3;
      const haze = Math.exp(-Math.abs(distance) * 23);
      const limb = Math.exp(-Math.abs(distance) * 186);
      const rim = Math.exp(-Math.abs(distance) * 880);
      let red, green, blue;
      if (distance < 0) {
        const belt = y + x * 0.52 + noise(x * 8, y * 6) * 0.14 - 0.67;
        const mist = clouds(x * 7 + belt * 2, y * 6 + 20);
        const dust = Math.abs(belt - 0.043 + 0.13 * (mist - 0.38));
        const laces = ramp(0.24, 0.72, noise(x * 90, y * 120 + 24 * mist));
        const density = Math.max(0, mist - 0.29) ** 2 * 7.5 / (1 + 95 * belt * belt);
        const starCloud = (4 + 35 * laces) * density / (1 + dust * dust * 1600);
        const violet = ramp(0.15, 0.8, x);
        red = 2 + density * (14 + violet * 61) + 4 * haze + starCloud * 1.4;
        green = 6 + density * (61 - violet * 23) + 23 * haze + starCloud;
        blue = 16 + density * 119 + 64 * haze + starCloud * 2.3;
      } else {
        const z = Math.sqrt(distance);
        const u = 11 * x + 2 * z;
        const v = 28 * z - 4 * x;
        const land = clouds(u + 0.3, v * 0.42);
        const vapor = clouds(u * 2 + 1.2 * noise(u, v), v + 0.5 * noise(v, u));
        const cloud = clamp((vapor - 0.45) * 4) * (0.55 + 0.55 * noise(x * 440, z * 800));
        const sea = ramp(0.58, 0.4, land);
        const city = ramp(0.48, 0.62, land) * (1 - cloud) * random() ** 11 * 245 * (1 - light * 0.72);
        const sun = light * (0.24 + 0.8 * haze);
        red = 4 + city + sun * (18 + 172 * cloud);
        green = 11 + city * 0.65 + sun * (31 + sea * 35 + cloud * 152);
        blue = 24 + city * 0.28 + sun * (52 + sea * 55 + cloud * 137);
      }
      const pixel = (row * width + column) * 4;
      pixels.data[pixel] = red + 43 * limb + 164 * rim + dither;
      pixels.data[pixel + 1] = green + 123 * limb + 133 * rim + dither;
      pixels.data[pixel + 2] = blue + 203 * limb + 113 * rim + dither;
      pixels.data[pixel + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return orbit;
}

function moon(ctx, x, y, radius) {
  const random = randomSequence(107);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, turn);
  ctx.clip();
  const shadow = ctx.createRadialGradient(-radius * 0.36, -radius * 0.22, 0, -radius * 0.36, -radius * 0.22, radius * 1.44);
  for (const [stop, color] of [[0, '#030717'], [0.81, '#0c1732'], [0.84, '#5f6980'], [0.96, '#f8e1c6'], [1, '#ffe0b8']]) {
    shadow.addColorStop(stop, color);
  }
  ctx.fillStyle = shadow;
  ctx.fill();
  ctx.fillStyle = '#020610';
  for (let i = 0; i < 320; i++) {
    ctx.globalAlpha = random() * 0.38;
    ctx.beginPath();
    ctx.arc((random() * 2 - 1) * radius, (random() * 2 - 1) * radius, random() * radius * 0.09, 0, turn);
    ctx.fill();
  }
  ctx.restore();
}

function star(ctx, x, y, diameter) {
  ctx.beginPath();
  ctx.arc(x, y, diameter * .56, 0, turn);
  ctx.fill();
}

function landscape(width, height) {
  const sky = surface(width, height);
  const ctx = sky.getContext('2d');
  const scale = Math.min(1, 1024 / width, 720 / height);
  const orbit = paintOrbit(Math.ceil(width * scale), Math.ceil(height * scale));
  ctx.drawImage(orbit, 0, 0, width, height);
  const random = randomSequence(409);
  const unit = Math.min(width, height * 1.9);
  for (let i = 0; i < 5400; i++) {
    const x = random();
    const y = random() * 0.75;
    if (y > horizon(x) - 0.006) continue;
    const intensity = random() ** 6;
    const size = (0.6 + 1.4 * intensity) * Math.max(0.45, unit / 1600);
    ctx.globalAlpha = 0.17 + 0.75 * intensity;
    ctx.fillStyle = random() < 0.1 ? '#ffcfad' : '#aedbff';
    star(ctx, x * width, y * height, size);
    if (intensity > 0.87) bloom(ctx, x * width, y * height, size * 4, size * 4, '#538eff', 0.33);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 2500; i++) {
    const x = random();
    const y = 0.56 - 0.52 * x + 0.06 * Math.sin(x * 9) + (random() - 0.5) * 0.24 * random();
    const size = (0.43 + 0.79 * random()) * Math.max(0.5, unit / 1600);
    if (y > horizon(x) - 0.014) continue;
    ctx.fillStyle = i % 3 ? '#acb9ffa6' : '#f1d5e999';
    star(ctx, x * width, y * height, size);
    if (i % 97 === 0) {
      bloom(ctx, x * width, y * height, 26 * size, 24 * size, '#538bff', 0.58);
      bloom(ctx, x * width, y * height, 3 * size, 4 * size, '#ffdeb8', 0.89);
    }
  }
  moon(ctx, width * 0.51, height * 0.122, unit * (0.013 + 0.017 * ramp(1.35, 0.55, width / height)));
  const sx = width * 0.915;
  const sy = horizon(0.915) * height;
  bloom(ctx, sx, sy, unit * 0.29, unit * 0.17, '#ff4c14', 0.76);
  bloom(ctx, sx, sy, unit * 0.15, unit * 0.05, '#ff982e', 1);
  bloom(ctx, sx, sy, unit * 0.047, unit * 0.042, '#fff2ab', 1);
  bloom(ctx, sx, sy, unit * 0.22, unit * 0.003, '#fff1b7', 1);
  ctx.save();
  ctx.translate(sx, sy);
  for (let i = 0; i < 13; i++) {
    ctx.rotate(Math.PI / 13);
    bloom(ctx, 0, 0, unit * (0.044 + random() * 0.085), unit * (0.002 + random() * 0.006), '#ffbb65', 0.137);
  }
  ctx.restore();
  return sky;
}

function starfield(ctx, width, height, time, jumpX, jumpY) {
  const random = randomSequence(43);
  const charge = ramp(3.1, 6.61, time) * ramp(7.67, 6.61, time);
  const unit = Math.min(width, height * 1.8);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#a5ccff';
  for (let i = 0; i < 430; i++) {
    const depth = 1 + random() * 3 - time * 0.035;
    const scale = 1 + 0.16 * time / depth;
    const dx = (random() * width - jumpX) * scale;
    const dy = (random() * height - jumpY) * scale;
    const bend = 1 + charge * 0.013 / (0.007 + (dx * dx + dy * dy) / (unit * unit));
    const x = jumpX + dx * bend;
    const y = jumpY + dy * bend;
    if (y > horizon(x / width) * height || x < 0 || y < 0 || x > width) continue;
    const size = (0.0008 + 0.0008 / depth) * unit;
    ctx.globalAlpha = clamp(0.3 + 0.6 / depth);
    star(ctx, x, y, size);
    if (depth < 1.4) bloom(ctx, x, y, size * 4, size * 4, '#6fbcff', 0.51);
  }
  ctx.restore();
}

// A caustic brightens around the aperture as starlight bends. A single outgoing
// ripple is all that remains once it pinches shut behind the ship.
function aperture(ctx, x, y, unit, time) {
  const charge = ramp(2.38, 5.91, time);
  if (!charge) return;
  const open = charge * ramp(7.42, 6.65, time);
  const pulse = ramp(6.18, 6.72, time) * ramp(7.7, 6.76, time);
  const size = unit * 0.106 * open;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.19);
  if (open) {
    bloom(ctx, 0, 0, size * 2.35, size * 2.2, '#0b4dec', open * 0.65);
    const ring = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.5);
    for (const [stop, color] of [[0, '#000510ee'], [0.48, '#05093ecf'], [0.60, '#369bffbe'],
      [0.66, '#e9ffff'], [0.68, '#4bc6ff'], [0.74, '#4069ffc0'], [1, '#1137ff00']]) {
      ring.addColorStop(stop, color);
    }
    ctx.scale(0.78, 1);
    ctx.globalAlpha = open;
    ctx.fillStyle = ring;
    ctx.fillRect(-size * 1.5, -size * 1.5, size * 3, size * 3);
    ctx.globalCompositeOperation = 'lighter';
    const random = randomSequence(382);
    for (let i = 0; i < 85; i++) {
      const angle = random() * turn + time * 0.33;
      const arc = random() * 2 + 0.4;
      const start = 0.7 + random() * 0.55;
      const offset = random() * 31;
      ctx.globalAlpha = open * (0.15 + random() * 0.55);
      ctx.lineWidth = Math.max(0.35, size * 0.007 * random());
      ctx.strokeStyle = i % 3 ? '#68beff' : '#ac70ff';
      ctx.beginPath();
      for (let j = 0; j <= 44; j++) {
        const a = angle + arc * j / 44;
        const radius = size * (start + 0.09 * Math.sin(4 * a + offset + time) + 0.02 * Math.sin(17 * a + offset - time));
        ctx.lineTo(radius * Math.cos(a), radius * Math.sin(a));
      }
      ctx.stroke();
    }
    // Dust falls inward on curved trajectories and draws out as its orbital speed rises.
    for (let i = 0; i < 355; i++) {
      const p = (random() + time * (0.14 + 0.29 * random())) % 1;
      const angle = i * 2.39996 + p * p * 2.1;
      const radius = size * (1.77 - p + 0.18 * random());
      const tail = angle - 0.063 * p;
      ctx.globalAlpha = open * Math.sin(Math.PI * p) * (0.21 + random() * 0.6);
      ctx.lineWidth = Math.max(0.34, size * (0.0025 + 0.009 * random()));
      ctx.strokeStyle = i % 3 ? '#7adfff' : '#d5b4ff';
      ctx.beginPath();
      ctx.moveTo(radius * Math.cos(angle), radius * Math.sin(angle));
      ctx.lineTo((radius + size * 0.033) * Math.cos(tail), (radius + size * 0.033) * Math.sin(tail));
      ctx.stroke();
    }
    ctx.scale(1 / 0.78, 1);
  }
  ctx.globalAlpha = 1;
  bloom(ctx, 0, 0, unit * 0.29, unit * 0.008, '#478eff', 0.54 * open);
  bloom(ctx, 0, 0, unit * 0.4, unit * 0.023, '#65ddff', pulse);
  bloom(ctx, 0, 0, unit * 0.12, unit * 0.12, '#8bbfff', pulse);
  if (time > 6.68) {
    const wave = ramp(6.68, 8.95, time);
    ctx.strokeStyle = '#9fdaff';
    ctx.lineWidth = unit * 0.002;
    ctx.globalAlpha = 0.36 * ramp(6.68, 6.91, time) * (1 - wave) ** 4;
    ctx.beginPath();
    ctx.arc(0, 0, unit * (0.12 + 0.28 * wave), 0, turn);
    ctx.stroke();
  }
  ctx.restore();
}

export const pioneerCamera = { duration: 6.7, width: .421, depth: .0048 };

// The atlas and its renderer use the same camera as pioneer.mjs. Remove pitch
// when baking, then register both ends of the keel before blending two views.
// This keeps even the narrow antennae steady as the ship turns away.
export const pioneerAtlas = {
  columns: 4, rows: 8, width: 1024, height: 512, origin: 544, cameraWidth: 1744, lastTime: pioneerCamera.duration,
};

const gateX = time => .755 - .005 * time;
const gateY = .26;
const startX = .363;
const startY = .401;
const dx = gateX(pioneerCamera.duration) - startX;
const dy = startY - gateY;
const focal = pioneerCamera.width / (100 * pioneerCamera.depth);
const perspective = 1 - 1 / 1.8;
const cameraHeight = 9 / 16;

// Solve the straight intercept in camera space. Interpolate inverse depth,
// not depth, along a projected line. The resulting 3D velocity and acceleration
// both point down the keel. Only roll changes while the ship is under thrust.
const vx = dx + (startX - .5) * perspective;
const vy = (dy + (.5 - startY) * perspective) * cameraHeight;
const vz = focal * perspective;
const velocity = Math.hypot(vx, vy, vz);
const yaw = Math.atan2(vz, Math.hypot(vx, vy));
const elevation = Math.atan2(vy, vx);
const pitch = Math.atan2(cameraHeight * dy, dx);
const apparent = Math.hypot(dx, cameraHeight * dy) / velocity;

function track(u) {
  const position = .5 * u + .15 * u ** 2 + .35 * u ** 4;
  const speed = .5 + .3 * u + 1.4 * u ** 3;
  const range = 1 / (1 - perspective * position);
  // Second derivative of world displacement (position * range).
  const acceleration = range ** 2 * (.3 + 4.2 * u * u + 2 * perspective * range * speed ** 2);
  return { position, range, acceleration };
}

const maximum = Math.log1p(track(1).acceleration);
export function pioneerPose(time) {
  const u = clamp(time / pioneerCamera.duration);
  const { position, range, acceleration } = track(u);
  const x = startX + dx * position;
  const y = startY - dy * position;
  const bank = -.26 + .57 * ramp(0, 1, u);
  const axis = apparent / range;
  const depth = pioneerCamera.depth * vz / (velocity * range);
  const aft = .5 * axis / (1 - 50 * depth);
  const span = axis / (1 - (50 * depth) ** 2);
  // The gate compresses the image as the bow enters. Keep both ends of the
  // hull advancing until the stern passes through the center of the aperture.
  const collapse = 1 - clamp((time - 5.86) / (pioneerCamera.duration - 5.86)) ** 2;
  const boost = Math.log1p(acceleration) / maximum;
  const reach = 21 + 70 * boost;
  const flow = time * (39 + 2.8 * time);
  return { x, y, yaw, elevation, pitch, bank, axis, depth, aft, span, range, collapse, boost, reach, flow };
}

let atlas;
let mix;
export function preparePioneer(refresh) {
  if (!atlas) {
    const source = atlas = new Image();
    atlas.src = new URL('../../assets/voidbound/pioneer-poses.webp', import.meta.url).href;
    atlas.decode().then(() => {
      if (source !== atlas) return;
      mix = surface(pioneerAtlas.width, pioneerAtlas.height).getContext('2d');
      refresh?.();
    }).catch(() => {});
  }
}

function drawHull(ctx, length, time, pose) {
  const { columns, rows, width, height, origin, cameraWidth, lastTime } = pioneerAtlas;
  const last = columns * rows - 1;
  const sample = Math.min(1, time / lastTime) * last;
  const first = Math.floor(sample);
  const scale = cameraWidth * pioneerCamera.width / pose.range;
  mix.clearRect(0, 0, width, height);
  // Premultiplied addition keeps the opaque hull opaque throughout the dissolve.
  mix.globalCompositeOperation = 'lighter';
  for (const index of [first, first + 1]) {
    const weight = 1 - Math.abs(sample - index);
    if (weight <= 0) continue;
    const sampleTime = index * lastTime / last;
    const frame = pioneerPose(sampleTime);
    const sy = frame.range / pose.range;
    const sx = sy * pose.span / frame.span;
    const dx = origin * (1 - sx) + scale * (frame.aft * pose.span / frame.span - pose.aft);
    mix.globalAlpha = weight;
    mix.drawImage(atlas, index % columns * width, Math.floor(index / columns) * height, width, height,
      dx, height * .5 * (1 - sy), width * sx, height * sy);
  }
  ctx.save();
  ctx.scale(length / scale, length / scale);
  ctx.drawImage(mix.canvas, -origin, -height * .5);
  ctx.restore();
}

// The plume is never baked into a pose. Project its streamlines from the
// nozzle on every frame so the gas moves aft even as the camera pulls away.
function drawPlume(ctx, length, { aft, axis, depth, reach, flow, boost }) {
  const unit = length * .01 / (1 - 50 * depth);
  const extent = run => (1 - 50 * depth) / (1 - (50 + run) * depth);
  const project = run => run * axis / (1 - (50 + run) * depth);
  const tail = project(reach);
  ctx.save();
  ctx.translate(-length * aft, 0);
  ctx.scale(-unit, unit);
  ctx.globalCompositeOperation = 'lighter';
  const gain = .69 + .31 * boost;
  bloom(ctx, 0, 0, 13, 13, '#027fff', gain * .68);
  bloom(ctx, tail * .32, 0, tail * .7, 8, '#0453ea', gain * .47);

  // Draw a series of translucent shells over the broad halo. Gas expands
  // into vacuum while its visible intensity falls off with distance.
  function layer(radius, spread, opacity, color, fraction) {
    const distance = reach * fraction;
    const light = ctx.createLinearGradient(0, 0, project(distance), 0);
    light.addColorStop(0, color);
    light.addColorStop(.28, color + '92');
    light.addColorStop(.75, color + '17');
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.globalAlpha = gain * opacity;
    ctx.beginPath();
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= 26; i++) {
        const run = distance * (sign < 0 ? i : 26 - i) / 26;
        const radiusAt = (radius + spread * run) * extent(run);
        const eddy = noise((run - flow) * .19, sign * 17) - .5;
        ctx.lineTo(project(run), radiusAt * (sign + .16 * eddy * ramp(0, 10, run)));
      }
    }
    ctx.closePath();
    ctx.fill();
  }
  layer(3.7, .105, .19, '#184ee1', 1);
  layer(2.6, .074, .44, '#0a89ff', 1);
  layer(1.6, .047, .52, '#15bbff', .96);
  layer(.93, .022, .88, '#57deff', .92);
  layer(.47, .007, 1, '#f8ffff', .72);
  const thread = ctx.createLinearGradient(0, 0, tail, 0);
  thread.addColorStop(0, '#cdfcff');
  thread.addColorStop(.17, '#52cbff');
  thread.addColorStop(.55, '#2889ff86');
  thread.addColorStop(1, '#305aff00');
  ctx.strokeStyle = thread;
  for (let i = 0; i < 26; i++) {
    const side = Math.sin(i * 2.39996);
    ctx.globalAlpha = gain * (.13 + .22 * Math.abs(side));
    ctx.lineWidth = .12 + .15 * Math.abs(side);
    ctx.beginPath();
    for (let k = 0; k <= 36; k++) {
      const run = reach * k / 36;
      const travel = run - flow * (.81 + .19 * Math.abs(side));
      const ripple = noise(travel * .14, i) + .36 * noise(travel * .39, i + 91) - .68;
      const radius = 1.82 + .066 * run;
      const drift = .37 * ripple * ramp(0, 12, run);
      ctx.lineTo(project(run), (side + drift) * radius * extent(run));
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  bloom(ctx, 0, 0, 4.4, 4.4, '#5ae6ff', gain);
  bloom(ctx, 0, 0, 1.65, 1.65, '#ffffff', 1);
  bloom(ctx, 0, 0, 19, .55, '#99ebff', gain * .71);
  ctx.restore();
}

let sky;

// The large pose sheet and painted sky are only needed for this shot.
export function releasePioneer() {
  atlas = mix = sky = undefined;
}

/** Render a single shot. The player owns timing, pausing and the reduced-motion still. */
export function firstFlight(ctx, width, height, seconds, refresh) {
  if (!width || !height) return;
  // Keep the matching launch still visible until the pose sheet is decoded.
  if (!mix) return preparePioneer(refresh);
  const pan = width * 0.024 / 9;
  const time = coast(seconds, 9, 5);
  const unit = Math.min(width, height * 1.9);
  // Allow enough sky for the full coast without exposing a blank edge.
  const margin = Math.ceil(pan * coast(Infinity, 9, 5));
  const portrait = ramp(1.35, 0.55, width / height);
  if (sky?.width !== width + margin || sky.height !== height) sky = landscape(width + margin, height);
  ctx.drawImage(sky, -time * pan, 0);
  const jumpX = width * gateX(time);
  const jumpY = height * gateY;
  starfield(ctx, width, height, time, jumpX, jumpY);
  aperture(ctx, jumpX, jumpY, unit * (1 + portrait * 0.34), time);
  if (time < pioneerCamera.duration) {
    const pose = pioneerPose(time);
    const length = unit * (pioneerCamera.width + portrait * .071) * pose.collapse / pose.range;
    ctx.save();
    ctx.translate(width * pose.x, height * pose.y);
    ctx.rotate(-Math.atan2(dy * height, dx * width));
    drawHull(ctx, length, time, pose);
    drawPlume(ctx, length, pose);
    ctx.restore();
  }
}

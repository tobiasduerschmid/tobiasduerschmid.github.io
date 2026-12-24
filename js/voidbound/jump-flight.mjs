import {
  cameraBeta, frequencyRatio, maxBeta, particleRate, contact, cutoff, driveBeam, ignition, jumpApproach, jumpDistance, jumpTime, tunnelSpeed, tunnelTravel,
  collapse, emerged, fieldLoss, impact, secondsPerFilm, warpEntry, warpRadius, warpStretch,
} from './flight-time.mjs';
import { closeIn } from './hull-strike.mjs';

const rift = new Image();
const ship = new Image();

// Prepare both layers before the cut, including a direct skip while paused.
export function prepareJump(refresh) {
  if (rift.src) return;
  rift.onload = ship.onload = refresh;
  rift.src = new URL('../../assets/voidbound/rift.webp', import.meta.url).href;
  ship.src = new URL('../../assets/voidbound/jump.webp', import.meta.url).href;
}

// Survey points on the 1672 × 941 jump plate, including the two open drive hoops.
// Keep the ship in front of the current even when the camera crops to portrait.
const silhouette = `
  M176 508 Q201 412 346 365 L423 332 514 310 553 297 631 286
  Q649 252 679 229 L682 207 687 226 713 213 715 202 718 211
  Q821 169 915 234 Q986 168 1076 238 L1106 238 1073 215 1108 204
  L1119 200 1120 166 1126 195 1132 159 1138 199 1144 164 1148 197
  L1214 212 1173 235 1201 243 1230 240 1237 211 1244 240
  Q1351 234 1465 210 Q1362 285 1272 336 L1162 402 1040 465 927 520 800 589 663 650
  Q530 717 390 686 L211 577 Z
  M650 283 L676 249 672 282 Z
  M694 270 L693 235 709 226 707 251 Z
  M724 222 Q800 189 868 269 L737 282 729 260 Z
  M927 246 Q993 176 1066 263 L1009 266 1000 244 997 262 990 218
  L984 261 979 242 972 267 963 221 959 269 948 271 Z`;
const hull = new Path2D(silhouette);
const space = new Path2D(silhouette);
space.rect(0, 0, 1672, 941);
const turn = Math.PI * 2;
const wrap = value => value - Math.floor(value);
const seed = n => wrap(Math.sin(n * 45.7 + 7.5) * 8791.3);

function smooth(start, end, value) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function surface(width, height) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  return Object.assign(document.createElement('canvas'), { width, height });
}

const flares = new Map();
function bloom(ctx, x, y, width, height, tint, light) {
  if (light < 0.005) return;
  if (!flares.has(tint)) {
    const canvas = surface(160, 160);
    const brush = canvas.getContext('2d');
    const gradient = brush.createRadialGradient(80, 80, 0, 80, 80, 80);
    gradient.addColorStop(0, tint);
    gradient.addColorStop(0.19, tint + '9c');
    gradient.addColorStop(0.53, tint + '33');
    gradient.addColorStop(1, tint + '00');
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 160, 160);
    flares.set(tint, canvas);
  }
  ctx.globalAlpha = Math.min(1, light);
  ctx.drawImage(flares.get(tint), x - width, y - height, 2 * width, 2 * height);
}

const field = Float32Array.from({ length: 16384 }, (_, n) => seed(n) - 0.5);

function noise(x, y) {
  const a = Math.floor(x);
  const b = Math.floor(y);
  const u = x - a;
  const v = y - b;
  const top = (b & 127) * 128;
  const bottom = ((b + 1) & 127) * 128;
  const left = a & 127;
  const right = (a + 1) & 127;
  return (field[top + left] * (1 - u) + field[top + right] * u) * (1 - v)
    + (field[bottom + left] * (1 - u) + field[bottom + right] * u) * v;
}

// Wind a turbulent gas field around the throat. Compressing radial distance in
// the noise domain stretches its billows into long filaments along each arm.
function paintGas(size) {
  const canvas = surface(size, size);
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = col * 2 / size - 1;
      const y = row * 2 / size - 1;
      const r = Math.sqrt(x * x + y * y);
      if (r >= 1) continue;
      const ripple = 0.23 * noise(x * 6, y * 6) + 0.08 * noise(x * 22, y * 22);
      const angle = Math.atan2(y, x) + 1.63 * Math.log(r + 0.024) + ripple;
      const u = Math.cos(angle) * (6 + 4 * r);
      const v = Math.sin(angle) * (6 + 4 * r);
      const cloud = noise(u, v) + 0.5 * noise(2.5 * u, 2.5 * v)
        + 0.35 * noise(u * 6, v * 6) + 0.24 * noise(u * 13, v * 13);
      const heat = 0.37 + cloud + 0.13 * Math.sin(6 * angle) + ripple;
      const i = (row * size + col) * 4;
      pixels.data[i] = 66 + 288 * heat;
      pixels.data[i + 1] = 26 + heat * heat * 175;
      pixels.data[i + 2] = 136 - 137 * heat + 112 * heat ** 3;
      pixels.data[i + 3] = smooth(1, 0.3, r) * (12 + 246 * Math.max(0, heat) ** 2);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

let gas;

function whirlpool(ctx, time, travel, failure) {
  ctx.save();
  ctx.translate(1466, 209);
  ctx.rotate(-0.25);
  ctx.scale(1.23, 0.82);
  gas ??= paintGas(400);
  const phase = 0.27 * time + 0.41 * travel;
  // Successive shells expand as their distance falls. Differential rotation
  // carries the inner current around the vortex faster than the diffuse fringe.
  for (let i = 0; i < 4; i++) {
    const age = wrap(i * 0.25 + 0.072 * time + 0.054 * travel);
    const visibility = Math.sin(age * Math.PI) ** 2 * smooth(0.96, 0.72, age);
    if (visibility < 0.003) continue;
    const radius = (124 + 148 * failure) / (1.08 - age);
    ctx.save();
    ctx.rotate(phase * (1 - 0.28 * age) + i * 1.51 + 1.48 * age);
    ctx.globalAlpha = visibility * (0.72 + 0.2 * failure);
    ctx.drawImage(gas, -radius, -radius, 2 * radius, 2 * radius);
    ctx.restore();
  }
  ctx.restore();
}

const dust = Array.from({ length: 650 }, (_, i) => {
  const near = i % 7 === 0;
  const angle = near ? Math.PI + seed(i + 84) * 0.41 : turn * seed(i + 84);
  const radius = (near ? 378 : 46) + 334 * seed(i + 44);
  return {
    x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.68,
    offset: seed(i), width: 0.62 + 2.1 * seed(i + 87) ** 4,
    tint: ['#ffb666', '#abdaff', '#b997ff', '#fff3d6', '#8fb6ff'][i % 5],
  };
});

function starTrails(ctx, time, travel, drop) {
  const stretch = warpStretch(time);
  const radius = warpRadius(time);
  const speed = tunnelSpeed(time);
  const shutter = .001 + .09 * speed * smooth(.06, .56, speed);
  // Project the head and tail at opposite ends of the shutter interval.
  // A star fades at the far plane before its depth wraps around.
  for (const star of dust) {
    const z = 1.04 - wrap(star.offset + particleRate * travel);
    const far = z + shutter + z * stretch * (.18 + .54 * star.offset);
    const left = 1466 + star.x / far;
    const top = 209 + star.y / far;
    if (left < 0 || left > 1672 || top < -drop || top > 941 - drop) continue;
    const alpha = smooth(1.04, 0.25, z) * smooth(0.04, 0.13, z);
    if (alpha < 0.035) continue;
    const x = 1466 + star.x / z;
    const y = 209 + star.y / z;
    // A star grazing the lip stretches tangentially before its light
    // trails along the new flight path. Keep its two endpoints fixed.
    const gap = stretch && Math.hypot(x - 1466, (y - 209) / .82) - radius;
    const lens = stretch * smooth(radius * .1 + 4, 0, Math.abs(gap));
    ctx.globalAlpha = .72 * alpha;
    const tail = ctx.createLinearGradient(left, top, x, y);
    tail.addColorStop(0, star.tint + '00');
    tail.addColorStop(.84 - .55*stretch, star.tint);
    tail.addColorStop(.86, '#b0daff');
    tail.addColorStop(1, '#fff8ff27');
    ctx.strokeStyle = tail;
    ctx.lineWidth = star.width * (1.14 - 0.7 * z);
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (lens > .01) {
      ctx.quadraticCurveTo(x + (209-y)*lens*.075, y + (x-1466)*lens*.05, left, top);
    } else ctx.lineTo(left, top);
    ctx.stroke();
  }
}

const engines = [[251, 525, -0.31, 18], [382, 570, -0.46, 24], [535, 595, -0.55, 18]];

function drive(ctx, x, y, angle, radius, time, power) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // The plate already contains a lit nozzle. Shade the throat as its
  // electrical feed fails, or a bright core remains after the plume dies.
  if (time > impact) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.scale(1, 1.13);
    bloom(ctx, 0, 0, radius*3.6, radius*3.6, '#071120', smooth(impact,cutoff,time));
    ctx.restore();
  }
  bloom(ctx, 0, 0, 107, 91, '#09efdd', power * 0.47);
  bloom(ctx, 0, 0, radius * 2.5, radius * 2, '#a9ffff', power * 0.87);
  // Project a hot, narrow core inside the wider expanding plume.
  const length = 130 + 435 * power;
  bloom(ctx, -length*.42, 0, length*.75, radius*2.1, '#12fdec', power * 0.54);
  bloom(ctx, -length*.26, 0, length*.56, radius*.86, '#48fff0', power * 0.72);
  bloom(ctx, -length*.12, 0, length*.27, radius*.54, '#dfffff', power * 0.86);
  // Exhaust advects downstream. Pinch and expansion repeat at diminishing
  // pressure until the hot core disperses into the slower outer plume.
  for (let i = 0; i < 21; i++) {
    const age = wrap(seed(i + x) + time * (0.82 + seed(i + 54) * 0.91));
    const offset = seed(i) * 2 - 1;
    ctx.globalAlpha = power * 0.74 * smooth(0, 0.12, age) * (1 - age) ** 1.8;
    ctx.strokeStyle = i % 4 ? '#48fff0' : '#dfffff';
    ctx.lineWidth = 0.65 + seed(i + 42) * 1.7;
    ctx.beginPath();
    for (let j = 0; j <= 16; j++) {
      const d = age * 478 + j * 6;
      const width = radius * (0.68 + 0.17 * Math.cos(0.084 * d)) + d * 0.068;
      const plume = offset * width + (1 + d * 0.023) * Math.sin(0.061 * d - time * 8 + i);
      ctx.lineTo(-d, plume);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function reflections(ctx, time, travel, failure, thrust) {
  // Bands of reflected light pass from the bow to the stern, timed to
  // consecutive waves of dust. Narrow specular glints follow the hoop edges.
  ctx.save();
  ctx.clip(hull, 'evenodd');
  const wave = 1500 - 1510 * wrap(travel * 0.56 + 0.16);
  const energy = smooth(1500, 1310, wave) * smooth(245, 383, wave);
  bloom(ctx, wave, 538 - wave * 0.232, 218, 247, '#ffb569', (0.29 + 0.19 * failure) * energy);
  bloom(ctx, 1320, 226, 690, 334, '#ff8b36', 0.06 + 0.28 * failure);
  for (const [x, y] of [[794, 201], [956, 310], [1008, 208], [1106, 269], [1184, 213]]) {
    const glint = 0.16 + 0.84 * smooth(203, 0, Math.abs(wave - x));
    bloom(ctx, x, y, 34, 31, '#ff9756', glint);
    bloom(ctx, x, y, 109, 3, '#fff1cf', glint);
  }
  ctx.restore();
  for (const engine of engines) drive(ctx, ...engine, time, thrust);
}

function fragment(ctx, x, y, index, age, scale = 1) {
  // A tumbling plate foreshortens as its sunlit face rolls edge-on.
  const roll = Math.cos(index + age * (4 + seed(index + 5) * 6));
  const size = scale * (2 + 6 * seed(index + 9)) / (1.2 - 0.46 * age);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(x, y);
  ctx.rotate(-0.44 + age * (seed(index + 6) - 0.5) * 6);
  ctx.scale(size, size * (0.06 + 0.52 * Math.abs(roll)));
  ctx.beginPath();
  ctx.moveTo(-1.1, -0.3);
  ctx.lineTo(0.74, -0.68);
  ctx.lineTo(1.24, 0.2);
  ctx.lineTo(-0.3, 0.84);
  ctx.closePath();
  ctx.fillStyle = roll > 0 ? '#49516e' : '#101222';
  ctx.fill();
  ctx.lineWidth = 0.27;
  ctx.strokeStyle = roll > 0 ? '#ffe4ac' : '#e77a3c';
  ctx.stroke();
  ctx.restore();
}

const wound = [961, 448];

// The glow behind the torn plates turns with the ship.
function torn(ctx, seconds) {
  const heat = smooth(0, .06, seconds)*(.3 + .7*Math.exp(-1.6*seconds));
  const burst = smooth(0, .05, seconds)*Math.exp(-7*seconds);
  bloom(ctx, ...wound, 144 + 130*burst, 132 + 120*burst, '#ff6025', heat);
  bloom(ctx, ...wound, 47 + 60*burst, 38 + 50*burst, '#fff2da', heat);
}

// Sparks and pieces of the hull. Nothing slows them down out here.
function splinters(ctx, seconds) {
  for (let i = 0; i < 320; i++) {
    const birth = i % 5 ? .16*seed(i)**2 : .1 + 3.9*seed(i)**2;
    const age = seconds - birth, shard = i % 7 === 0, life = shard ? 5 : .5 + 1.9*seed(i + 71);
    if (age <= 0 || age >= life) continue;
    const speed = shard ? 50 + 120*seed(i + 99) : 90 + 620*seed(i + 99)**1.5;
    const angle = -1.25 + 1.75*seed(i + 37);
    const vx = Math.cos(angle)*speed, vy = Math.sin(angle)*speed;
    const x = wound[0] + age*vx, y = wound[1] + age*vy;
    ctx.globalAlpha = smooth(0, .05, age)*smooth(life, .4*life, age);
    if (shard) {
      fragment(ctx, x, y, i, Math.min(1, .4*age));
      continue;
    }
    ctx.strokeStyle = age < .3*life ? '#fff2da' : i % 3 ? '#ffb050' : '#ff7a38';
    ctx.lineWidth = 2 + seed(i + 8)*3.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - vx*Math.min(age, 1/16), y - vy*Math.min(age, 1/16));
    ctx.stroke();
  }
}

// The blow swings her bow up and pushes her back. Nothing stops either.
function knock(ctx, seconds) {
  if (seconds <= 0) return;
  ctx.translate(690 - 14*seconds, 452 - 6*seconds);
  ctx.rotate(-.045*seconds);
  ctx.translate(-690, -452);
}

// The rift texture has its vanishing point at (1392,283). Register that
// point with the bow's heading in the jump artwork and let the near clouds
// expand around it as the camera enters the current.
function sky(ctx, travel, drop) {
  const zoom = Math.max(1.12, (210 + drop) / 283) + .12 * Math.log1p(travel);
  ctx.drawImage(rift, 1466-1392*zoom, 209-283*zoom, 1672*zoom, 941*zoom);
}

// Distant stars remain almost fixed while the much closer motes above
// accelerate. Cache the sky with headroom for the portrait camera.
function nightSky() {
  const sky = surface(1672, 1120);
  const ctx = sky.getContext('2d');
  ctx.fillStyle = '#020611';
  ctx.fillRect(0, 0, 1672, 1120);
  ctx.globalCompositeOperation = 'lighter';
  bloom(ctx, 860, 340, 1550, 650, '#244577', .48);
  for (let i = 0; i < 480; i++) {
    const x = seed(i) * 1672;
    const y = 495 - .2*x + (seed(i+501)-.5)*286 + 76*noise(x/139, 7);
    const r = 12 + seed(i+970) * 185;
    bloom(ctx, x, y, r, r*.66, i%4 ? '#28598c' : '#8264a4', .045);
  }
  for (let i = 0; i < 2650; i++) {
    const x = seed(i+17) * 1672, y = seed(i+8123) * 1120;
    const size = .54 + 1.6 * seed(i+4021) ** 8;
    if (size > 1.76) bloom(ctx, x, y, 5*size, 5*size, '#95c6ff', .25);
    ctx.fillStyle = i % 5 ? '#d9eaff' : '#ffe6ba';
    ctx.globalAlpha = .14 + .64 * seed(i+1179);
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  for (const [x,y] of [[1672,0],[0,1120]]) {
    const edge = ctx.createLinearGradient(0,0,x,y);
    for (const stop of [0,.08,.92,1]) edge.addColorStop(stop,stop===0 || stop===1 ? '#020611' : '#02061100');
    ctx.fillStyle = edge;
    ctx.fillRect(0,0,1672,1120);
  }
  return sky;
}

let stars;

function aperture(time) {
  // Carry each fold out along its own radius as the current opens.
  const rim = new Path2D();
  const radius = warpRadius(time);
  const width = (4 + radius*.029) * smooth(0, 26, radius);
  for (let i = 0; i < 480; i++) {
    const x = Math.cos(turn*i/480), y = Math.sin(turn*i/480);
    const fold = noise(14*x + time, 14*y + time) + .32*noise(46*x, 46*y + time);
    const distance = radius + width * fold;
    rim.lineTo(1466 + x*distance, 209 + .82*y*distance);
  }
  rim.closePath();
  return rim;
}

function lensEdge(ctx, rim, radius, stretch) {
  // The gold of the drive stands in the edge, the blue of the passage inside.
  ctx.save();
  ctx.translate(1466, 209);
  ctx.scale(radius, .82*radius);
  const edge = ctx.createRadialGradient(0, 0, .87, 0, 0, 1.17);
  edge.addColorStop(0, '#6f7cff00');
  edge.addColorStop(.37, '#7f86ff56');
  edge.addColorStop(.43, '#ffd58a77');
  edge.addColorStop(.45, '#ffc05c76');
  edge.addColorStop(.56, '#ff9c2f2b');
  edge.addColorStop(1, '#ff8a1f00');
  ctx.fillStyle = edge;
  ctx.globalAlpha = stretch;
  ctx.fillRect(-1.17, -1.17, 2.34, 2.34);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = stretch;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffae4a42';
  ctx.lineWidth = radius*.024;
  ctx.stroke(rim);
  ctx.strokeStyle = '#fff0cfc5';
  ctx.lineWidth = radius*.006;
  ctx.stroke(rim);
  ctx.restore();
}

function crossing(ctx, time, travel, drop, layered) {
  const beta = cameraBeta(time);
  const entry = warpEntry(time);
  const radius = warpRadius(time);
  const rim = entry > 0 && entry < 1 ? aperture(time) : null;
  if (!layered) ctx.clip(space, 'evenodd');
  if (entry < 1) {
    stars ??= nightSky();
    const scale = Math.sqrt((1-beta)/(1+beta));
    ctx.fillStyle = '#020611';
    ctx.fillRect(0,-drop,1672,941);
    ctx.save();
    const arriving = fieldLoss(time) > 0;
    if (arriving) {
      ctx.translate(1672,0);
      ctx.scale(-1,1);
    }
    ctx.drawImage(stars,1466*(1-scale),209-388*scale,1672*scale,1120*scale);
    ctx.restore();
    const charge = smooth(contact, ignition + .04, time);
    const halo = 48 + 150 * charge;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    bloom(ctx, 1466, 209, halo, halo, arriving ? '#ff9e51' : '#5f95ff', .84*charge);
    bloom(ctx, 1466, 209, 27, 27, arriving ? '#fff4cc' : '#dcebff', .93*charge);
    bloom(ctx, 1466, 209, 420, 5, arriving ? '#ffdfaa' : '#b4d2ff', charge*.67);
    ctx.restore();
  }
  if (entry > 0) {
    ctx.save();
    if (rim) ctx.clip(rim);
    if (layered) sky(ctx, travel, drop);
    else ctx.clearRect(0, 0, 1672, 941);
    ctx.globalCompositeOperation = 'lighter';
    whirlpool(ctx, time, travel, fieldLoss(time));
    // Approximate the shader with one radial color blend over the gas.
    const grade = ctx.createRadialGradient(1466,209,0,1466,209,1800);
    for (let i=0; i<=16; i++) {
      const stops = Math.log2(frequencyRatio(maxBeta,1800*i/16));
      const alpha = stops > 0 ? smooth(0,2.55,stops) : smooth(0,.65,-stops);
      const tint = stops > 0 ? '93,177,255' : '150,96,205';
      grade.addColorStop(i/16, 'rgba('+tint+','+alpha+')');
    }
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = 1;
    ctx.fillStyle = grade;
    ctx.fillRect(0,-drop,1672,941);
    // The passage starts dim and brightens as the count nears its end.
    const count = (time-ignition)/(collapse-ignition);
    const light = Math.round(255*(.5+.5*smooth(.3,.95,count)));
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgb(${light},${light},${light})`;
    ctx.fillRect(0,-drop,1672,941);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  if (rim) {
    const loss = fieldLoss(time);
    lensEdge(ctx, rim, radius, warpStretch(time) + 1.6*loss*(1-loss));
  }
  starTrails(ctx, time, travel, drop);
}

// Cache the clipped hull once. Feather only the exhaust at each nozzle so
// the painted plasma blends into its moving tail at low thrust, too.
function isolateHull() {
  const sprite = surface(1320, 560);
  const ctx = sprite.getContext('2d');
  ctx.translate(-165, -145);
  ctx.clip(hull, 'evenodd');
  ctx.drawImage(ship, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  for (const [x, y, angle] of engines) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1, .69);
    const fade = ctx.createRadialGradient(-112, 0, 68, -112, 0, 103);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, '#0000');
    ctx.fillStyle = fade;
    ctx.fillRect(-220, -104, 220, 208);
    ctx.restore();
  }
  return sprite;
}

let skin;

// The vanishing point stays ahead of the plate's navigation boom.
// Leave room for the beam even in the cropped portrait view.
const bow = [1465,210], aim = [1660,152];
function projectShip(ctx, scale, near) {
  ctx.translate(1466 + 50*near, 209 + 110*near);
  ctx.scale(scale, scale);
  ctx.translate(-aim[0], -aim[1]);
  skin ??= isolateHull();
  ctx.imageSmoothingQuality = 'medium';
}

function openPassage(ctx, time, scale) {
  const beam = driveBeam(time);
  if (!beam) return;
  const dx = (aim[0]-bow[0])*scale;
  const dy = (aim[1]-bow[1])*scale;
  const reach = Math.hypot(dx,dy)*beam.reach;
  const width = Math.sqrt(scale);
  ctx.save();
  ctx.translate(1466-dx, 209-dy);
  ctx.rotate(Math.atan2(dy,dx));
  ctx.scale(width,width);
  bloom(ctx, 0, 0, 62, 62, '#567dff', beam.charge*.73);
  bloom(ctx, 0, 0, 18, 18, '#dbeaff', beam.charge);
  ctx.globalAlpha = beam.power;
  const glow = ctx.createLinearGradient(0, -13, 0, 13);
  glow.addColorStop(0, '#4264ff00');
  glow.addColorStop(.4, '#719eff8c');
  glow.addColorStop(.5, '#a2ceff');
  glow.addColorStop(.6, '#719eff8c');
  glow.addColorStop(1, '#4264ff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, -13, reach/width, 26);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(reach/width, 0);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#f4faff';
  ctx.stroke();
  bloom(ctx, reach/width, 0, 40, 40, '#567dff', beam.power);
  bloom(ctx, reach/width, 0, 12, 12, '#ffffff', beam.power);
  ctx.restore();
}

/** Sample the jump directly from the narration clock, including paused and silent play. */
export function jumpFlight(ctx, seconds, width = 1672) {
  const time = jumpTime(seconds);
  const hit = (time - impact)*secondsPerFilm;
  const failure = smooth(0, 3.1, hit);
  const travel = tunnelTravel(time);
  const velocity = tunnelSpeed(time);
  // The width is known before the picture has arrived. Cutting the ship out
  // that early would keep an empty hull for the rest of the shot.
  const layered = [rift, ship].every(image => image.complete && image.naturalWidth);
  const framing = Math.min(1, Math.max(.26, (.86*width-106)/(aim[0]-176)));
  // The camera draws near once the corridor is gone.
  const near = smooth(closeIn.from, closeIn.from + closeIn.lasts, time);
  const scale = framing * closeIn.nearer**near * 840 / (910 - 26 * jumpApproach(time) + jumpDistance(time));
  const drop = layered ? 178 * smooth(1540, 880, width) : 0;
  ctx.scale(1600 / 1672, 900 / 941);
  // Portrait already has a right-hand anchor. A narrow landscape crop
  // is centered, so pan enough to keep the gate inside the picture.
  if (layered && ctx.canvas.width > ctx.canvas.height) ctx.translate(Math.min(0,width/2-718),0);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.rect(0, 0, 1672, 941);
  ctx.clip();
  ctx.save();
  ctx.translate(0, drop);
  ctx.save();
  crossing(ctx, time, travel, drop, layered);
  ctx.restore();
  ctx.save();
  if (layered) projectShip(ctx, scale, near);
  ctx.save();
  knock(ctx, hit);
  if (layered) ctx.drawImage(skin, 165, 145);
  // In ship coordinates the last fragment keeps moving even after
  // the view down the corridor has come to rest.
  if (time > emerged && time < impact) {
    const approach = (time-emerged)/(impact-emerged);
    ctx.globalAlpha = smooth(0,.4,approach);
    fragment(ctx, 961 + 525*(1-approach), 448 - 209*(1-approach), 9, time-5, 5);
    ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = 'lighter';
  const thrust = (.3 + .68*smooth(.061, .68, velocity))*(1-smooth(impact, cutoff, time));
  reflections(ctx, time, travel, failure, thrust);
  if (hit > 0) torn(ctx, hit);
  ctx.restore();
  if (hit > 0) splinters(ctx, hit);
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  if (layered) openPassage(ctx, time, scale);
  const visible = smooth(0, 180, warpRadius(time));
  bloom(ctx, 1466, 209, 185, 126, '#ffac55', visible*.32);
  bloom(ctx, 1466, 209, 96, 58, '#ffecbd', visible*.83);
  bloom(ctx, 1466, 209, 449, 4, '#ffbd77', visible*.66);
  ctx.restore();

  // Keep the sky opaque above the old CSS plate, even under the captions.
  const fade = ctx.createLinearGradient(0, 465, 0, 935);
  fade.addColorStop(0, '#03091300');
  fade.addColorStop(1, '#030913');
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 465, 1672, 476);
}

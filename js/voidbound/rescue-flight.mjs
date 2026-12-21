import { clamp, buoyFrame, buoyLamp, podFrame as flightPose } from './rescue-motion.mjs';

// The two shots share the original 1600 × 900 artwork coordinates.
// Positions are sampled from the clock so seeking and replaying never accumulate drift.
const tau = Math.PI * 2;
const fraction = value => value - Math.floor(value);
const random = index => fraction(Math.sin(index * 7.419 + 0.4) * 21765.83);

function polygon(ctx, points, paint) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = paint;
  ctx.fill();
}

function stroke(ctx, a, b, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.stroke();
}

function softLight(ctx, x, y, radius, color, strength, height = radius, angle = 0, mode = 'lighter') {
  if (strength < 0.003) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(radius, height);
  ctx.globalAlpha *= clamp(strength);
  ctx.globalCompositeOperation = mode;
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.22, color + '9e');
  gradient.addColorStop(0.6, color + '32');
  gradient.addColorStop(1, color + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// The floor and the two cabin frames are seen through the same pinhole camera.
// Coordinates are lateral position, height above the deck and distance down the runway.
const project = (x, h, z) => [352 + (232 + x) / z, 270 + (111 - h) / z];
const deck = (x, z) => project(x, 0, z);

function lane(ctx, left, right, far, near, paint) {
  polygon(ctx, [deck(left, far), deck(right, far), deck(right, near), deck(left, near)], paint);
}

// The extended landing platform covers the two painted pods underneath the moving ones.
function landingPlatform(ctx, time) {
  const front = 0.313;
  const apron = ctx.createLinearGradient(0, 375, 0, 660);
  for (const [stop, color] of [[0, '#bc7545'], [0.12, '#534139'], [0.5, '#212c3d'], [1, '#101828']]) {
    apron.addColorStop(stop, color);
  }
  polygon(ctx, [deck(-124, 1.02), deck(-124, front), deck(140, front),
    project(125, -14, front), project(-107, -14, front), project(-124, -12, front), project(-124, -12, 0.98)], '#060b15');
  lane(ctx, -124, 140, 1.02, front, apron);
  const rails = [-119, -8, 131];
  for (let i = 0; i < 15; i++) {
    const far = 1.02 - i * (1.02 - front) / 15;
    const near = far - (1.02 - front) / 15;
    const scale = 1 / near;
    stroke(ctx, deck(-123, near), deck(138, near), '#000612a0', scale * 0.61);
    stroke(ctx, project(-119, -0.65, near), project(138, -0.65, near), '#b1b9ca4d', scale * 0.34);
    polygon(ctx, [project(-124, -1, near), project(-124, -1, far),
      project(-124, -10, far), project(-124, -10, near)], i % 3 ? '#142334' : '#263244');
    stroke(ctx, project(-124, -2, far), project(-124, -10, near), '#061125', scale * 2.1);
    stroke(ctx, project(-124, -9, far), project(-124, -9, near), '#887769', scale * 0.93);
    stroke(ctx, project(-124, -0.4, far), project(-124, -0.4, near), '#f69841', scale * 0.72);
    for (const edge of [-123, 121]) {
      lane(ctx, edge, edge + 15, far, near, '#20232a');
      lane(ctx, edge + 1, edge + 12, far - 0.002, near + 0.004, '#62636a');
      lane(ctx, edge, edge + 11, far - 0.017, near + 0.013, '#322e30');
      for (let n = 0; n < 3; n++) lane(ctx, edge + n * 3, edge + 2 + n * 3, far - 0.018, near + 0.017, '#090b18');
    }
    for (const x of rails) {
      lane(ctx, x - 3, x + 5, far, near, '#101626');
      lane(ctx, x - 2, x - 0.3, far, near, '#605e5b');
      lane(ctx, x + 2, x + 4, far - 0.008, near + 0.009, '#ffb967');
      const sequence = 0.5 + 0.5 * Math.cos(i * 0.71 + time * 3.6);
      const [lx, ly] = deck(x + 3, far - 0.021);
      softLight(ctx, lx, ly, 13 * scale, '#ff761a', 0.15 + sequence ** 5 * 0.88, 4 * scale);
    }
    for (const x of [-60, 62]) {
      lane(ctx, x - 42, x + 42, far, near, i % 2 ? '#687f9a11' : '#070e1822');
      for (let j = 0; j < 6; j++) {
        const p = x - 40 + 14 * j;
        lane(ctx, p, p + 13.5, far - 0.003, near + 0.003, random(i * 31 + j) > 0.5 ? '#02091718' : '#eae5cc0c');
        const z = far - 0.043 * random(j * 31 + i);
        lane(ctx, p, p + 5.1, z, z - 0.002, '#d3e4fb29');
      }
      lane(ctx, x - 39, x - 38, far, near, '#9aaabe63');
      lane(ctx, x + 38, x + 39, far, near, '#9aaabe63');
      lane(ctx, x - 32, x - 22, far - 0.015, far - 0.022, '#96dfff66');
      if (i % 3) continue;
      for (const sign of [-1, 1]) {
        polygon(ctx, [deck(x, far - 0.004), deck(x + 22 * sign, far - 0.035),
          deck(x + 16 * sign, far - 0.035), deck(x, far - 0.014)], '#bbbbab96');
      }
    }
  }
  stroke(ctx, deck(-124, front), deck(140, front), '#927562', 3);
  stroke(ctx, project(-110, -12, front), project(126, -12, front), '#28405c', 4);
  for (let i = 0; i < 19; i++) {
    const x = -109 + i * 12.3;
    polygon(ctx, [project(x, -2, front), project(x + 11, -2, front), project(x + 8, -10, front), project(x - 2, -10, front)], '#1d2939');
    stroke(ctx, project(x + 1, -4, front), project(x + 7, -4, front), '#fda85d', 2.2);
    stroke(ctx, project(x + 1, -6, front), project(x + 7, -6, front), '#080d14', 2.6);
    const [sx, sy] = project(x + 4, -4, front);
    softLight(ctx, sx, sy, 25, '#fd7724', 0.46, 7);
  }
  softLight(ctx, 617, 374, 182, '#ff9b36', 0.52, 61);
  softLight(ctx, 650, 406, 157, '#ff8833', 0.26, 45, 0.33);
}

const cabin = [[-0.68, 1], [0.68, 1], [1, 0.45], [1, -0.56], [0.63, -1], [-0.63, -1], [-1, -0.56], [-1, 0.45]];
const segments = [
  [-1, 0.52], [-0.89, 0.75], [-0.72, 0.93], [-0.44, 1], [-0.38, 0.99],
  [0.05, 1], [0.11, 1], [0.5, 1], [0.56, 0.98], [0.86, 0.97], [1, 0.8],
];

function podFrame(side, time) {
  const pose = flightPose(side, time);
  const point = (x, y, z) => {
    const [across, up, aft] = pose.world(x * 29, y * 19, z * 0.067 * 760);
    return project(across, up, -aft / 760);
  };
  return { ...pose, point };
}

function sidePanel(ctx, corners, index, panel) {
  const [a, b, c, d] = corners;
  const signedArea = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
  if (signedArea <= 0) return;
  const strip = (u, v) => [0, 1].map(i => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v);
  const inset = (x1, x2, y1, y2, color) => polygon(ctx,
    [strip(x1, y1), strip(x2, y1), strip(x2, y2), strip(x1, y2)], color);
  const plates = ['#fff4dc', '#caa07f', '#9a765e', '#474652', '#31323f', '#415264', '#68666b', '#c6bab0'];
  const frame = [4, 6, 8].includes(panel);
  const glass = (index === 7 || index === 6) && (panel === 2 || panel === 3);
  const metal = ctx.createLinearGradient(...a, ...c);
  metal.addColorStop(0, '#322d2c');
  metal.addColorStop(0.14, plates[index]);
  metal.addColorStop(0.74, plates[index]);
  metal.addColorStop(1, '#594c43');
  polygon(ctx, corners, frame ? '#202837' : metal);
  if (glass) {
    inset(0.08, 0.92, 0.04, 0.93, '#0e1826');
    inset(0.14, 0.86, 0.15, 0.82, '#07111e');
    inset(0.67, 0.84, 0.17, 0.79, '#335568');
    inset(0.55, 0.6, 0.16, 0.85, '#81e7fd');
    inset(0.12, 0.94, 0.4, 0.48, '#646972');
  } else if (!frame) {
    const shade = random(index * 17 + panel);
    inset(0, 1, 0, 1, shade > 0.6 ? '#fff3db1a' : '#02112724');
    inset(0.05, 0.95, 0.02, 0.068, '#0e162b92');
    inset(0.02, 0.98, 0.91, 0.96, '#ffffff75');
    inset(0.06, 0.11, 0.15, 0.8, '#12182464');
    for (const u of [0.18, 0.83]) inset(u, u + 0.04, 0.15, 0.25, '#2b303a9c');
    for (let n = 0; n < 7; n++) {
      const seed = 153 * index + panel * 7 + n;
      const u = 0.16 + 0.69 * random(seed);
      const v = 0.08 + 0.7 * random(seed + 7);
      inset(u, u + 0.055, v, v + 0.095, n % 2 ? '#120e194a' : '#e8e9de4f');
    }
    if (index === 6 && panel >= 5) {
      inset(0.7, 0.92, 0, 1, '#9c481d');
      inset(0.78, 0.84, 0.07, 0.91, '#ffd98c');
      inset(0.41, 0.55, 0.17, 0.41, '#141a27');
      inset(0.16, 0.24, 0.12, 0.86, '#28313c');
    }
    if (index === 7 && panel >= 7) {
      inset(0.15, 0.29, 0.12, 0.62, '#3e434f');
      for (let i = 0; i < 4; i++) inset(0.16, 0.28, 0.15 + i * 0.12, 0.19 + i * 0.12, '#b6b4b7');
    }
    if (index === 0 && panel === 7) {
      inset(0.25, 0.76, 0.09, 0.91, '#22242c');
      for (let i = 0; i < 5; i++) inset(0.29, 0.72, 0.14 + i * 0.15, 0.2 + i * 0.15, '#8f8278');
    }
  } else {
    inset(0, 1, 0.45, 0.86, panel === 6 ? '#e48136' : '#6e7179');
  }
}

// A narrow luminous core inside a much fainter expanding gas envelope.
// Project both ends of the jet from the same vehicle frame as the nozzle.
function plume(ctx, [x, y], [tx, ty], radius, power) {
  if (power < 0.002) return;
  const length = Math.hypot(tx - x, ty - y);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ty - y, tx - x));
  ctx.globalAlpha *= power;
  ctx.globalCompositeOperation = 'lighter';
  // The optical thickness falls as the jet widens downstream of the bell.
  for (let i = 0; i < 7; i++) {
    const d = i / 7;
    const width = radius * (0.79 + 1.72 * d);
    softLight(ctx, length * d, 0, width * 1.49, '#7deaff', 0.82 * (1 - d) ** 2, width);
  }
  softLight(ctx, length * 0.37, 0, length * 0.76, '#238aff', 0.53, radius * 1.72);
  softLight(ctx, length * 0.27, 0, length * 0.58, '#50faff', 0.84, radius * 0.73);
  softLight(ctx, 0, 0, radius * 3.6, '#2dbdff', 0.42);
  softLight(ctx, 0, 0, radius * 1.24, '#eaffff', 1);
  softLight(ctx, 0, 0, radius * 0.79, '#ffffff', 1);
  ctx.restore();
}

function exhaust(ctx, pod, side) {
  const { point, distance, drive } = pod;
  const center = side * 0.44;
  const nozzle = point(center, -0.18, 1.12);
  const lip = (angle, radius, depth) => point(center + Math.cos(angle) * radius / 29,
    -0.18 + Math.sin(angle) * radius / 19, depth);
  const steel = ctx.createLinearGradient(...lip(1.17, 12, 1.05), ...lip(4.31, 12, 1.05));
  for (const [stop, color] of [[0, '#ffe7af'], [0.19, '#645650'], [0.46, '#181e28'], [0.8, '#688798'], [1, '#182435']]) {
    steel.addColorStop(stop, color);
  }
  for (const [radius, depth, color] of [[12, 1, '#080f18'], [11.7, 1.025, steel], [11.4, 1.052, '#111623'],
    [10.7, 1.076, steel], [10.1, 1.08, '#101826'], [8.9, 1.1, steel], [7.9, 1.12, '#040916'], [5, 1.12, '#18232e']]) {
    const rim = Array.from({ length: 24 }, (_, i) => lip(tau * i / 24, radius, depth));
    polygon(ctx, rim, color);
  }
  for (let i = 0; i < 20; i++) {
    const a = i * tau / 20;
    stroke(ctx, lip(a, 8.1, 1.1), lip(a, 10.1, 1.08), steel, 0.94 / distance);
    stroke(ctx, lip(a, 6.2, 1.12), lip(a + 0.24, 3.1, 1.12), '#3f505c', 0.62 / distance);
  }
  const radius = 7.5 / (distance - 0.074);
  plume(ctx, nozzle, point(center, -0.18, 1.24 + 0.56 * drive), radius, drive);
}

function approachJets(ctx, pod) {
  const { point, distance, clearance, lift, brake, offset, drive } = pod;
  // The reflected pools move with the nozzles, not the cabin's shadow.
  for (const sign of [-1, 1]) {
    const x = 0.77 * sign;
    const rear = deck(offset + x * 29, distance - 0.085);
    softLight(ctx, ...rear, 41 / distance, '#27b4ff', 0.39 * drive, 11 / distance, 0.26);
    const nose = point(x, -0.15, -0.82);
    const jet = point(x + sign * 0.71, -0.15, -1.13 - brake * 1.03);
    plume(ctx, nose, jet, 4.1 / distance, brake);
    softLight(ctx, ...deck(offset + x * 29, distance + 0.055),
      41 / distance, '#52ceff', 0.52 * brake, 10 / distance);
    for (const end of [-0.53, 0.51]) {
      const floor = point(x, -1.12 - clearance / 19, end);
      plume(ctx, point(x, -0.86, end), floor, 2.1 / distance, lift);
      softLight(ctx, ...floor, 14 / distance, '#64dfff', 0.72 * lift, 5 / distance);
    }
  }
}

function dockingLights(ctx, pod) {
  const { point, trim, secured, distance } = pod;
  for (const z of [-0.43, 0.52]) {
    const port = point(-1, -0.29, z);
    softLight(ctx, ...port, 4 / distance, '#070b13', 1, 3 / distance, 0, 'source-over');
    plume(ctx, port, point(-1.26 - 0.33 * trim, -0.29, z), 1.85 / distance, trim * 0.83);
  }
  if (!secured) return;
  for (const sign of [-1, 1]) {
    const marker = point(0.54 * sign, -1.14, 0.65);
    softLight(ctx, ...marker, 17 / distance, '#32ffb4', 0.79 * secured, 6 / distance);
    stroke(ctx, marker, point(0.7 * sign, -1.14, 0.65), '#81ffd9', secured * 1.48 / distance);
  }
}

function rescuePod(ctx, pod, time) {
  const { point, side, offset, distance, clearance } = pod;
  const [sx, sy] = deck(offset, distance);
  const footprint = (42 + 0.08 * Math.hypot(232 + offset, 111) / distance) / distance;
  softLight(ctx, sx, sy, footprint, '#01050e', 0.98 - clearance * 0.02,
    (14 + clearance * 0.31) / distance, Math.atan2(111, 232 + offset), 'source-over');
  approachJets(ctx, pod);
  for (const runner of [-1, 1]) {
    polygon(ctx, [point(runner * 0.62, -0.7, -0.53), point(runner * 0.62, -1.12, -0.53),
      point(runner * 0.62, -1.12, 0.62), point(runner * 0.62, -0.7, 0.59)], '#101522');
  }
  const rings = segments.map(([z, r]) => cabin.map(([x, y]) => point(x * r, y * r, z)));
  polygon(ctx, rings[0], '#323b48');
  for (let i = 1; i < rings.length; i++) {
    const previous = rings[i - 1];
    const next = rings[i];
    for (let j = 0; j < cabin.length; j++) {
      const k = (j + 1) % cabin.length;
      sidePanel(ctx, [previous[j], previous[k], next[k], next[j]], j, i);
    }
  }
  polygon(ctx, rings.at(-1), '#111c28');
  polygon(ctx, cabin.map(([x, y]) => point(x * 0.73, y * 0.74, 1)), '#354352');
  polygon(ctx, [point(-0.28, 0.55, 1), point(0.28, 0.55, 1), point(0.21, 0.12, 1), point(-0.21, 0.12, 1)], '#090e17');
  for (const p of [-1, 1]) {
    const [x, y] = point(0.45 * p, 0.48, 1);
    stroke(ctx, point(0.4 * p, 0.48, 1), point(0.53 * p, 0.48, 1), '#ffffce', 2.2 / distance);
    softLight(ctx, x, y, 8 / distance, '#ffae46', 0.66);
  }
  stroke(ctx, point(-0.17, 1, -0.08), point(-0.17, 1.46, -0.11), '#101725', 0.84 / distance);
  const [mastX, mastY] = point(-0.17, 1.46, -0.11);
  softLight(ctx, mastX, mastY, 5 / distance, side < 0 ? '#ff6719' : '#53eaff', 0.6 + 0.36 * Math.sin(time * 2.1));
  const [glintX, glintY] = point(0, 1, 0.72);
  softLight(ctx, glintX, glintY, 77 / distance, '#ffbf7e', 0.6, 3 / distance);
  softLight(ctx, glintX, glintY, 29 / distance, '#ffaf51', 0.43);
  exhaust(ctx, pod, -1);
  exhaust(ctx, pod, 1);
  dockingLights(ctx, pod);
}

function docking(ctx, time, story) {
  const flight = story ? time : time * 0.82;
  const pulse = 0.62 + 0.2 * Math.sin(time * 1.13);
  softLight(ctx, 1442, 333, 430, '#ffbc72', pulse * 0.79, 3);
  softLight(ctx, 1442, 333, 142, '#ff9e49', pulse);
  landingPlatform(ctx, time);
  rescuePod(ctx, podFrame(-1, flight), time);
  rescuePod(ctx, podFrame(1, flight), time);
  softLight(ctx, 549, 331, 178, '#ff8e3b', pulse * 0.43, 123);
  for (const [x, y] of [[440, 344], [678, 350], [754, 357]]) {
    softLight(ctx, x, y, 24, '#ffa948', pulse);
    softLight(ctx, x, y, 91, '#ff9f39', pulse * 0.61, 2.4);
  }
}

// The software player displays the same rendered buoy at a fixed instant.
const still = buoyFrame(4.3);
export function rescueFlight(ctx, scene, time, story) {
  if (scene === 'rescue') return docking(ctx,time,story);
  const { x, y, intensity } = buoyLamp(time,still);
  softLight(ctx,x,y,47,'#76ddff',intensity,24);
}

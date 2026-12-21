import { earthMapTurnsPerSecond } from './scene-sun.mjs';

// Canvas counterpart of the departure shader. Only the strip occupied by
// Earth needs a software pass. The sky, ship and solar disc stay on the plate.
const width = 1280;
const top = 410;
const height = Math.ceil((941 - top) * width / 1672);
// This software layer is only 1280px wide. A 4K source band keeps
// subpixel longitude interpolation without holding two 8K RGBA strips.
const mapWidth = 4096;
// Equirectangular rows from roughly 62°N to 28°N cover the whole shot.
const north = mapWidth * 5 / 64;
const band = mapWidth * 6 / 64;
const cloudWidth = 1024;
const cloudStride = 2 * cloudWidth;
const turn = 2 * Math.PI;

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function surface(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

async function pixels(key, sourceWidth) {
  const file = await fetch(new URL('../../assets/voidbound/' + key + '.webp', import.meta.url));
  if (!file.ok) throw new Error('Unavailable Earth texture: ' + key);
  const source = await file.blob();
  const cropped = key !== 'clouds';
  const size = cropped ? mapWidth : cloudWidth;
  const rows = cropped ? band : cloudWidth;
  const scale = sourceWidth / size;
  const image = await createImageBitmap(source, 0, cropped ? Math.round(north * scale) : 0,
    sourceWidth, Math.round(rows * scale), { resizeWidth: size, resizeHeight: rows });
  const canvas = surface(size, rows);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, size, rows);
  image.close();
  const rgba = ctx.getImageData(0, 0, size, rows).data;
  canvas.width = 0;
  return rgba;
}

async function textures() {
  const [day, night, sky] = await Promise.all([
    pixels('earth-day', 5400), pixels('earth-night', 8192), pixels('clouds', 1254),
  ]);
  // Sample city lights together with the surface so both track the coastline.
  for (let i = 0; i < day.length; i += 4) {
    day[i + 3] = Math.max(0, night[i] - 8) * 1.35;
  }
  // Mirror the weather at both edges, like the WebGL weather shell.
  const clouds = new Uint8Array(cloudStride * cloudWidth);
  for (let y = 0; y < cloudWidth; y++) {
    for (let x = 0; x < cloudWidth; x++) {
      const sample = sky[(y * cloudWidth + x) * 4];
      clouds[y * cloudStride + x] = sample;
      clouds[(y + 1) * cloudStride - 1 - x] = sample;
    }
  }
  return { day, clouds };
}

// Rotate the visible hemisphere into geographic coordinates once. Longitude
// can then advance uniformly even at the foreshortened edge of the globe.
async function projection(data) {
  const field = new Float32Array(width * height * 7);
  const starts = new Uint16Array(height);
  const roll = -.155;
  const pitch = .487;
  for (let row = 0; row < height; row++) {
    if (row % 64 === 0) await new Promise(requestAnimationFrame);
    const y = top + (row + .5) * (941 - top) / height;
    const ny = (4920 - y) / 4515;
    starts[row] = width;
    for (let col = 0; col < width; col++) {
      const x = (col + .5) * 1672 / width;
      const nx = (x - 1888) / 4515;
      const depth = 1 - nx * nx - ny * ny;
      // The first twelve pixels below the limb include the ship's keel.
      if (depth < .0053) continue;
      if (starts[row] === width) starts[row] = col;
      const nz = Math.sqrt(depth);
      const east = nx * Math.cos(roll) - ny * Math.sin(roll);
      const up = nx * Math.sin(roll) + ny * Math.cos(roll);
      const latitude = Math.asin(up * Math.cos(pitch) - nz * Math.sin(pitch));
      const longitude = Math.atan2(east, up * Math.sin(pitch) + nz * Math.cos(pitch));
      const u = .5 + (.145 + longitude) / turn;
      const v = .5 - latitude / Math.PI;
      const cloudZ = Math.sqrt(depth + .0034);
      const cloudLatitude = Math.asin((up * Math.cos(pitch) - cloudZ * Math.sin(pitch)) / 1.0017);
      const cloudY = Math.floor((1 - (.5 + cloudLatitude / Math.PI) * 4.35) * cloudWidth) & (cloudStride - 1);
      const i = row * width + col;
      let k = i * 7;
      field[k++] = u * mapWidth;
      field[k++] = v * mapWidth / 2 - north;
      field[k++] = u * 8.7 * cloudWidth;
      field[k++] = Math.min(cloudY, cloudStride - 1 - cloudY) * cloudStride;
      field[k++] = smooth(-.167, .238, .54 * nx + .334 * ny - .775 * nz);
      field[k++] = Math.exp(-nz * 10);
      field[k] = Math.exp(-(((x - 1549) / 123) ** 2 + ((y - 427) / 224) ** 2));
      data[i * 4 + 3] = 255 * smooth(.072, .149, nz) * smooth(5, 259, x);
    }
  }
  return { field, starts };
}

// Interpolate horizontally as the map turns. Rows remain fixed in the
// projection, so distant coastlines move smoothly even below one texel/frame.
function paint({ field, starts, day, clouds, frame }, seconds) {
  const data = frame.data;
  const spin = seconds * earthMapTurnsPerSecond;
  const rotation = spin * mapWidth;
  const wind = spin * 8.7 * 3 * cloudWidth;
  for (let row = 0; row < height; row++) {
    let i = row * width + starts[row];
    let k = i * 7;
    for (const end = (row + 1) * width; i < end; i++) {
      const u = field[k++] + rotation;
      const v = field[k++];
      const sky = field[k++] + wind;
      const skyRow = field[k++];
      const daylit = field[k++];
      const air = field[k++];
      const solar = field[k++];
      const x = Math.floor(u) & (mapWidth - 1);
      const a = (Math.floor(v) * mapWidth + x) * 4;
      const b = x === mapWidth - 1 ? a + 4 - 4 * mapWidth : a + 4;
      const t = u - Math.floor(u);
      const cloudX = Math.floor(sky);
      const drift = sky - cloudX;
      const vapor = (clouds[skyRow + (cloudX & (cloudStride - 1))] * (1 - drift)
        + clouds[skyRow + ((cloudX + 1) & (cloudStride - 1))] * drift) / 307;
      const shade = (.25 + daylit * .59) * (1 - vapor * .71);
      const sea = smooth(2, 15, (day[a + 2] - day[a]) * (1 - t) + (day[b + 2] - day[b]) * t);
      const city = (day[a + 3] * (1 - t) + day[b + 3] * t) * (1.45 - daylit) * (1 - vapor * .76);
      const cloud = vapor * (57 + 152 * daylit);
      const glow = solar * (126 + 99 * vapor);
      const pixel = i * 4;
      data[pixel] = (day[a] * (1 - t) + day[b] * t) * shade + city + cloud + glow + air * 107;
      data[pixel + 1] = (day[a + 1] * (1 - t) + day[b + 1] * t) * shade + 7 + city * .64 + sea * 19
        + cloud * 1.02 + glow * .55 + air * 262;
      data[pixel + 2] = (day[a + 2] * (1 - t) + day[b + 2] * t) * shade + 19 + city * .28 + sea * 13
        + cloud * 1.05 + glow * .21 + air * 441;
    }
  }
}

async function globe() {
  const canvas = surface(width, height);
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(width, height);
  const [maps, sphere] = await Promise.all([textures(), projection(frame.data)]);
  const model = { ...maps, ...sphere, frame };
  let last = -Infinity;
  const ready = performance.now();
  return (target, seconds) => {
    if (Math.abs(seconds - last) > 1 / 36) {
      paint(model, seconds);
      ctx.putImageData(frame, 0, 0);
      last = seconds;
    }
    target.save();
    target.globalCompositeOperation = 'source-over';
    target.globalAlpha *= smooth(0, 720, performance.now() - ready);
    target.drawImage(canvas, 0, top, 1672, 941 - top);
    target.restore();
  };
}

let loading;
let draw;
let lastUsed;

// Both Earth shots are in the opening. Release the sampled maps and projected
// coordinates during the rest of the game and rebuild them if the intro replays.
function releaseWhenIdle() {
  const remaining = 45000 - (performance.now() - lastUsed);
  if (remaining > 0) setTimeout(releaseWhenIdle, remaining);
  else loading = draw = undefined;
}

/** Called only in the moving, non-WebGL shot, in 1672 × 941 plate space. */
export function earthFallback(ctx, seconds) {
  if (!globalThis.createImageBitmap || navigator.connection?.saveData) return;
  lastUsed = performance.now();
  loading ??= globe().then(render => {
    draw = render;
    releaseWhenIdle();
  }).catch(() => {
    // A missing map or restricted pixel access leaves the original Earth intact.
  });
  draw?.(ctx, seconds);
}

import { launchAt } from './launch.mjs';
import { earthMapTurnsPerSecond } from './scene-sun.mjs';
import {
  cityLight, dawnLight, earthMap, earthMaps, earthViews, globePoint, groundAt, mapPieces, openWater, shallowWater,
  sunGold, viewRotation,
} from './earth-views.mjs';

// Canvas counterpart of the departure shader. Only the strip occupied by
// Earth needs a software pass. The sky, ship and solar disc stay on the plate.
const width = 1280;
// The ground is read from the nearest row of the map. Keep it fine enough to
// hide the steps between two rows.
const texelsPerDegree = 48;
const view = earthViews.departure;
// Earth stands where the orbit's camera has it at the very beginning, after the fall.
const { radius, middle: [centre, composed] } = view.disc, middle = composed + 16;
// The strip begins at the highest point of the horizon.
const top = Math.floor(middle - radius);
const height = Math.ceil((941 - top) * width / 1672);
const deepSea = [3, 5, 20], turquoise = [16, 118, 128];
const cloudWidth = 1024;
const cloudStride = 2 * cloudWidth;

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function surface(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

/** How much of a place on the globe shows, from 0 to 1. It fades out at the horizon and at the left edge. */
const shown = (nz, x) => smooth(.072, .149, nz) * smooth(5, 259, x);

/** The part of the map that shows, in whole degrees, with room for the turning of the globe. */
function visibleRegion() {
  const rotation = viewRotation(view), region = { west: 180, east: -180, south: 90, north: -90 };
  for (let y = top; y < 941; y += 4) for (let x = 0; x < 1672; x += 4) {
    const nx = (x - centre) / radius, ny = (middle - y) / radius, depth = 1 - nx * nx - ny * ny;
    if (depth <= 0 || !shown(Math.sqrt(depth), x)) continue;
    const [latitude, longitude] = groundAt(view, globePoint(view, [nx, ny]), rotation);
    region.west = Math.min(region.west, Math.floor(longitude) - 2);
    region.east = Math.max(region.east, Math.ceil(longitude) + 2);
    region.south = Math.min(region.south, Math.floor(latitude) - 1);
    region.north = Math.max(region.north, Math.ceil(latitude) + 1);
  }
  return region;
}

/** Pixels of one or more parts of a picture, side by side, at another size. */
async function pixels(name, { pieces, y, height: rows }, width, height) {
  const file = await fetch(new URL('../../assets/voidbound/' + name + '.webp', import.meta.url));
  if (!file.ok) throw new Error('Unavailable Earth texture: ' + name);
  const source = await file.blob();
  const canvas = surface(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  const scale = width / pieces.reduce((sum, piece) => sum + piece.width, 0);
  let left = 0;
  for (const piece of pieces) {
    const image = await createImageBitmap(source, piece.x, y, piece.width, rows);
    ctx.drawImage(image, left, 0, piece.width * scale, height);
    image.close();
    left += piece.width * scale;
  }
  const rgba = ctx.getImageData(0, 0, width, height).data;
  canvas.width = 0;
  return rgba;
}

async function textures() {
  const maps = earthMaps('departure').map(earthMap);
  // The view reaches past the pole, but there it has faded out. All of that map would stop the page for seconds.
  const region = visibleRegion();
  const mapWidth = (region.east - region.west) * texelsPerDegree;
  const mapHeight = (region.north - region.south) * texelsPerDegree;
  const [day, night, sky] = await Promise.all([
    ...maps.map(map => pixels(map.file, mapPieces(region, map.texelsPerDegree), mapWidth, mapHeight)),
    pixels('clouds', { pieces: [{ x: 0, width: 1254 }], y: 0, height: 1254 }, cloudWidth, cloudWidth),
  ]);
  // Sample city lights together with the surface so both track the coastline.
  // Give the sea one colour, because the map shows it black near the shore,
  // and let the banks shine through.
  const water = new Uint8Array(mapWidth * mapHeight);
  for (let i = 0; i < day.length; i += 4) {
    if (i % (256 * 4 * mapWidth) === 0) await new Promise(requestAnimationFrame);
    const sea = openWater(day[i], day[i + 1], day[i + 2]);
    water[i / 4] = 255 * sea;
    const bank = .85 * shallowWater(day[i], day[i + 1], day[i + 2]);
    deepSea.forEach((deep, channel) => {
      day[i + channel] += sea * (deep + bank * (turquoise[channel] - deep) - day[i + channel]);
    });
    day[i + 3] = 345 * cityLight(night[i], night[i + 2]);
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
  return { day, water, clouds, region, mapWidth, mapHeight };
}

// Rotate the visible hemisphere into geographic coordinates once. Longitude
// can then advance uniformly even at the foreshortened edge of the globe.
async function projection(data, region) {
  const field = new Float32Array(width * height * 9);
  const starts = new Uint16Array(height);
  const rotation = viewRotation(view);
  // From the sunrise the horizon falls to the left.
  const sun = [1394, 383], slope = (sun[0] - centre) / (middle - sun[1]);
  for (let row = 0; row < height; row++) {
    if (row % 64 === 0) await new Promise(requestAnimationFrame);
    const y = top + (row + .5) * (941 - top) / height;
    const ny = (middle - y) / radius;
    starts[row] = width;
    for (let col = 0; col < width; col++) {
      const x = (col + .5) * 1672 / width;
      const nx = (x - centre) / radius;
      const depth = 1 - nx * nx - ny * ny;
      // The first twelve pixels below the limb include the ship's keel.
      if (depth < .0053) continue;
      if (starts[row] === width) starts[row] = col;
      const nz = Math.sqrt(depth);
      const [latitude, longitude] = groundAt(view, globePoint(view, [nx, ny]), rotation);
      const [cloudLatitude, cloudLongitude] = groundAt(view, globePoint(view, [nx, ny], 1.0017), rotation);
      const cloudY = Math.floor((1 - (.5 + cloudLatitude / 180) * 4.35) * cloudWidth) & (cloudStride - 1);
      const i = row * width + col;
      let k = i * 9;
      field[k++] = (longitude - region.west) * texelsPerDegree;
      field[k++] = (region.north - latitude) * texelsPerDegree;
      field[k++] = (.5 + cloudLongitude / 360) * 8.7 * cloudWidth;
      field[k++] = Math.min(cloudY, cloudStride - 1 - cloudY) * cloudStride;
      const along = (x - sun[0] - slope * (sun[1] - y)) / Math.hypot(1, slope);
      field[k++] = dawnLight(along, radius * (1 - Math.hypot(nx, ny)));
      field[k++] = Math.exp(-nz * 10);
      field[k++] = Math.exp(-(((x - 1549) / 123) ** 2 + ((y - 427) / 224) ** 2));
      // Where the gold of the low Sun lies before and after it has flooded the land.
      field[k++] = sunGold(view.gold, x - sun[0], y - sun[1], 7);
      field[k] = sunGold(view.gold, x - sun[0], y - sun[1], 20);
      data[i * 4 + 3] = 255 * shown(nz, x);
    }
  }
  return { field, starts };
}

// Interpolate horizontally as the map turns. Rows remain fixed in the
// projection, so distant coastlines move smoothly even below one texel/frame.
function paint({ field, starts, day, water, clouds, mapWidth, frame }, seconds) {
  const data = frame.data;
  const spin = seconds * earthMapTurnsPerSecond;
  const { sunrise } = launchAt('departure', seconds);
  const flooded = smooth(5, 14, seconds);
  const rotation = spin * 360 * texelsPerDegree;
  const wind = spin * 8.7 * 3 * cloudWidth;
  for (let row = 0; row < height; row++) {
    let i = row * width + starts[row];
    let k = i * 9;
    for (const end = (row + 1) * width; i < end; i++) {
      const u = field[k++] + rotation;
      const v = field[k++];
      const sky = field[k++] + wind;
      const skyRow = field[k++];
      const daylit = field[k++];
      const air = field[k++];
      const solar = field[k++];
      const early = field[k++];
      const gold = sunrise * (early + (field[k++] - early) * flooded);
      const x = Math.floor(u);
      const texel = Math.floor(v) * mapWidth + x;
      const a = texel * 4;
      const b = a + 4;
      const t = u - x;
      const cloudX = Math.floor(sky);
      const drift = sky - cloudX;
      // Only the thicker clouds of the pattern count, so that the land stays in sight.
      const vapor = Math.max(0, (clouds[skyRow + (cloudX & (cloudStride - 1))] * (1 - drift)
        + clouds[skyRow + ((cloudX + 1) & (cloudStride - 1))] * drift) - 95) / 195;
      const shade = (.25 + daylit * .59) * (1 - vapor * .71);
      const sea = (water[texel] * (1 - t) + water[texel + 1] * t) / 255;
      const city = (day[a + 3] * (1 - t) + day[b + 3] * t) * (1.45 - daylit) * (1 - vapor * .76) * (1 - .8 * gold);
      const cloud = vapor * (57 + 152 * daylit) * (1 - .3 * gold);
      // Land and clouds take on the colour of the Sun, the sea hardly.
      const warm = gold * (1 - .8 * sea * (1 - vapor)) * (46 + 150 * vapor);
      const glow = sunrise * solar * (126 + 99 * vapor);
      const pixel = i * 4;
      data[pixel] = (day[a] * (1 - t) + day[b] * t) * shade + city + cloud + glow + warm + air * 107;
      data[pixel + 1] = (day[a + 1] * (1 - t) + day[b + 1] * t) * shade + 7 + city * .64 + sea * 14
        + cloud * 1.02 + glow * .55 + warm * .56 + air * 262;
      // Dry land stays warm in the dusk.
      data[pixel + 2] = (day[a + 2] * (1 - t) + day[b + 2] * t) * shade * (.72 + .28 * sea) + 10 + sea * 9 + city * .28 + sea * 20
        + cloud * 1.05 + glow * .21 + warm * .12 + air * 441;
    }
  }
}

async function globe() {
  const canvas = surface(width, height);
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(width, height);
  const maps = await textures();
  const sphere = await projection(frame.data, maps.region);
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

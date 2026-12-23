import { yardGeometry } from './yard-arms.mjs';
import { launchAt, plateChanges } from './launch.mjs';
import { dockStop } from './edit.mjs';

// Only requested when the 3D context is unavailable. Keep the original
// still in view until the dock is ready so two sets of arms never overlap.
let dock, launch;
const finishes = [
  ['#8e7966', '#433731', '#15151e'], ['#ffc875', '#ac511d', '#442114'],
  ['#fff3cc', '#95a5b9', '#242735'], ['#332d31', '#18171b', '#0a0b12'],
  ['#ffd57b', '#b35a23', '#542310'], ['#fff7ca', '#ff9326', '#ee6422'],
  ['#ffffff', '#b5efff', '#88dcff'],
];

// A small lookup keeps rotating joints and cooling droplets from snapping
// between light and dark when their orientation or temperature changes.
function colorRamp(from, to) {
  const channels = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const a = channels(from), b = channels(to);
  const colors = Array.from({ length: 33 }, (_, i) =>
    'rgb(' + a.map((v, j) => Math.round(v + (b[j] - v) * i / 32)).join(',') + ')');
  return t => colors[Math.round(32 * Math.max(0, Math.min(1, t)))];
}
const rim = finishes.map(([shine, body]) => colorRamp(body, shine));
const droplet = colorRamp('#ff6920', '#fff3c6');
const nozzle = colorRamp('#1c2631', '#b5efff');

// Project each of the renderer's cylinders onto the same orthographic
// camera. The end face shortens as the cylinder turns away from the lens.
function hardware(ctx, parts) {
  // Each record holds origin, three local axes, finish/shape/taper and torch.
  for (let i = 0; i < parts.length; i += 19) {
    const x = parts[i], y = parts[i + 1];
    const dx = parts[i + 3], dy = parts[i + 4], dz = parts[i + 5];
    const length = Math.hypot(dx, dy);
    const radius = Math.hypot(parts[i + 6], parts[i + 7], parts[i + 8]);
    const finish = parts[i + 12], taper = parts[i + 14];
    const [, body, shadow] = finishes[finish];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    const light = (.53 * dx - .84 * dy) / Math.max(.001, length);
    const gradient = ctx.createLinearGradient(0, -radius, 0, radius);
    gradient.addColorStop(0, rim[finish](light));
    gradient.addColorStop(.17, body);
    gradient.addColorStop(.75, shadow);
    gradient.addColorStop(1, rim[finish](-light));
    ctx.fillStyle = finish === 6 ? nozzle(parts[i + 18]) : gradient;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(length, -radius * taper);
    ctx.lineTo(length, radius * taper);
    ctx.lineTo(0, radius);
    const facing = dz / Math.hypot(length, dz);
    if (facing > 0 && !parts[i + 13]) {
      ctx.ellipse(0, 0, radius * facing, radius, 0, Math.PI / 2, 1.5 * Math.PI);
    }
    ctx.fill();
    if (finish === 4) {
      ctx.fillStyle = '#282025';
      for (let s = 2; s < length - 2; s += 5) ctx.fillRect(s, -radius, 2, radius * 2);
    }
    if (dz > 0 && !parts[i + 13]) {
      const r = radius * taper;
      ctx.fillStyle = finish === 6 ? nozzle(parts[i + 18]) : body;
      ctx.strokeStyle = shadow;
      ctx.lineWidth = .8;
      ctx.beginPath();
      ctx.ellipse(length, 0, r * facing, r, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function plate(file) {
  const image = new Image();
  image.src = new URL('../../assets/voidbound/' + file + '.webp', import.meta.url).href;
  return image;
}

// She cannot leave a painted dock. Dissolve to a second plate that shows her
// above it, taken at the cut. Until then it follows the tilt of the lens, and
// is a little larger so that it still fills the frame.
const atCut = launchAt('yard', dockStop);
function liftOff(ctx, seconds) {
  const { gain, tilt, clock } = launchAt('yard', seconds);
  if (!gain || !launch.naturalWidth) return;
  const ahead = Math.max(0, atCut.tilt - tilt);
  const zoom = 1 + ahead / 941;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (clock - plateChanges[0]) / (plateChanges[1] - plateChanges[0])));
  ctx.translate(836 * (1 - zoom), -ahead);
  ctx.scale(zoom, zoom);
  ctx.drawImage(launch, 0, 0, 1672, 941);
  ctx.restore();
}

export function yardCanvas(ctx, seconds, glow, berthed) {
  dock ??= plate('yard-dock');
  launch ??= plate('flight/launch-empty');
  if (!dock.complete || !dock.naturalWidth) return;
  const { parts, lights } = yardGeometry(seconds, { berthed });
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.scale(1600 / 1672, 900 / 941);
  ctx.drawImage(dock, 0, 0, 1672, 941);
  hardware(ctx, parts);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < lights.length; i += 8) {
    const x = lights[i], y = lights[i + 1], dx = lights[i + 2], dy = lights[i + 3];
    const size = lights[i + 4], power = lights[i + 5];
    if (lights[i + 6]) {
      glow(ctx, x, y, size, '#ff6323', power * .39);
      glow(ctx, x, y, dx, '#ffc15a', power * .52, 1.8);
      glow(ctx, x, y, size * .18, '#effdff', power * 1.8);
    } else {
      ctx.globalAlpha = Math.min(1, power);
      ctx.strokeStyle = droplet(lights[i + 7]);
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (!berthed) {
    ctx.globalCompositeOperation = 'source-over';
    liftOff(ctx, seconds);
  }
  ctx.restore();
}

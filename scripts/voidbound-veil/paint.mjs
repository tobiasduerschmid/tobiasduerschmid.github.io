/** Paint the gas of the old supernova remnant behind the star, the first of two steps.
 * Run both from the repository root, with any folder outside the repository for the layers:
 * node scripts/voidbound-veil/paint.mjs /tmp/veil
 * uv run scripts/voidbound-veil/compose.py /tmp/veil
 * This step writes raw 32-bit floats, bottom row first, four to a pixel: front-1.f32 and so
 * on with the light of oxygen, hydrogen and sulfur in each shock front, and mist.f32 with
 * near dust, far dust, mist and a soft field. They take about 650 MB. The second step lays
 * them over each other and writes assets/voidbound/space.webp.
 * For the 6144-wide film painting add --fine to both commands. Use a
 * separate folder for those larger layers (about 2.5 GB).
 *
 * Both steps read settings.json. Places are in heights of the picture from its lower left
 * corner, and the picture is `extent` wide and tall. It covers 132 by 56 degrees of the sky,
 * see remnant() in js/voidbound/planet.mjs. A front is a rolled sheet of gas along a Bézier
 * curve, `path`, with a `radius` at each end:
 * fold, rough, sharp: how far the sheet is wrinkled, how much of that is fine, and how dense
 * knots, patchy: how much of it is tangled, and how uneven its light is
 * ends: the parts of the path over which it fades in and out
 * gas, variety: its oxygen, hydrogen and sulfur, and how much they change from place to place
 * light, share: its brightness, and its share of the `passes` of four million points
 * blur, amount, beforeDust: for the second step, see there
 */
import { chromium } from 'playwright';
import { mkdir, open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const pointsPerPass = 4e6;
// Small pieces leave the graphics card free for others in between.
const tile = 256;

const noise = `#version 300 es
precision highp float;
precision highp int;
vec4 lattice(vec2 cell) {
  uvec2 p = uvec2(ivec2(cell));
  uvec4 h = p.x * 1597334677u + p.y * 3812015801u + uvec4(0u, 1597334677u, 3812015801u, 1114383182u);
  h ^= h >> 16; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16;
  return vec4(h) * (1. / 4294967296.);
}
// From -1 to 1, with smooth second derivatives: the folds of a sheet show every crease.
float lump(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*f*(f*(f*6. - 15.) + 10.);
  vec4 a = lattice(i.xy + i.z*vec2(37., 113.)), b = lattice(i.xy + (i.z + 1.)*vec2(37., 113.));
  vec4 v = mix(a, b, f.z);
  vec2 row = mix(v.xz, v.yw, f.x);
  return mix(row.x, row.y, f.y)*2. - 1.;
}
// Turns and doubles from one octave to the next, so that the lattice never shows.
const mat3 onward = mat3(0., 1.6, 1.2, -1.6, .72, -.96, -1.2, -.96, 1.28);`;

// Every point is a bit of glowing gas on a front. Where the sheet is seen edge on, many
// of them fall together, and that alone draws the bright threads.
const frontPoints = `${noise}
uniform vec2 extent, start, bend, turn, stop, radius, ends;
uniform vec3 gas;
uniform float pass, seed, fold, rough, knots, sharp, patchy, variety, detail;
out vec3 glow;
uint mixed(uint n) { n ^= n >> 16; n *= 0x7feb352du; n ^= n >> 15; n *= 0x846ca68bu; n ^= n >> 16; return n; }
float random(uint n) { return float(mixed(n) >> 8u)/16777216.; }
float fbm(vec3 p, int octaves, float keep) {
  float sum = 0., weight = 1.;
  for (int i = 0; i < octaves; i++) { sum += weight*lump(p); p = onward*p + 4.1; weight *= keep; }
  return sum;
}
// Wrinkles of all sizes. Where the front meets clouds the small ones grow, elsewhere it stays smooth.
vec3 wrinkles(vec3 p, float tangled) {
  vec3 sum = vec3(0.);
  float weight = 1.;
  for (int i = 0; i < 10; i++) {
    float k = weight*(i < 3 ? 1. : mix(.16, 1., tangled));
    sum += k*vec3(lump(p), lump(p.yzx + 17.3), lump(p.zxy + 31.9));
    p = onward*p + 4.1 + .35*k*sum;
    weight *= rough;
  }
  return sum;
}
void main() {
  uint id = uint(gl_VertexID) + uint(pass)*4000037u + uint(seed*977.);
  float u = random(id*3u);
  // The way around the shell, 0 where it faces us.
  float turned = (random(id*3u + 1u)*2. - 1.)*1.5707;
  vec2 place = mix(mix(mix(start, bend, u), mix(bend, turn, u), u), mix(mix(bend, turn, u), mix(turn, stop, u), u), u);
  vec2 way = mix(mix(bend - start, turn - bend, u), mix(turn - bend, stop - turn, u), u);
  float pace = length(way);
  way /= max(pace, 1e-4);
  vec2 up = vec2(-way.y, way.x);
  float along = u*distance(start, stop)*.6;
  float r = mix(radius.x, radius.y, u)*(1. + .35*fbm(vec3(along*2.2, seed*3., 1.), 3, .5));
  vec3 on = vec3(along, r*sin(turned), r*cos(turned)) + seed*vec3(3.1, 1.7, 2.3);
  float tangled = smoothstep(-.25, .85, knots + fbm(on*3.1 + 40., 3, .5));
  vec3 lead = wrinkles(on*sharp*.45 + 9., 0.);
  vec3 moved = wrinkles(on*sharp + .55*lead, tangled);
  vec2 p = place + up*(r*sin(turned) + fold*moved.x) + way*fold*.8*moved.y;
  // The gas behind the front cools: oxygen shines first, then hydrogen, then sulfur.
  float hot = fbm(on*3.3 + 60., 4, .55), cool = fbm(on*2.7 + 80., 4, .55), edge = sin(turned);
  vec3 part = log(gas + 1e-4) + variety*vec3(hot + .45*edge, cool, -hot - .45*edge) - vec3(0., 0., .5)*(1. - tangled);
  part = exp(part);
  part /= part.r + part.g + part.b;
  float which = random(id*3u + 2u), behind = 0.;
  vec3 one = vec3(1., 0., 0.);
  if (which >= part.r + part.g) { one = vec3(0., 0., 1.); behind = .004; }
  else if (which >= part.r) { one = vec3(0., 1., 0.); behind = .002; }
  p -= up*behind*(.4 + .8*abs(lump(on*9. + 7.)));
  float strength = exp(patchy*1.9*fbm(on*vec3(1.6, 2.6, 2.6) + 111., 6, .62) - patchy*.6);
  // The broken skin follows the folds of the shock front in three
  // dimensions, before an edge-on view gathers it into bright fibres.
  if (detail > 0.) {
    vec3 skin = (on+.019*moved.yxz)*vec3(29.,71.,71.);
    float eddy = fbm(skin+seed, 5, .61);
    strength *= .42+1.58*smoothstep(-.24,.75,eddy);
    p += up*.0019*eddy;
  }
  strength *= smoothstep(0., ends.x, u)*smoothstep(1., 1. - ends.y, u)*mix(1., .35 + .65*smoothstep(-1., .6, edge), .6);
  // The points are even in u and not on the curve, so those on its fast parts count more.
  glow = one*min(strength, 9.)*pace;
  gl_Position = vec4(p/extent*2. - 1., 0., 1.);
  gl_PointSize = 1.;
}`;
const frontLight = `#version 300 es
precision highp float;
in vec3 glow;
out vec4 color;
void main() { color = vec4(glow, 1.); }`;

const wholeTarget = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner*2. - 1., 0., 1.);
}`;
const mistAndDust = `${noise}
uniform vec2 size, extent, corner;
uniform float seed, steps, contrast;
out vec4 color;
float soft(vec3 p, int octaves) {
  float sum = 0., weight = .55;
  for (int i = 0; i < octaves; i++) { sum += weight*lump(p); p = onward*p + 3.7; weight *= .5; }
  return sum;
}
// Each eddy is carried along by the larger ones, which makes it fluffy at every size.
float cloud(vec3 p, int octaves) {
  float sum = 0., weight = .5;
  vec3 carry = vec3(0.);
  for (int i = 0; i < octaves; i++) {
    vec3 q = p + carry;
    float v = lump(q);
    sum += weight*v;
    carry = 1.3*carry + .55*vec3(lump(q.yzx + 31.4), lump(q.zxy + 17.9), v);
    p = onward*p + 11.7;
    carry = onward*carry*.40;
    weight *= .57;
  }
  return sum;
}
// Dust along the line of sight: clouds that stand alone, with thick cores and torn skins.
float column(vec2 st, float depth, vec2 scale, float shift) {
  float sum = 0., slice = 1./steps;
  for (float i = 0.; i < steps; i++) {
    vec3 p = vec3(st*scale, depth + (i + .5)*slice*1.1) + shift + seed;
    float lead = soft(p*.55 + 5., 3);
    float dense = cloud(p + .45*vec3(lead, soft(p*.55 + 25., 3), 0.), 10);
    sum += slice*exp(clamp(contrast*(dense + .55*lead - .10), -9., 3.4));
  }
  return sum;
}
void main() {
  vec2 st = (gl_FragCoord.xy + corner)/size*extent;
  vec2 wave = vec2(soft(vec3(st*1.1, 3.), 4), soft(vec3(st*1.1, 9.), 4));
  // Drawn out along the band.
  vec2 lie = mat2(.92, -.39, .39, .92)*st;
  float near = column(lie + .10*wave, 0., vec2(1.5, 2.3), 0.);
  float far = column(lie + .06*wave.yx, 2., vec2(2.6, 3.8), 40.);
  float mist = 0.;
  for (float i = 0.; i < 30.; i++) {
    vec3 p = vec3(lie*vec2(1.5, 2.1) + .2*wave, i/30.*1.2) + 70. + seed;
    mist += exp(2.6*(cloud(p + .4*soft(p*.6, 3), 9) - .05))/30.;
  }
  float other = soft(vec3(st*1.5 + .3*wave, 20. + seed), 6);
  color = vec4(near, far, mist, other);
}`;

/** Runs in the page and leaves there what the functions below draw with. */
function openEasel() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl?.getExtension('EXT_color_buffer_float') || !gl.getExtension('EXT_float_blend')) {
    throw new Error('This graphics card cannot add up floats.');
  }
  let program;
  const compile = (kind, source) => {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  };
  window.easel = {
    gl,
    prepare(vertex, fragment, width, height) {
      program = gl.createProgram();
      compile(gl.VERTEX_SHADER, vertex);
      compile(gl.FRAGMENT_SHADER, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
      gl.viewport(0, 0, width, height);
    },
    set(uniforms) {
      for (const [name, value] of Object.entries(uniforms)) {
        const numbers = [value].flat();
        gl['uniform' + numbers.length + 'f'](gl.getUniformLocation(program, name), ...numbers);
      }
    },
    /** Playwright hands over text only, so the floats travel in base 64. */
    read(x, y, width, height) {
      const pixels = new Float32Array(width*height*4);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.FLOAT, pixels);
      if (gl.getError()) throw new Error('The graphics card failed.');
      const bytes = new Uint8Array(pixels.buffer), text = [];
      for (let i = 0; i < bytes.length; i += 32768) text.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
      return btoa(text.join(''));
    },
  };
}

const floats = text => new Float32Array(new Uint8Array(Buffer.from(text, 'base64')).buffer);
const bytes = pixels => new Uint8Array(pixels.buffer);

async function paintFront(page, front, passes, [width, height], extent, path) {
  const [start, bend, turn, stop] = front.path;
  const { seed, radius, fold, rough, knots, sharp, patchy, ends, gas, variety } = front;
  const uniforms = { extent, start, bend, turn, stop, seed, radius, fold, rough, knots, sharp, patchy, ends, gas, variety, detail:Number(fine) };
  const count = Math.max(1, Math.round(passes*front.share));
  await page.evaluate(async ({ uniforms, count, points }) => {
    const { gl, set, read } = window.easel;
    gl.clear(gl.COLOR_BUFFER_BIT);
    set(uniforms);
    for (let pass = 1; pass <= count; pass++) {
      set({ pass });
      gl.drawArrays(gl.POINTS, 0, points);
      // Reading a pixel waits for the card, so that no long queue builds up.
      if (pass%4 === 0) { read(0, 0, 1, 1); await new Promise(resolve => setTimeout(resolve)); }
    }
  }, { uniforms, count, points: pointsPerPass });
  // The light must not depend on the size of the picture or on the number of points.
  const gain = front.light*width*height/(pointsPerPass*count);
  const file = await open(path, 'w');
  for (let y = 0; y < height; y += tile) {
    const strip = floats(await page.evaluate(box => window.easel.read(...box), [0, y, width, Math.min(tile, height - y)]));
    await file.write(bytes(strip.map(light => light*gain)));
  }
  await file.close();
}

async function paintMist(page, mist, [width, height], extent, path) {
  await page.evaluate(({ shaders, tile, uniforms }) => {
    window.easel.prepare(...shaders, tile, tile);
    window.easel.set(uniforms);
  }, { shaders: [wholeTarget, mistAndDust], tile, uniforms: { ...mist, size: [width, height], extent } });
  const file = await open(path, 'w');
  for (let y = 0; y < height; y += tile) {
    const rows = Math.min(tile, height - y), strip = new Float32Array(width*rows*4);
    for (let x = 0; x < width; x += tile) {
      const columns = Math.min(tile, width - x);
      const piece = floats(await page.evaluate(({ corner, columns, rows }) => {
        const { gl, set, read } = window.easel;
        set({ corner });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return read(0, 0, columns, rows);
      }, { corner: [x, y], columns, rows }));
      for (let row = 0; row < rows; row++) {
        strip.set(piece.subarray(row*columns*4, (row + 1)*columns*4), (row*width + x)*4);
      }
    }
    await file.write(bytes(strip));
  }
  await file.close();
}

if (!process.argv[2]) throw new Error('Name a folder for the layers.');
const folder = resolve(process.argv[2]);
const fine = process.argv.includes('--fine');
const settings = JSON.parse(await readFile(new URL('settings.json', import.meta.url), 'utf8'));
const { size, extent, passes, fronts, mist } = { ...settings, ...fine && settings.fine };
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ args: process.platform === 'darwin'
  ? ['--mute-audio', '--enable-gpu', '--use-angle=metal'] : ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.evaluate(openEasel);
  await page.evaluate(({ shaders, size }) => {
    const { gl, prepare } = window.easel;
    prepare(...shaders, ...size);
    // The light of all points adds up.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
  }, { shaders: [frontPoints, frontLight], size });
  for (const [i, front] of fronts.entries()) {
    await paintFront(page, front, passes, size, extent, resolve(folder, `front-${i + 1}.f32`));
    console.log('front', i + 1, front.name);
  }
  await page.evaluate(() => window.easel.gl.disable(window.easel.gl.BLEND));
  await paintMist(page, mist, size, extent, resolve(folder, 'mist.f32'));
  console.log('mist and dust', size.join(' × '));
} finally {
  await browser.close();
}

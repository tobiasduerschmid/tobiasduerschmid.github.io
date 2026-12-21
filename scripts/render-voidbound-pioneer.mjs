// Run from the repository root with node scripts/render-voidbound-pioneer.mjs.
// Rebuild after changing the Pioneer mesh, material or flight camera.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const artwork = 'assets/voidbound/';
const textures = await Promise.all(['alloy', 'machinery', 'hull'].map(async name =>
  (await readFile(artwork + name + '.webp')).toString('base64')));
const source = await build({
  stdin: {
    contents: `
      import { createPioneer } from './js/voidbound/pioneer.mjs';
      import { pioneerAtlas, pioneerPose } from './js/voidbound/first-flight.mjs';
      window.renderer = { createPioneer, pioneerAtlas, pioneerPose };
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
});

async function bake(textures) {
  const { createPioneer, pioneerAtlas, pioneerPose } = window.renderer;
  const { cameraWidth, columns, rows, width, height, lastTime, origin } = pioneerAtlas;
  const sheet = document.createElement('canvas');
  sheet.width = columns * width;
  sheet.height = rows * height;
  const ctx = sheet.getContext('2d');
  const stage = document.createElement('canvas');
  stage.width = cameraWidth * 1.5;
  stage.height = Math.round(stage.width * 9 / 16);
  const gl = stage.getContext('webgl2', { antialias: true, alpha: true });
  const surfaces = [];
  for (const texture of textures) {
    const image = new Image();
    image.src = 'data:image/webp;base64,' + texture;
    await image.decode();
    const surface = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, surface);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    surfaces.push(surface);
  }

  function compile(gl, fragment, vertex) {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.FRAGMENT_SHADER, fragment], [gl.VERTEX_SHADER, vertex]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const uniforms = {};
    for (const name of ['time', 'resolution', 'alloy', 'frame', 'plating']) uniforms[name] = gl.getUniformLocation(program, name);
    return { program, uniforms };
  }

  // Leave the exhaust out of the atlas. Canvas draws it at playback rate.
  const draw = createPioneer(gl, compile, { atlas: true });
  const last = columns * rows - 1;
  for (let i = 0; i <= last; i++) {
    const seconds = i * lastTime / last;
    const pose = pioneerPose(seconds);
    const x = pose.x * stage.width;
    const y = pose.y * stage.height;
    // Bake the entire hull at every attitude, even during the jump.
    const dx = Math.round(stage.width * .5 - x);
    const dy = Math.round(stage.height * .5 - y);
    gl.viewport(dx, -dy, stage.width, stage.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    draw(seconds, ...surfaces);
    if (gl.getError()) throw Error('WebGL failed on frame ' + i);
    ctx.save();
    ctx.translate(i % columns * width, Math.floor(i / columns) * height);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    ctx.translate(origin, height / 2);
    ctx.rotate(pose.pitch);
    ctx.scale(cameraWidth / stage.width, cameraWidth / stage.width);
    ctx.drawImage(stage, -x - dx, -y - dy);
    ctx.restore();
  }
  return sheet.toDataURL('image/webp', .82).split(',')[1];
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ type: 'module', content: source.outputFiles[0].text });
  const poses = Buffer.from(await page.evaluate(bake, textures), 'base64');
  await writeFile(artwork + 'pioneer-poses.webp', poses);
  console.log('Saved Pioneer poses (' + poses.length + ' bytes)');
} finally {
  await browser.close();
}

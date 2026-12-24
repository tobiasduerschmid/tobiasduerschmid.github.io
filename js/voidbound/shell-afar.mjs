import { shellParts, starSize } from './shell-grid.mjs';
import { buildSets, numbers, solidFragment, solidVertex } from './shell-solid.mjs';

// The shell from afar: the same trusses and vanes as in shell-close.mjs, as two pictures side by
// side, the half before the star and the half behind it. From so far off the shell always shows
// the same side, and only the count changes it: the trusses are drawn once, the vanes again
// whenever they move. Every camera reads the finished pictures, which are filtered at every
// size and never flicker.

/** The name of the picture among the textures and in the shaders. */
export const shellPicture = 'shellPicture';
// How far the picture reaches, in radii of the shell: her pylons stand out a little.
const reach = 1.03;
/** Reads the picture. PLACE is on the disc of the shell, 1 at its edge. The colour is multiplied by the cover. */
export const shellLook = `
uniform sampler2D ${shellPicture};
vec4 shellAt(vec2 place, bool rear) {
  vec2 st = .5+place/${(2*reach).toFixed(3)};
  // Beside the shell lies the other half of the picture.
  vec4 seen = texture(${shellPicture},vec2(.5*(st.x+(rear ? 1. : 0.)),st.y));
  return dot(place,place) < ${(reach*reach).toFixed(4)} ? seen : vec4(0.);
}`;

// Puts the vanes between the trusses and the star: they hang inwards, so before the star the
// trusses lie over them and behind it they lie over the trusses.
const joinShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform sampler2D vanes;
uniform sampler2D trusses;
uniform int across;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 truss = texelFetch(trusses,at,0), vane = texelFetch(vanes,ivec2(at.x%across,at.y),0);
  color = at.x < across ? truss+vane*(1.-truss.a) : vane+truss*(1.-vane.a);
}`;

const farCamera = `
uniform mat3 look;
uniform vec3 from;
vec4 seen(vec3 place) {
  vec3 eye = place*look;
  return vec4(eye.xy/${reach.toFixed(3)},.45*eye.z,1.);
}`;
// We look from above, see `standing` in shell-grid.mjs. The grid is tilted as the far view always showed it.
const look = [1,0,0, 0,0,1, 0,-1,0], distance = 200;
// From the side deep vanes would hide each other and the lit inside. So they hang less deep here,
// and every pair stays the bright-edged rhombus that one knows, all the way to the edge.
const hanging = .3;
const grid = { heading:0, longitude:0, latitude:.23 };

/** The painter of the picture. `advance` builds the next part and is true once all are there. */
export function createShellAfar(gl, compile, compact) {
  const solid = compile(gl, solidFragment, solidVertex(farCamera));
  const join = compile(gl, joinShader);
  const place = (name, pass = solid) => pass.uniforms[name] ??= gl.getUniformLocation(pass.program, name);
  let halves, building = build(), target, late = false;
  // How far the plates of each half are shut in the picture.
  let drawn = [];

  function *build() {
    const parts = shellParts(grid), made = [];
    yield;
    for (const side of [1,-1]) {
      // What stands across the edge belongs to both halves. The star hides the middle of the far one.
      const near = list => list.filter(({ middle:[x, y, z] }) => side*y > -.05 && (side > 0 || Math.hypot(x, z) > starSize-.20));
      const vane = compact || side < 0 ? 'farVane' : 'middleVane';
      const still = part => numbers(part, [0, 0, 0, part.seed]);
      const vanes = yield *buildSets(gl, [vane]), trusses = yield *buildSets(gl, ['farTruss','farHub','collar']);
      vanes.fill({ [vane]:near(parts.vanes).flatMap(part => numbers(part, [part.turn, 0, 1, part.seed])) });
      yield;
      trusses.fill({ farTruss:near([...parts.ridges, ...parts.struts]).flatMap(still), farHub:near(parts.hubs).flatMap(still),
        collar:near(parts.collars).flatMap(still) });
      made.push({ vanes, trusses });
      yield;
    }
    halves = made;
  }

  function advance() {
    if (building?.next().done) building = undefined;
    return !building;
  }

  function discard() {
    if (!target) return;
    for (const buffer of target.buffers) gl.deleteRenderbuffer(buffer);
    for (const frame of target.frames) gl.deleteFramebuffer(frame);
    for (const image of [target.half, target.trusses, target.image]) gl.deleteTexture(image);
    target = undefined;
  }
  function picture(width, height, levels) {
    const image = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return image;
  }
  // Each half is drawn with four samples a pixel, which are taken together in HALF.
  function allocate(size) {
    discard();
    const frames = [0, 1, 2, 3].map(() => gl.createFramebuffer()), buffers = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, frames[0]);
    for (const [point, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      // The rehearsal of the film notes the format from the plain call, see rehearsal.mjs.
      gl.renderbufferStorage(gl.RENDERBUFFER, format, 4, 4);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, size, size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
      buffers.push(buffer);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const half = picture(size, size, 1), trusses = picture(2*size, size, 1), image = picture(2*size, size, 1+Math.floor(Math.log2(2*size)));
    for (const [i, one] of [half, trusses, image].entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frames[i+1]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, one, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    target = { size, frames, buffers, half, trusses, image };
  }

  // Draws one kind of parts of half I and hands it to PASS_ON, which finds it in the frame HALF.
  function drawHalf(i, kind, passOn) {
    const { size, frames:[dense, plain] } = target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dense);
    gl.viewport(0, 0, size, size);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(solid.program);
    halves[i][kind].draw();
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, plain);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    passOn(size, i);
  }
  const keepTrusses = (size, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frames[1]);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, target.trusses);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, i*size, 0, 0, 0, size, size);
  };
  const joinHalf = (size, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frames[3]);
    gl.viewport(i*size, 0, size, size);
    gl.useProgram(join.program);
    gl.uniform1i(place('across', join), size);
    for (const [unit, name, image] of [[2, 'trusses', target.trusses], [3, 'vanes', target.half]]) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(place(name, join), unit);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /**
   * The picture with the plates shut as far as SHUT says, SIZE texels across. Call it before the frame
   * is begun. While the plates move, the half behind the star follows in every second picture, which
   * nobody can see. A picture that has no next one needs both halves AT ONCE.
   */
  function expose(textures, shut, size, atOnce) {
    while (!advance());
    const fresh = target?.size !== size;
    if (fresh) allocate(size);
    let stale = [0, 1].filter(i => fresh || drawn[i] !== shut);
    if (!stale.length) return;
    if (!fresh && !atOnce && stale.length === 2 && (late = !late)) stale = [0];
    for (const i of stale) drawn[i] = shut;
    textures.set(shellPicture, target.image);
    gl.useProgram(solid.program);
    gl.uniformMatrix3fv(place('look'), false, look);
    gl.uniform3f(place('from'), 0, distance, 0);
    gl.uniform1f(place('pixelAt'), 2*reach/size/distance);
    gl.uniform1f(place('since'), 1e3);
    gl.uniform1f(place('shut'), shut);
    gl.uniform1f(place('hanging'), hanging);
    gl.uniform1f(place('glare'), .10);
    // Small dark faces before a bright star would lose their panels.
    gl.uniform1f(place('seenDark'), 1.7);
    for (const [unit, name, image] of [[0, 'alloy', textures.get('alloy')], [1, 'nebula', textures.get('space')]]) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(place(name), unit);
    }
    gl.clearColor(0, 0, 0, 0);
    if (fresh) for (const i of [0, 1]) drawHalf(i, 'trusses', keepTrusses);
    for (const i of stale) drawHalf(i, 'vanes', joinHalf);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, target.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE0);
  }

  return {
    advance, expose,
    release(textures) {
      textures.delete(shellPicture);
      drawn = [];
      discard();
    },
  };
}

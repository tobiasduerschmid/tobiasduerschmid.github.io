import { createFinish } from './ring-shadow-finish.mjs';
import { taken } from './ring-shadow-light.mjs';
import { shareMaps } from './ring-shadow-maps.mjs';
import { createNearStones } from './ring-shadow-near.mjs';
import { engineClock, windowStands, windowView } from './ring-shadow-path.mjs';
import { skyPictures } from './ring-shadow-sky.mjs';
import { createStones } from './ring-shadow-stones.mjs';
import { aimWorld, worldPictures } from './ring-shadow-world.mjs';
import { createPlainSheet } from './plain-sheet.mjs';
import { preloadPass } from './shader-program.mjs';

// In the planet's shadow, as the window of the bridge shows it after the flight across the rings: the ringed planet of clip 1 stands before the star, and
// its ring is lit against the light.

// The glass of the window ends so far above the lower edge of the picture. Below it only the hall is seen.
const sill = .32;
/** How long the window is seen. */
const lasts = 17;

/** SMALL is for weak computers. STATE of `draw` holds PLATES, how far the plates of the star are shut, and DIMS, how much of its light everything around it loses. */
export function createRingShadow(gl, compile, { small = false } = {}) {
  const later = preloadPass, maps = shareMaps(gl, later, small), flat = createPlainSheet(gl, later), finish = createFinish(gl, later, { small }), near = createNearStones(gl, later, { small });
  const way = Array.from({ length:30 }, (_, i) => windowStands(lasts*i/29).from), stones = createStones(gl, later, { view:windowView, from:0, to:lasts, way, small, clock:engineClock-4 });
  let compiled = false; Promise.all([...maps.waitsFor, ...finish.waitsFor, ...near.waitsFor, ...stones.waitsFor].map(pass => pass.settled)).then(() => { compiled = true; });
  const parts = [() => stones.advance(), () => near.advance(), () => compiled, textures => maps.advance(textures)];
  const world = name => maps.world.uniforms[name] ??= gl.getUniformLocation(maps.world.program, name);
  return {
    pictures:[...new Set([...skyPictures, ...worldPictures])],
    /** One step of the preparation. True once all is ready. */
    advance(textures) { if (parts.length && parts[0](textures)) parts.shift(); return !parts.length; },
    draw(seconds, textures, { dims = 0, plates = dims } = {}) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, cut = Math.floor(sill*H), view = windowView(seconds, dims, plates), clock = engineClock+seconds;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(null);
      // What was there before must not shine into the light around the ring.
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cut, W, H-cut);
      gl.useProgram(maps.world.program); aimWorld(gl, world, clock, view, maps.maps, maps.sky, textures.get('clouds')); flat.fill(() => gl.drawArrays(gl.TRIANGLES, 0, 3));
      stones.draw(seconds, clock, view, maps.maps);
      // The star itself is hidden, so it does not dazzle.
      finish.develop({ star:[0, 0, 0, 1], opened:1 });
      near.draw(seconds, { starSeen:windowStands(seconds).starInPicture, shade:1-.45*(1-taken*dims), ringShines:1-taken*dims, moved:[.022*seconds, -.002*seconds, .020*seconds] }, maps.maps);
      gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0);
    },
    release() { for (const one of [flat, maps, finish, near, stones]) one.release(); },
  };
}
